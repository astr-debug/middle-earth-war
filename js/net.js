// ===== Сетевая игра (PeerJS, без сервера) =====
const NET = {
  seenTok: {},
  on: false,
  host: false,
  room: null,
  me: null,
  tok: null,
  peer: null,
  conns: [],
  hostConn: null,
  lobby: null,
  last: '',
  status: ''
};
function lsGet(k) {
  try {
    return localStorage.getItem(k);
  } catch (e) {
    return null;
  }
}
function lsSet(k, v) {
  try {
    localStorage.setItem(k, v);
  } catch (e) {}
}
NET.tok = lsGet('ring_tok') || Math.random().toString(36).slice(2) + Date.now().toString(36);
lsSet('ring_tok', NET.tok);
const PEER_PREFIX = window.TEST_BUILD ? 'me-war-test-' : 'me-war-ring-'; // тестовая копия играет в отдельных комнатах
function rid() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)];
  return s;
}
function roomLink() {
  return location.origin + location.pathname + '#room=' + NET.room;
}

function netSend(msg) {
  if (window._SIM) return;
  const s = JSON.stringify(msg);
  if (NET.host) {
    for (const c of NET.conns)
      if (c.open)
        try {
          c.send(s);
        } catch (e) {}
  } else if (NET.hostConn && NET.hostConn.open)
    try {
      NET.hostConn.send(s);
    } catch (e) {}
}
function netPushState() {
  if (window._SIM) return;
  if (!NET.on || !G) return;
  const s = JSON.stringify(G);
  if (s === NET.last) return;
  NET.last = s;
  netSend({ t: 'state', G });
}
function myIndex() {
  if (!G) return null;
  const i = G.players.findIndex(p => p.tok === NET.tok);
  return i < 0 ? null : i;
}

// ---- запасной сервер связи (Cloudflare). Тот же интерфейс, что у PeerJS ----
// адрес появится после развёртывания сервера на Cloudflare; пока пусто — запасной путь выключен
const RELAY_URL = 'wss://me-war-relay.astrymbovskiy.workers.dev/ws';
class RelayConn {
  constructor(p, peer, cid) {
    this.p = p;
    this.peer = peer;
    this.cid = cid;
    this.open = false;
    this.h = {};
    this._closed = false;
    this.relay = true;
  }
  on(e, f) {
    (this.h[e] = this.h[e] || []).push(f);
  }
  emit(e, ...a) {
    (this.h[e] || []).forEach(f => {
      try {
        f(...a);
      } catch (x) {
        console.log(x);
      }
    });
  }
  send(s) {
    this.p._send({ t: 'data', to: this.peer, cid: this.cid, d: s });
  }
  close() {
    this.p._send({ t: 'close', to: this.peer, cid: this.cid });
    this._close();
  }
  _open() {
    if (this.open) return;
    this.open = true;
    this.emit('open');
  }
  _data(d) {
    this.emit('data', d);
  }
  _close() {
    if (this._closed) return;
    this._closed = true;
    this.open = false;
    delete this.p.conns[this.cid];
    this.emit('close');
  }
}
class RelayPeer {
  constructor(id, o) {
    this.id = id || 'g' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    this.room = (window.TEST_BUILD ? 'test-' : '') + o.room;
    this.h = {};
    this.conns = {};
    this.q = [];
    this.open = false;
    this.destroyed = false;
    this.relay = true;
    this._go();
  }
  on(e, f) {
    (this.h[e] = this.h[e] || []).push(f);
  }
  emit(e, ...a) {
    (this.h[e] || []).forEach(f => {
      try {
        f(...a);
      } catch (x) {
        console.log(x);
      }
    });
  }
  _go() {
    if (!RELAY_URL) {
      setTimeout(() => this.emit('error', { type: 'server-error' }), 0);
      return;
    }
    let ws;
    try {
      ws = new WebSocket(
        RELAY_URL + '?room=' + encodeURIComponent(this.room) + '&id=' + encodeURIComponent(this.id)
      );
    } catch (e) {
      setTimeout(() => this.emit('error', { type: 'server-error' }), 0);
      return;
    }
    this.ws = ws;
    let hello = false;
    ws.onmessage = e => {
      let m;
      try {
        m = JSON.parse(e.data);
      } catch (x) {
        return;
      }
      if (m.t === 'hello') {
        hello = true;
        this.open = true;
        const q = this.q;
        this.q = [];
        q.forEach(x => this._send(x));
        clearInterval(this.pi);
        this.pi = setInterval(() => this._send({ t: 'ping' }), 20000);
        this.emit('open', this.id);
        return;
      }
      if (m.t === 'err') {
        this.failed = true;
        this.emit('error', { type: m.type || 'server-error' });
        return;
      }
      if (m.t === 'open') {
        const c = new RelayConn(this, m.from, m.cid);
        this.conns[m.cid] = c;
        this._send({ t: 'opened', to: m.from, cid: m.cid });
        this.emit('connection', c);
        setTimeout(() => c._open(), 0);
        return;
      }
      const c = this.conns[m.cid];
      if (m.t === 'opened' && c) c._open();
      else if (m.t === 'data' && c) c._data(m.d);
      else if (m.t === 'close' && c) c._close();
      else if (m.t === 'nopeer') {
        if (c) c._close();
        this.emit('error', { type: 'peer-unavailable' });
      } else if (m.t === 'gone') {
        for (const k of Object.keys(this.conns)) {
          const x = this.conns[k];
          if (x.peer === m.id) x._close();
        }
      }
    };
    ws.onclose = () => {
      clearInterval(this.pi);
      this.open = false;
      for (const k of Object.keys(this.conns)) this.conns[k]._close();
      if (this.destroyed) return;
      if (!hello) {
        if (!this.failed) this.emit('error', { type: 'server-error' });
      } else this.emit('disconnected');
    };
    ws.onerror = () => {};
  }
  _send(m) {
    if (this.ws && this.ws.readyState === 1 && this.open)
      try {
        this.ws.send(JSON.stringify(m));
      } catch (e) {}
    else if (!this.destroyed) this.q.push(m);
  }
  connect(target) {
    const cid = Math.random().toString(36).slice(2);
    const c = new RelayConn(this, target, cid);
    this.conns[cid] = c;
    this._send({ t: 'open', to: target, cid });
    return c;
  }
  reconnect() {
    if (!this.destroyed) {
      try {
        this.ws && this.ws.close();
      } catch (e) {}
      this._go();
    }
  }
  destroy() {
    this.destroyed = true;
    clearInterval(this.pi);
    for (const k of Object.keys(this.conns)) this.conns[k]._close();
    try {
      this.ws && this.ws.close();
    } catch (e) {}
  }
}

