// Запасной сервер связи для «Битвы за Средиземье».
// Одна комната игры = один Durable Object. Сервер только пересылает сообщения между игроками комнаты.
export class Room {
  constructor(state) { this.state = state; }
  sockets() { return this.state.getWebSockets(); }
  find(id) { return this.sockets().find(ws => { const a = ws.deserializeAttachment(); return a && a.id === id; }); }
  async fetch(req) {
    const url = new URL(req.url);
    const id = (url.searchParams.get('id') || '').slice(0, 80);
    if (req.headers.get('Upgrade') !== 'websocket' || !id) return new Response('expected websocket', { status: 426 });
    const pair = new WebSocketPair(); const [client, server] = Object.values(pair);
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
    const a = ws.deserializeAttachment(); if (!a) return;
    let m; try { m = JSON.parse(typeof msg === 'string' ? msg : new TextDecoder().decode(msg)); } catch (e) { return; }
    if (m.t === 'ping') { ws.send('{"t":"pong"}'); return; }
    const to = this.find(m.to);
    if (!to) { ws.send(JSON.stringify({ t: 'nopeer', to: m.to, cid: m.cid })); return; }
    m.from = a.id; delete m.to;
    try { to.send(JSON.stringify(m)); } catch (e) {}
  }
  webSocketClose(ws) { this.gone(ws); }
  webSocketError(ws) { this.gone(ws); }
  gone(ws) {
    const a = ws.deserializeAttachment(); if (!a) return;
    for (const o of this.sockets()) if (o !== ws) try { o.send(JSON.stringify({ t: 'gone', id: a.id })); } catch (e) {}
  }
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/ws') {
      const room = (url.searchParams.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
      if (!room) return new Response('no room', { status: 400 });
      return env.ROOM.get(env.ROOM.idFromName(room)).fetch(req);
    }
    return new Response('ok', { headers: { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*' } });
  },
};
