// Обёртка комнаты для Cloudflare (relay/src/game-room.js) на имитации Durable Object:
// хранилище, будильник, соединения с метками, «сон» и пробуждение комнаты.
import { test, ok, eq } from './harness.mjs';
import { GameRoom } from '../../relay/src/game-room.js';

class FakeSocket {
  constructor() {
    this.sent = [];
    this.readyState = 1;
  }
  send(s) {
    this.sent.push(JSON.parse(s));
  }
  close() {
    this.readyState = 3;
  }
  last(t) {
    return this.sent.filter(m => m.t === t).pop();
  }
}
globalThis.WebSocketPair = function () {
  const c = new FakeSocket(),
    s = new FakeSocket();
  return { 0: c, 1: s };
};
const OrigResponse = globalThis.Response;
globalThis.Response = class extends OrigResponse {
  constructor(body, init = {}) {
    super(body, init.status === 101 ? { status: 200 } : init);
    this.webSocket = init.webSocket;
  }
};

// Имитация окружения Durable Object: память, будильник, соединения с метками
function makeCtx(store = new Map()) {
  const socks = [];
  const ctx = {
    store,
    alarm: null,
    socks,
    storage: {
      get: async k => store.get(k),
      put: async (k, v) => store.set(k, JSON.parse(JSON.stringify(v))),
      setAlarm: async t => (ctx.alarm = t),
      deleteAlarm: async () => (ctx.alarm = null),
      deleteAll: async () => store.clear()
    },
    blockConcurrencyWhile: async fn => fn(),
    acceptWebSocket: (ws, tags) => socks.push({ ws, tags }),
    getWebSockets: tag => socks.filter(s => tag == null || s.tags.includes(tag)).map(s => s.ws),
    getTags: ws => (socks.find(s => s.ws === ws) || {}).tags
  };
  return ctx;
}
async function connect(room, ctx, tok) {
  await room.fetch(
    new Request(`https://x/game?tok=${tok}&name=main:T1&net=abc`, { headers: { Upgrade: 'websocket' } })
  );
  return ctx.socks.filter(s => s.tags[0] === tok).pop().ws;
}
const A = 'tokAndreyAAAA1',
  B = 'tokLenaBBBBBB2';

test('сервер: комната принимает игроков, хранит лобби и начинает игру', async () => {
  const ctx = makeCtx();
  const room = new GameRoom(ctx, {});
  await new Promise(r => setTimeout(r, 0));
  const a = await connect(room, ctx, A);
  const b = await connect(room, ctx, B);
  await room.webSocketMessage(a, JSON.stringify({ t: 'join', name: 'А', f: 'Гондор' }));
  await room.webSocketMessage(b, JSON.stringify({ t: 'join', name: 'Б', f: 'Мордор' }));
  ok(a.last('lobby').owner === true && b.last('lobby').owner === false, 'создатель комнаты');
  await room.webSocketMessage(a, JSON.stringify({ t: 'start', id: 1 }));
  eq(a.last('ack').err, null, 'ответ на «начать»');
  ok(b.last('state') && b.last('state').you === 1, 'второй игрок не получил партию');
  ok(ctx.store.get('room').G.phase === 'plan', 'партия не сохранена');
  ok(ctx.alarm != null, 'будильник не заведён (боты и таймеры не пойдут)');
});
test('сервер: после «сна» комната восстанавливает партию и подключённых', async () => {
  const ctx = makeCtx();
  const room = new GameRoom(ctx, {});
  await new Promise(r => setTimeout(r, 0));
  const a = await connect(room, ctx, A);
  await connect(room, ctx, B);
  await room.webSocketMessage(a, JSON.stringify({ t: 'join', name: 'А', f: 'Гондор' }));
  await room.webSocketMessage(ctx.socks[1].ws, JSON.stringify({ t: 'join', name: 'Б', f: 'Мордор' }));
  await room.webSocketMessage(a, JSON.stringify({ t: 'start' }));
  const woke = new GameRoom(ctx, {}); // та же память и те же соединения — комната «проснулась»
  await new Promise(r => setTimeout(r, 0));
  ok(woke.logic.G && woke.logic.G.round === 1, 'партия потерялась');
  ok(woke.logic.online.has(A) && woke.logic.online.has(B), 'забыты подключённые игроки');
});
test('сервер: игрок уходит, только когда закрыты все его вкладки', async () => {
  const ctx = makeCtx();
  const room = new GameRoom(ctx, {});
  await new Promise(r => setTimeout(r, 0));
  const a1 = await connect(room, ctx, A);
  const a2 = await connect(room, ctx, A);
  a1.readyState = 3;
  await room.webSocketClose(a1);
  ok(room.logic.online.has(A), 'игрок «ушёл», хотя вторая вкладка открыта');
  a2.readyState = 3;
  await room.webSocketClose(a2);
  ok(!room.logic.online.has(A), 'игрок остался, хотя вкладок нет');
});
test('сервер: неверный ключ игрока — соединение закрывается', async () => {
  const ctx = makeCtx();
  const room = new GameRoom(ctx, {});
  await new Promise(r => setTimeout(r, 0));
  const w = await connect(room, ctx, 'плохой');
  ok(w.readyState === 3 && w.last('err'), 'соединение не закрыто');
});

test('сервер: слишком частые сообщения от одного игрока отбрасываются', async () => {
  const ctx = makeCtx();
  const room = new GameRoom(ctx, {});
  await new Promise(r => setTimeout(r, 0));
  const a = await connect(room, ctx, A);
  for (let i = 0; i < 60; i++)
    await room.webSocketMessage(a, JSON.stringify({ t: 'join', name: 'А' + i, f: 'Гондор', id: i }));
  const acks = a.sent.filter(m => m.t === 'ack').length;
  ok(acks > 0 && acks <= 20, 'ответов на поток сообщений: ' + acks);
});
test('сервер: пустая комната удаляется по будильнику, занятая — нет', async () => {
  const ctx = makeCtx();
  const room = new GameRoom(ctx, {});
  await new Promise(r => setTimeout(r, 0));
  const a = await connect(room, ctx, A);
  await room.webSocketMessage(a, JSON.stringify({ t: 'join', name: 'А', f: 'Гондор' }));
  ok(ctx.store.get('cleanAt') == null, 'комнату с игроком собираются удалить');
  a.readyState = 3;
  await room.webSocketClose(a);
  const at = ctx.store.get('cleanAt');
  ok(at > Date.now() + 60 * 60 * 1000, 'пустую комнату удалят слишком рано');
  ctx.store.set('cleanAt', Date.now() - 1);
  await room.alarm();
  ok(!ctx.store.has('room'), 'пустая комната не удалена');
});