// ---- хост ----
// сетевая библиотека грузится в фоне и не тормозит открытие страницы
const PEER_URL = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
let _peerWait = null;
function loadPeer(cb) {
  if (typeof Peer !== 'undefined') {
    cb && cb();
    return;
  }
  if (!_peerWait) {
    _peerWait = [];
    const s = document.createElement('script');
    s.src = PEER_URL;
    s.async = true;
    s.onload = () => {
      const w = _peerWait;
      _peerWait = null;
      w.forEach(f => f());
    };
    s.onerror = () => {
      const w = _peerWait || [];
      _peerWait = null;
      NET.peerFailed = true;
      NET.status = 'Основной сервер недоступен — подключаюсь через запасной…';
      renderAny();
      w.forEach(f => f());
    };
    document.head.appendChild(s);
  }
  if (cb) _peerWait.push(cb);
}
function hostRoom(room) {
  NET.on = true;
  NET.host = true;
  NET.room = room || rid();
  lsSet('ring_room', NET.room);
  lsSet('ring_role', 'host');
  if (!NET.lobby) NET.lobby = { players: [] };
  NET.status = 'Подключение…';
  renderAny();
  if (typeof Peer === 'undefined') {
    if (NET.peerFailed) {
      NET.peer = null;
      hostRelay(NET.room);
      lanAnnounce();
      return;
    }
    loadPeer(() => hostRoom(NET.room));
    return;
  }
  NET.peer = new Peer(PEER_PREFIX + NET.room);
  NET.peer.on('open', () => {
    NET.status = 'Комната открыта';
    renderAny();
  });
  NET.peer.on('disconnected', () => {
    NET.status = 'Переподключение к серверу…';
    renderAny();
    setTimeout(() => {
      try {
        NET.peer.reconnect();
      } catch (e) {}
    }, 1500);
  });
  NET.peer.on('error', e => {
    if (e.type === 'unavailable-id') {
      if (G && G.online) {
        NET.status = 'Комнату уже ведёт другой игрок — подключаюсь к нему…';
        renderAny();
        try {
          NET.peer.destroy();
        } catch (_) {}
        try {
          NET.relay && NET.relay.destroy();
          NET.relay = null;
        } catch (_) {}
        setTimeout(() => joinRoom(NET.room), 500);
        return;
      }
      NET.status = 'Код занят, повтор через 5 с…';
      renderAny();
      setTimeout(() => {
        try {
          NET.peer.destroy();
        } catch (_) {}
        hostRoom(NET.room);
      }, 5000);
    } else {
      NET.status = NET.relayOk ? 'Комната открыта (запасной сервер)' : 'Ошибка сети: ' + e.type;
      renderAny();
    }
  });
  NET.peer.on('connection', hostOnConn);
  hostRelay(NET.room);
  lanAnnounce();
}
function hostOnConn(c) {
  NET.conns.push(c);
  c.on('open', () => {
    c.send(JSON.stringify(G ? { t: 'state', G } : { t: 'lobby', L: NET.lobby }));
  });
  c.on('data', d => {
    let m;
    try {
      m = JSON.parse(d);
    } catch (e) {
      return;
    }
    if (m.tok) {
      NET.seenTok[m.tok] = Date.now();
      c._tok = m.tok;
    }
    if (m.t === 'claim' && G) {
      const pi = m.pi,
        p = G.players[pi];
      if (p && p.tok !== m.tok && !G.players.some(q => q.tok === m.tok) && !online(p.tok)) {
        log(`${p.f}${p.name ? ' (' + p.name + ')' : ''} вернулся в игру с другого устройства.`);
        p.tok = m.tok;
        NET.seenTok[m.tok] = Date.now();
        renderAny();
      } else
        c.send(JSON.stringify({ t: 'err', msg: 'Этот игрок сейчас на связи — занять его место нельзя' }));
      return;
    }
    if (m.t === 'join' && !G) {
      const L = NET.lobby;
      const ex = L.players.find(p => p.tok === m.tok);
      if (ex) {
        ex.name = m.name;
        ex.f = m.f;
      } else if (L.players.length < Math.min(MAX_PLAYERS, Object.keys(FACTIONS).length))
        L.players.push({ tok: m.tok, name: m.name, f: m.f });
      L.players = L.players.filter((p, i, a) => p.f === '?' || a.findIndex(q => q.f === p.f) === i);
      netSend({ t: 'lobby', L });
      renderAny();
    } else if (m.t === 'leave' && !G) {
      NET.lobby.players = NET.lobby.players.filter(p => p.tok !== m.tok);
      netSend({ t: 'lobby', L: NET.lobby });
      renderAny();
    } else if (m.t === 'state' && m.G && (!G || (m.G.v || 0) >= (G.v || 0))) {
      G = m.G;
      NET.last = JSON.stringify(G);
      save();
      netSend({ t: 'state', G });
      renderAny();
    } else if (m.t === 'v' && G) {
      c.send(JSON.stringify({ t: 'pong' }));
      if ((G.v || 0) > (m.v || 0)) c.send(JSON.stringify({ t: 'state', G }));
      else if ((m.v || 0) > (G.v || 0)) c.send(JSON.stringify({ t: 'need' }));
    } else if (m.t === 'v' && !G) {
      c.send(JSON.stringify({ t: 'pong' }));
    } else if (m.t === 'act' && G) {
      const pi = G.players.findIndex(p => p.tok === m.tok);
      if (pi < 0) return;
      const r = applyAct(m.a, m.args || [], pi);
      if (r) c.send(JSON.stringify({ t: 'err', msg: r }));
      renderAny();
    }
  });
  c.on('close', () => {
    NET.conns = NET.conns.filter(x => x !== c);
  });
}
// хост слушает и запасной сервер: игроки, у которых не работает основной, подключатся через него
function hostRelay(room) {
  try {
    NET.relay && NET.relay.destroy();
  } catch (e) {}
  const r = new RelayPeer(PEER_PREFIX + room, { room });
  NET.relay = r;
  r.on('connection', hostOnConn);
  r.on('open', () => {
    NET.relayOk = true;
    if (!NET.peer || NET.peer.relay || !NET.peer.open) {
      NET.status = 'Комната открыта (запасной сервер)';
      renderAny();
    }
  });
  r.on('error', e => {
    NET.relayOk = false;
    if (e.type === 'unavailable-id' && NET.host && NET.relay === r)
      setTimeout(() => {
        if (NET.host && NET.relay === r) hostRelay(room);
      }, 4000);
  });
  r.on('disconnected', () =>
    setTimeout(() => {
      if (NET.relay === r) r.reconnect();
    }, 2000)
  );
}
// ---- комнаты рядом: хост объявляет комнату на сервере связи, гости в той же сети (тот же внешний IP) видят её сразу ----
const LAN = { ip: null, ipTried: false, peer: null, slot: -1, rooms: {}, scanAt: 0, scanPeer: null };
function lanIP(cb) {
  if (LAN.ip || LAN.ipTried) {
    cb && cb(LAN.ip);
    return;
  }
  LAN.ipTried = true;
  try {
    fetch('https://api.ipify.org?format=json')
      .then(r => r.json())
      .then(j => {
        LAN.ip = (j && j.ip) || null;
        cb && cb(LAN.ip);
      })
      .catch(() => cb && cb(null));
  } catch (e) {
    cb && cb(null);
  }
}
function lanInfo() {
  const L = NET.lobby || { players: [] };
  const h = L.players.find(p => p.tok === NET.tok) || {};
  return {
    t: 'info',
    room: NET.room,
    host: h.name || '',
    n: G ? G.players.length : L.players.length,
    started: !!G,
    ip: LAN.ip
  };
}
function lanAnnounce() {
  if (!NET.host || !RELAY_URL) return;
  if (LAN.peer && !LAN.peer.destroyed) return;
  lanIP(() => lanTry(0));
}
function lanTry(k) {
  if (!NET.host || k >= 20) return;
  const r = new RelayPeer('slot-' + k, { room: 'LOBBY' });
  LAN.peer = r;
  r.on('open', () => {
    LAN.slot = k;
  });
  r.on('error', e => {
    if (LAN.peer !== r) return;
    try {
      r.destroy();
    } catch (_) {}
    if (e.type === 'unavailable-id') lanTry(k + 1);
    else
      setTimeout(() => {
        if (NET.host && LAN.peer === r) {
          LAN.peer = null;
          lanAnnounce();
        }
      }, 15000);
  });
  r.on('disconnected', () =>
    setTimeout(() => {
      if (LAN.peer === r && NET.host) r.reconnect();
    }, 3000)
  );
  r.on('connection', c => {
    c.on('data', d => {
      let m;
      try {
        m = JSON.parse(d);
      } catch (_) {
        return;
      }
      if (m.t === 'info?')
        try {
          c.send(JSON.stringify(lanInfo()));
        } catch (_) {}
    });
  });
}
function lanAnnounceUpd() {}
function lanStop() {
  try {
    LAN.peer && LAN.peer.destroy();
  } catch (e) {}
  LAN.peer = null;
}
function lanScan() {
  if (!RELAY_URL || NET.on) return;
  const now = Date.now();
  if (now - LAN.scanAt < 8000) return;
  LAN.scanAt = now;
  lanIP(() => {
    try {
      LAN.scanPeer && LAN.scanPeer.destroy();
    } catch (e) {}
    const r = new RelayPeer(null, { room: 'LOBBY' });
    LAN.scanPeer = r;
    const found = {};
    r.on('open', () => {
      for (let k = 0; k < 20; k++) {
        const c = r.connect('slot-' + k);
        c.on('open', () => c.send(JSON.stringify({ t: 'info?' })));
        c.on('data', d => {
          let m;
          try {
            m = JSON.parse(d);
          } catch (_) {
            return;
          }
          if (m.t === 'info' && m.room) found[m.room] = m;
          try {
            c.close();
          } catch (_) {}
        });
      }
    });
    setTimeout(() => {
      try {
        r.destroy();
      } catch (e) {}
      if (LAN.scanPeer === r) LAN.scanPeer = null;
      LAN.rooms = found;
      if (!NET.on && !G) renderAny();
    }, 3500);
  });
}
function lanRoomsHtml() {
  const L = Object.values(LAN.rooms || {});
  const mine = L.filter(m => !LAN.ip || !m.ip || m.ip === LAN.ip);
  if (!mine.length)
    return `<p><small>Комнаты в вашей сети появятся здесь сами (обновляется каждые 10 секунд).</small></p>`;
  return (
    `<h4>Комнаты рядом</h4>` +
    mine
      .map(
        m =>
          `<div class="pr"><b>${esc(m.room)}</b><span>${esc(m.host || 'хост')}</span><span>${m.n} игр.${m.started ? ' · идёт игра' : ''}</span><span><button onclick="joinRoom('${esc(m.room)}')">Войти</button></span></div>`
      )
      .join('')
  );
}
function hostStart() {
  const L = NET.lobby;
  if (L.players.length < 2) {
    alert('Нужно минимум 2 игрока');
    return;
  }
  newGame(
    resolveRandom(
      L.players.map(p => p.f),
      L.off
    ),
    L.off || []
  );
  L.players.forEach((p, i) => {
    G.players[i].tok = p.tok;
    G.players[i].name = p.name;
  });
  if (L.players.some(p => p.t)) {
    G.team = L.players.map(p => p.t || 0);
    const T = {};
    G.team.forEach((t, i) => {
      if (t) (T[t] = T[t] || []).push(P(i).f);
    });
    for (const t of Object.keys(T)) log(`${teamName(+t)}: ${T[t].join(', ')}.`);
  }
  const bots = {};
  L.players.forEach((p, i) => {
    if (p.bot) {
      bots[i] = p.bot;
      G.players[i].tok = 'bot-' + i + '-' + rid();
    }
  });
  if (Object.keys(bots).length) botSetup(bots, -1, null);
  G.online = true;
  startPlan();
  G.v = 1;
  NET.last = '';
  render();
}
// ---- гость ----
function joinRoom(room) {
  NET.on = true;
  NET.host = false;
  NET.room = room;
  lsSet('ring_room', room);
  lsSet('ring_role', 'guest');
  NET.status = 'Подключение к комнате ' + room + '…';
  renderAny();
  if (typeof Peer === 'undefined') {
    if (NET.peerFailed) {
      guestRelay(room);
      return;
    }
    loadPeer(() => joinRoom(room));
    return;
  }
  NET.peer = new Peer();
  const myPeer = NET.peer;
  // основной сервер не ответил за 8 секунд — пробуем запасной
  const fb = setTimeout(() => {
    if (NET.peer === myPeer && !(NET.hostConn && NET.hostConn.open)) {
      try {
        myPeer.destroy();
      } catch (e) {}
      guestRelay(room);
    }
  }, 8000);
  NET.peer.on('open', () => {
    const c = NET.peer.connect(PEER_PREFIX + room, { reliable: true });
    guestWire(c, room, fb);
  });
  NET.peer.on('error', e => {
    if (NET.peer !== myPeer) return;
    clearTimeout(fb);
    // хоста не видно на основном сервере или сервер сломан — сначала пробуем запасной
    NET.lastPjErr = e.type;
    try {
      myPeer.destroy();
    } catch (_) {}
    guestRelay(room);
  });
}
function guestRelay(room) {
  const r = new RelayPeer(null, { room });
  NET.peer = r;
  NET.status = 'Подключение через запасной сервер…';
  renderAny();
  r.on('open', () => {
    guestWire(r.connect(PEER_PREFIX + room), room, null);
  });
  r.on('error', e => {
    if (NET.peer !== r) return;
    const nf = e.type === 'peer-unavailable' || NET.lastPjErr === 'peer-unavailable';
    NET.lastPjErr = null;
    if (nf && G && G.online) {
      hostLost(room);
      return;
    }
    NET.status = nf
      ? 'Комната не найдена: хост ещё не открыл её или вышел. Повтор через 5 с…'
      : 'Нет связи с серверами. Повтор через 5 с…';
    renderAny();
    setTimeout(() => {
      if (NET.peer === r) {
        try {
          r.destroy();
        } catch (_) {}
        joinRoom(room);
      }
    }, 5000);
  });
  r.on('disconnected', () => {
    if (NET.peer === r && G && G.online) hostLost(room);
  });
}
function guestWire(c, room, fb) {
  NET.hostConn = c;
  c.on('open', () => {
    if (fb) clearTimeout(fb);
    NET.status = c.relay ? 'Подключено (запасной сервер)' : 'Подключено';
    if (G) c.send(JSON.stringify({ t: 'v', v: G.v || 0, tok: NET.tok }));
    const j = lsGet('ring_join');
    if (j && !G) {
      try {
        const o = JSON.parse(j);
        c.send(JSON.stringify({ t: 'join', tok: NET.tok, name: o.name, f: o.f }));
      } catch (e) {}
    }
    renderAny();
  });
  c.on('data', d => {
    let m;
    try {
      m = JSON.parse(d);
    } catch (e) {
      return;
    }
    NET.seen = Date.now();
    if (m.t === 'pong') return;
    if (m.t === 'pres') {
      const ch = JSON.stringify(m.on) !== JSON.stringify(NET.pres);
      NET.pres = m.on;
      if (ch) renderAny();
      return;
    }
    if (m.t === 'err') {
      msg = m.msg || '';
      renderAny();
      return;
    }
    if (m.t === 'lobby') {
      NET.lobby = m.L;
      renderAny();
    } else if (m.t === 'need' && G) {
      c.send(JSON.stringify({ t: 'state', G }));
    } else if (m.t === 'state' && m.G && (!G || (m.G.v || 0) >= (G.v || 0))) {
      G = m.G;
      NET.last = JSON.stringify(G);
      save();
      renderAny();
    }
  });
  c.on('close', () => {
    if (NET.hostConn === c) hostLost(room);
  });
}
// хост пропал: ждём немного (вдруг вернётся), потом игрок с меньшим номером сам становится хостом
function hostLost(room) {
  if (NET.host || NET.migrating) return;
  NET.migrating = true;
  const me = myIndex();
  const order = G ? G.players.map((p, i) => i).filter(i => P(i).alive || i === me) : [];
  const pos = Math.max(0, order.indexOf(me));
  const wait = 4000 + pos * 3500;
  NET.status = 'Связь с хостом потеряна. Если он не вернётся, игру подхватит другой игрок…';
  renderAny();
  setTimeout(() => {
    NET.migrating = false;
    if (NET.host) return;
    if (NET.hostConn && NET.hostConn.open && Date.now() - (NET.seen || 0) < 12000) return;
    try {
      NET.peer && NET.peer.destroy();
    } catch (e) {}
    if (G && G.online) {
      NET.conns = [];
      NET.hostConn = null;
      NET.status = 'Становлюсь хостом…';
      hostRoom(room);
    } else joinRoom(room);
  }, wait);
}
function guestJoin(name, f) {
  lsSet('ring_join', JSON.stringify({ name, f }));
  if (NET.hostConn && NET.hostConn.open)
    NET.hostConn.send(JSON.stringify({ t: 'join', tok: NET.tok, name, f }));
}
function leaveOnline() {
  try {
    NET.peer && NET.peer.destroy();
  } catch (e) {}
  try {
    NET.relay && NET.relay.destroy();
  } catch (e) {}
  ['ring_room', 'ring_role', 'ring_join'].forEach(k => {
    try {
      localStorage.removeItem(k);
    } catch (e) {}
  });
  location.hash = '';
  location.reload();
}

