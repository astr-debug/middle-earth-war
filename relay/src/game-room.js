// Игровая комната на Cloudflare: одна комната = один Durable Object.
// Держит соединения игроков, хранит партию и будит себя по таймеру
// (ход бота, таймер хода, пропуск хода игрока, который пропал).
import { makeEngine } from './engine.gen.js';
import { RoomLogic } from './room-logic.js';

const STORE_KEY = 'room';
const DAY = 24 * 60 * 60 * 1000;
const KEEP_EMPTY_MS = { lobby: DAY, over: DAY, game: 14 * DAY }; // сколько хранить комнату, где никого нет
const MAX_MESSAGE = 64 * 1024; // больше игроку присылать нечего
const RATE = { perSecond: 20 }; // защита от потока сообщений с одного соединения

export class GameRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.meta = null; // имя комнаты и отпечаток сети создателя — для списка комнат «рядом»
    this.listed = ''; // что последний раз сообщили в список комнат
    this.logic = new RoomLogic(makeEngine(), (tok, msg) => this.sendTo(tok, msg));
    // комната могла «уснуть»: восстанавливаем партию и список подключённых
    ctx.blockConcurrencyWhile(async () => {
      this.logic.restore(await ctx.storage.get(STORE_KEY));
      this.meta = (await ctx.storage.get('meta')) || null;
      for (const ws of ctx.getWebSockets()) {
        const tok = this.tokOf(ws);
        if (tok) this.logic.online.add(tok);
      }
    });
  }

  async fetch(req) {
    const url = new URL(req.url);
    const tok = url.searchParams.get('tok') || '';
    if (!this.meta && url.searchParams.get('name')) {
      this.meta = { name: url.searchParams.get('name'), net: url.searchParams.get('net') || '' };
      await this.ctx.storage.put('meta', this.meta);
    }
    if (req.headers.get('Upgrade') !== 'websocket')
      return new Response('expected websocket', { status: 426 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [tok]);
    if (!this.logic.connect(tok)) {
      server.send(JSON.stringify({ t: 'err', msg: 'Неверный ключ игрока' }));
      server.close(4001, 'bad token');
    } else await this.settle();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    const tok = this.tokOf(ws);
    if ((raw.length || raw.byteLength || 0) > MAX_MESSAGE || this.tooFast(tok)) return;
    let m;
    try {
      m = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw));
    } catch (e) {
      return;
    }
    if (m.t === 'ping') {
      ws.send('{"t":"pong"}');
      return;
    }
    const reply = this.logic.onMessage(tok, m, Date.now());
    if (reply) ws.send(JSON.stringify(reply));
    await this.settle();
  }
  async webSocketClose(ws) {
    this.gone(ws);
    await this.settle();
  }
  async webSocketError(ws) {
    this.gone(ws);
    await this.settle();
  }
  gone(ws) {
    const tok = this.tokOf(ws);
    // у игрока может быть открыто несколько вкладок: уходит, только когда закрыты все
    const still = this.ctx.getWebSockets(tok).some(o => o !== ws && o.readyState === 1);
    if (!still) this.logic.disconnect(tok);
  }

  async alarm() {
    // давно пустая комната удаляется целиком
    const cleanAt = await this.ctx.storage.get('cleanAt');
    if (cleanAt && Date.now() >= cleanAt && this.logic.online.size === 0) {
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.settle();
  }
  // Не больше RATE.perSecond сообщений в секунду от одного игрока; лишние молча отбрасываются
  tooFast(tok) {
    const now = Date.now();
    this.rate = this.rate || {};
    const r = (this.rate[tok] =
      this.rate[tok] && now - this.rate[tok].t < 1000 ? this.rate[tok] : { t: now, n: 0 });
    r.n++;
    return r.n > RATE.perSecond;
  }
  // Когда удалить комнату, если в ней никого не будет
  cleanupTime() {
    if (this.logic.online.size) return null;
    const G = this.logic.G;
    const kind = !G ? 'lobby' : G.phase === 'over' ? 'over' : 'game';
    return Date.now() + KEEP_EMPTY_MS[kind];
  }

  // Довести комнату до покоя: ходы ботов и таймеры, сохранить, разослать, завести будильник
  async settle() {
    const due = this.logic.tick(Date.now());
    if (this.logic.dirty) {
      await this.ctx.storage.put(STORE_KEY, this.logic.snapshot());
      this.logic.broadcast();
      await this.updateDirectory();
    }
    const cleanAt = this.cleanupTime();
    await this.ctx.storage.put('cleanAt', cleanAt);
    const wake = [due, cleanAt].filter(t => t != null);
    if (wake.length) await this.ctx.storage.setAlarm(Math.max(Math.min(...wake), Date.now() + 20));
    else await this.ctx.storage.deleteAlarm();
  }

  // ключ игрока хранится меткой соединения — она переживает «сон» комнаты
  tokOf(ws) {
    const tags = this.ctx.getTags(ws);
    return tags && tags[0];
  }
  // Открытое лобби видно в списке комнат «рядом»; начатая игра — уже нет
  async updateDirectory() {
    if (!this.meta || !this.env || !this.env.DIR) return;
    const L = this.logic.lobby;
    const owner = L.players.find(p => p.tok === L.owner);
    const info = {
      room: this.meta.name,
      open: !this.logic.G,
      n: L.players.length,
      host: owner ? owner.name : ''
    };
    const key = JSON.stringify(info);
    if (key === this.listed) return;
    this.listed = key;
    try {
      const dir = this.env.DIR.get(this.env.DIR.idFromName('all'));
      await dir.fetch('https://dir/?net=' + encodeURIComponent(this.meta.net), { method: 'POST', body: key });
    } catch (e) {}
  }
  sendTo(tok, msg) {
    const s = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets(tok))
      try {
        ws.send(s);
      } catch (e) {}
  }
}
