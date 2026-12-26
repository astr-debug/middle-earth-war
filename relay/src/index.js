// Запасной сервер связи для «Битвы за Средиземье».
// Одна комната игры = один Durable Object. Сервер только пересылает сообщения между игроками комнаты.
export class Room {
  constructor(state) {
    this.state = state;
  }
  sockets() {
    return this.state.getWebSockets();
  }
  find(id) {
    return this.sockets().find(ws => {
      const a = ws.deserializeAttachment();
      return a && a.id === id;
    });
  }
  async fetch(req) {
    const url = new URL(req.url);
    const id = (url.searchParams.get('id') || '').slice(0, 80);
    if (req.headers.get('Upgrade') !== 'websocket' || !id)
      return new Response('expected websocket', { status: 426 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.state.acceptWebSocket(server);
    if (this.find(id) && this.find(id) !== server) {
      server.send(JSON.stringify({ t: 'err', type: 'unavailable-id' }));
      server.close(4000, 'id taken');
    } else {
      server.serializeAttachment({ id });
      server.send(JSON.stringify({ t: 'hello', id }));
    }
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(ws, msg) {
    const a = ws.deserializeAttachment();
    if (!a) return;
    let m;
    try {
      m = JSON.parse(typeof msg === 'string' ? msg : new TextDecoder().decode(msg));
    } catch (e) {
      return;
    }
    if (m.t === 'ping') {
      ws.send('{"t":"pong"}');
      return;
    }
    const to = this.find(m.to);
    if (!to) {
      ws.send(JSON.stringify({ t: 'nopeer', to: m.to, cid: m.cid }));
      return;
    }
    m.from = a.id;
    delete m.to;
    try {
      to.send(JSON.stringify(m));
    } catch (e) {}
  }
  webSocketClose(ws) {
    this.gone(ws);
  }
  webSocketError(ws) {
    this.gone(ws);
  }
  gone(ws) {
    const a = ws.deserializeAttachment();
    if (!a) return;
    for (const o of this.sockets())
      if (o !== ws)
        try {
          o.send(JSON.stringify({ t: 'gone', id: a.id }));
        } catch (e) {}
  }
}
export { GameRoom } from './game-room.js';
export { RoomDirectory } from './directory.js';
import { netPrint } from './directory.js';

// Имя комнаты: только буквы и цифры; тестовая копия сайта играет в отдельных комнатах
function roomName(url) {
  const room = (url.searchParams.get('room') || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
  if (!room) return null;
  return (url.searchParams.get('test') === '1' ? 'test:' : 'main:') + room;
}
const CORS = { 'access-control-allow-origin': '*' };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    // игровая комната: сервер ведёт партию
    if (url.pathname === '/game') {
      const name = roomName(url);
      if (!name) return new Response('no room', { status: 400 });
      const fwd = new URL(req.url);
      fwd.searchParams.set('name', name);
      fwd.searchParams.set('net', await netPrint(req));
      return env.GAME.get(env.GAME.idFromName(name)).fetch(new Request(fwd, req));
    }
    // открытые комнаты из той же сети
    if (url.pathname === '/rooms') {
      const dir = env.DIR.get(env.DIR.idFromName('all'));
      const q = new URL('https://dir/?net=' + (await netPrint(req)));
      const r = await dir.fetch(q);
      const list = (await r.json()).filter(x =>
        x.room.startsWith(url.searchParams.get('test') === '1' ? 'test:' : 'main:')
      );
      return Response.json(
        list.map(x => ({ ...x, room: x.room.split(':')[1] })),
        { headers: CORS }
      );
    }
    // старый запасной канал связи (для страниц, которые ещё не обновились)
    if (url.pathname === '/ws') {
      const room = (url.searchParams.get('room') || '')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 12);
      if (!room) return new Response('no room', { status: 400 });
      return env.ROOM.get(env.ROOM.idFromName(room)).fetch(req);
    }
    return new Response('ok', { headers: { 'content-type': 'text/plain; charset=utf-8', ...CORS } });
  }
};