// проверка синхронизации каждые 5 секунд: у кого версия новее, тот и прав
setInterval(() => {
  if (NET.on && !NET.host && NET.hostConn && NET.hostConn.open) {
    try {
      NET.hostConn.send(JSON.stringify({ t: 'v', v: G ? G.v || 0 : 0, tok: NET.tok }));
    } catch (e) {}
  }
  if (NET.on && !NET.host && G && G.online && NET.seen && Date.now() - NET.seen > 15000 && !NET.migrating)
    hostLost(NET.room);
}, 5000);
// действие игрока: гость отправляет хосту, хост и игра на одном устройстве применяют сразу
function doAct(a, args) {
  if (NET.on && !NET.host) {
    if (NET.hostConn && NET.hostConn.open) {
      NET.hostConn.send(JSON.stringify({ t: 'act', a, args, tok: NET.tok }));
      return null;
    }
    return 'Нет связи с хостом — подождите переподключения';
  }
  const pi = NET.on ? myIndex() : G.cur;
  return applyAct(a, args, pi);
}
function netResync() {
  if (!NET.on || !G) return;
  if (NET.host) netSend({ t: 'state', G });
  else if (NET.hostConn && NET.hostConn.open) NET.hostConn.send(JSON.stringify({ t: 'state', G }));
  NET.status = 'Синхронизация отправлена';
  renderAny();
}

