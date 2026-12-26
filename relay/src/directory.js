// Список открытых комнат «рядом»: комнаты, созданные из той же сети (тот же
// внешний адрес), что и у игрока. Заменяет поиск комнат в той же сети Wi‑Fi.
// Адрес хранится не сам, а в виде отпечатка (хеша).
const TTL_MS = 3 * 60 * 60 * 1000;

export class RoomDirectory {
  constructor(ctx) {
    this.ctx = ctx;
  }
  async fetch(req) {
    const url = new URL(req.url);
    const net = url.searchParams.get('net') || '';
    const rooms = (await this.ctx.storage.get('rooms')) || {};
    const now = Date.now();
    for (const [k, r] of Object.entries(rooms)) if (now - r.ts > TTL_MS) delete rooms[k];
    if (req.method === 'POST') {
      const body = await req.json();
      const room = String(body.room || '').slice(0, 40);
      if (body.open && room)
        rooms[room] = { net, ts: now, n: body.n | 0, host: String(body.host || '').slice(0, 20) };
      else delete rooms[room];
      await this.ctx.storage.put('rooms', rooms);
      return new Response('ok');
    }
    const list = Object.entries(rooms)
      .filter(([, r]) => r.net === net)
      .map(([room, r]) => ({ room, n: r.n, host: r.host }));
    return Response.json(list);
  }
}

// Отпечаток сети игрока
export async function netPrint(req) {
  const ip = req.headers.get('CF-Connecting-IP') || '';
  const data = new TextEncoder().encode('me-war:' + ip);
  const h = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(h).slice(0, 8)].map(b => b.toString(16).padStart(2, '0')).join('');
}