// ---- кто на связи и пропуск хода через минуту ----
let SKIP_MS = 60000,
  PRES_MS = 20000;
function online(tok) {
  if (!NET.on) return true;
  if (tok === NET.tok) return true;
  if (typeof tok === 'string' && tok.startsWith('bot-')) return true;
  const t = NET.seenTok[tok];
  return !!t && Date.now() - t < PRES_MS;
}
function playerOnline(pi) {
  const p = G && G.players[pi];
  return !!p && online(p.tok);
}
// кто сейчас должен действовать (для последовательных шагов)
function actorNow() {
  if (!G || G.phase === 'over') return null;
  if (G.gate) return G.gate.pi;
  if (G.battle) {
    const b = G.battle;
    if (b.stage === 'reveal') return b.att;
    return G.cur;
  }
  if (G.phase === 'palantir' || G.phase === 'attack' || G.phase === 'event') return G.cur;
  return null;
}
function skipFor(pi) {
  const p = P(pi),
    b = G.battle;
  G.gate = null;
  log(`${p.f} не на связи больше минуты — ход пропущен.`);
  if (b) {
    if (b.stage === 'support') {
      supportChoose(null);
      return;
    }
    if (b.stage === 'cardA' || b.stage === 'cardD' || b.stage === 'repick') {
      const who = b.stage === 'cardA' ? b.att : b.stage === 'cardD' ? b.def : bp(b.repickSide);
      const h = P(who).hand;
      const i = h.slice().sort((x, y) => HEROES[P(who).f][x][1] - HEROES[P(who).f][y][1])[0];
      pickCard(i);
      return;
    }
    if (b.stage === 'choice') {
      answer(null);
      return;
    }
    if (b.stage === 'kill') {
      killAnswer([...Array(b.ask.n).keys()]);
      return;
    }
    if (b.stage === 'retreat') {
      retreatAnswer(b.ask.opts[0]);
      return;
    }
    if (b.stage === 'post') {
      postAnswer(null);
      return;
    }
    if (b.stage === 'reveal') {
      battleResolve();
      return;
    }
    return;
  }
  if (G.phase === 'palantir') {
    palantirDone();
    return;
  }
  if (G.phase === 'event') {
    evAuto(false);
    return;
  }
  if (G.phase === 'attack') {
    for (let t = 0; t < N; t++) {
      const o = G.orders[t];
      if (o && o.p === pi && ORD[o.k].t === 'A') G.orders[t] = null;
      if (o && o.p === pi && ORD[o.k].t === 'D') {
        G.thrKeep = G.thrKeep || {};
        G.thrKeep[t] = true;
      }
    }
    G.cur = pi;
    G.sel = null;
    afterAttackStep();
    return;
  }
}
setInterval(() => {
  if (!(NET.on && NET.host && G && G.online && G.phase !== 'over')) return;
  if (G.paused) return;
  const now = Date.now();
  // одновременные фазы: отключившиеся игроки считаются готовыми
  if (G.phase === 'plan' && G.ready) {
    for (const pi of alivePlayers()) {
      if (G.ready[pi]) continue;
      const p = P(pi);
      const gone = !online(p.tok);
      if (gone) {
        NET.goneAt[pi] = NET.goneAt[pi] || now;
        if (now - NET.goneAt[pi] > SKIP_MS) {
          log(`${p.f} не на связи больше минуты — ход пропущен.`);
          NET.goneAt[pi] = 0;
          if (G.phase === 'plan') planDone(pi);
          else buildDone(pi);
          renderAny();
          return;
        }
      } else NET.goneAt[pi] = 0;
    }
    return;
  }
  const a = actorNow();
  if (a == null) return;
  const p = P(a);
  if (online(p.tok)) {
    NET.goneAt[a] = 0;
    return;
  }
  NET.goneAt[a] = NET.goneAt[a] || now;
  if (now - NET.goneAt[a] > SKIP_MS) {
    NET.goneAt[a] = 0;
    try {
      skipFor(a);
    } catch (e) {
      console.log('skip', e);
    }
    renderAny();
  }
}, 3000);
NET.goneAt = {};
function claimPlayer(pi) {
  if (NET.hostConn && NET.hostConn.open) NET.hostConn.send(JSON.stringify({ t: 'claim', pi, tok: NET.tok }));
}

setInterval(() => {
  if (NET.on && NET.host && G) {
    NET.pres = G.players.map((p, i) => i).filter(i => online(G.players[i].tok));
    netSend({ t: 'pres', on: NET.pres });
  }
}, 4000);
