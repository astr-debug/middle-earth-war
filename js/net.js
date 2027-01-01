// =====================================================================
// Сетевая игра через сервер (Cloudflare).
// Партию ведёт сервер: браузер только показывает её и отправляет команды
// игрока («сходить так-то»). Сервер проверяет, что сейчас ход этого игрока,
// выполняет команду по правилам и присылает каждому его вид партии.
// =====================================================================
const GAME_SERVER = 'me-war-relay.astrymbovskiy.workers.dev';
const NET = {
  on: false, // идёт сетевая игра (или мы в лобби комнаты)
  host: false, // мы — создатель комнаты (можем менять настройки лобби и начать игру)
  room: null,
  tok: null, // секретный ключ игрока: по нему сервер узнаёт нас
  ws: null,
  lobby: null,
  status: '',
  pres: [], // кто из игроков сейчас на связи (номера)
  you: null, // наш номер в партии
  seq: 0, // номер последнего запроса
  retry: 0 // сколько раз подряд не удалось подключиться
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
// тестовая копия сайта играет в отдельных комнатах
const ROOM_SCOPE = window.TEST_BUILD ? 'test' : 'main';
function rid() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)];
  return s;
}
function roomLink() {
  return location.origin + location.pathname + '#room=' + NET.room;
}
function myIndex() {
  if (!G) return null;
  if (NET.on) return NET.you;
  const i = G.players.findIndex(p => p.tok === NET.tok);
  return i < 0 ? null : i;
}
function serverUrl(path) {
  const test = ROOM_SCOPE === 'test' ? '1' : '0';
  return `${path}?room=${encodeURIComponent(NET.room)}&tok=${encodeURIComponent(NET.tok)}&test=${test}`;
}

// ----- подключение к комнате -----
function hostRoom(room) {
  enterRoom(room || rid(), 'host');
}
function joinRoom(room) {
  enterRoom(room, 'guest');
}
function enterRoom(room, role) {
  NET.on = true;
  NET.room = String(room).toUpperCase();
  NET.host = role === 'host';
  lsSet('ring_room', NET.room);
  lsSet('ring_role', role);
  if (!location.hash.includes(NET.room)) history.replaceState(null, '', '#room=' + NET.room);
  connectServer();
}
function connectServer() {
  closeSocket();
  NET.status = NET.retry ? 'Переподключение…' : 'Подключение к комнате ' + NET.room + '…';
  renderAny();
  const ws = new WebSocket('wss://' + GAME_SERVER + serverUrl('/game'));
  NET.ws = ws;
  ws.onopen = () => {
    if (NET.ws !== ws) return;
    NET.retry = 0;
    NET.status = 'Подключено';
    // если мы уже выбирали фракцию в этой комнате — напоминаем серверу
    const j = lsGet('ring_join');
    if (j && !G)
      try {
        const o = JSON.parse(j);
        netSend({ t: 'join', name: o.name, f: o.f });
      } catch (e) {}
    renderAny();
  };
  ws.onmessage = e => {
    if (NET.ws !== ws) return;
    let m;
    try {
      m = JSON.parse(e.data);
    } catch (x) {
      return;
    }
    onServerMessage(m);
  };
  ws.onclose = () => {
    if (NET.ws !== ws) return;
    NET.ws = null;
    if (!NET.on) return;
    NET.retry++;
    const wait = Math.min(15000, 1000 * NET.retry);
    NET.status = 'Нет связи с сервером. Повтор через ' + Math.round(wait / 1000) + ' с…';
    renderAny();
    setTimeout(() => NET.on && !NET.ws && connectServer(), wait);
  };
}
function closeSocket() {
  const ws = NET.ws;
  NET.ws = null;
  if (ws)
    try {
      ws.close();
    } catch (e) {}
}
function netSend(msg) {
  if (window._SIM || !NET.ws || NET.ws.readyState !== 1) return false;
  try {
    NET.ws.send(JSON.stringify(msg));
    return true;
  } catch (e) {
    return false;
  }
}
// Запрос с ответом: ошибку сервер вернёт в ack и она покажется игроку
function netRequest(msg) {
  msg.id = ++NET.seq;
  if (!netSend(msg)) return 'Нет связи с сервером — подождите переподключения';
  return null;
}

function onServerMessage(m) {
  if (m.t === 'pong') return;
  if (m.t === 'ack' || m.t === 'err') {
    const err = m.t === 'err' ? m.msg : m.err;
    if (err) {
      msg = err;
      renderAny();
    }
    return;
  }
  if (m.t === 'lobby') {
    NET.lobby = m.L;
    NET.host = !!m.owner;
    lsSet('ring_role', NET.host ? 'host' : 'guest');
    renderAny();
    return;
  }
  if (m.t === 'state' && m.G) {
    G = m.G;
    NET.you = m.you;
    NET.pres = m.on || [];
    save();
    renderAny();
  }
}

// ----- лобби -----
function guestJoin(name, f) {
  lsSet('ring_join', JSON.stringify({ name, f }));
  return netRequest({ t: 'join', name, f });
}
function lobbyOp(op, extra) {
  return netRequest(Object.assign({ t: 'lobby', op }, extra || {}));
}
function hostStart() {
  const r = netRequest({ t: 'start' });
  if (r) alert(r);
}
function leaveOnline() {
  NET.on = false;
  if (!G) netSend({ t: 'leave' });
  closeSocket();
  ['ring_room', 'ring_role', 'ring_join'].forEach(k => {
    try {
      localStorage.removeItem(k);
    } catch (e) {}
  });
  location.hash = '';
  location.reload();
}
// Вернуться на своё место с другого устройства
function claimPlayer(pi) {
  netRequest({ t: 'claim', pi });
}
// Попросить у сервера свежий вид партии
function netResync() {
  if (!NET.on) return;
  connectServer();
}

// ----- кто на связи -----
function playerOnline(pi) {
  if (!NET.on) return true;
  return (NET.pres || []).includes(pi);
}
function online(tok) {
  if (!NET.on || tok === NET.tok) return true;
  const i = G ? G.players.findIndex(p => p.tok === tok) : -1;
  return i >= 0 && playerOnline(i);
}

// ----- команды игрока -----
// Действия фаз замыслов и владычества, чат, пауза
function doAct(a, args) {
  if (NET.on) return netCommand('act', [a, args || []]);
  // сообщение в чате в игре с ботами пишет человек, даже если сейчас ходит бот
  const pi = a === 'chat' && G.solo && G.solo.human != null ? G.solo.human : G.cur;
  return applyAct(a, args, pi);
}
function netCommand(name, args) {
  return netRequest({ t: 'cmd', name, args: args || [] });
}
// Команда из интерфейса: в сетевой игре — на сервер, иначе — сразу по правилам
function runUiCommand(name, args) {
  if (NET.on) return netCommand(name, args);
  const c = COMMANDS[name];
  if (!c) return 'Неизвестное действие';
  const pi = name === 'useRing' ? ringHolder() : (decider() ?? G.cur);
  const r = c.run(pi, args || []);
  return typeof r === 'string' && r ? r : null;
}
// Функции правил, которые интерфейс вызывает напрямую (кнопки, клики по карте).
// В сетевой игре вместо выполнения на месте они уходят командой на сервер.
const UI_COMMANDS = [
  'answer',
  'pickCard',
  'supportChoose',
  'battleResolve',
  'killAnswer',
  'restoreAnswer',
  'retreatAnswer',
  'postAnswer',
  'attackPickFrom',
  'attackPickTo',
  'attackGo',
  'attackCancelOrder',
  'attackBack',
  'attackSetTake',
  'setOrder',
  'palantirDone',
  'evPick',
  'evPickUnit',
  'evArrange',
  'evSkip',
  'evNext'
];
function wrapUiCommands() {
  for (const name of UI_COMMANDS) {
    const orig = window[name];
    if (typeof orig !== 'function') continue;
    window[name] = function (...args) {
      if (NET.on) return netCommand(name, args);
      return orig.apply(this, args);
    };
  }
  const surrenderRule = window.surrender;
  window.surrender = function (pi) {
    return NET.on ? netCommand('surrender', []) : surrenderRule(pi);
  };
}

// ----- комнаты рядом (созданные из той же сети) -----
const LAN = { rooms: [], scanAt: 0, iv: null };
function lanScan() {
  const now = Date.now();
  if (now - LAN.scanAt < 8000) return;
  LAN.scanAt = now;
  fetch('https://' + GAME_SERVER + '/rooms?test=' + (ROOM_SCOPE === 'test' ? '1' : '0'))
    .then(r => r.json())
    .then(list => {
      const ch = JSON.stringify(list) !== JSON.stringify(LAN.rooms);
      LAN.rooms = Array.isArray(list) ? list : [];
      if (ch && !G && typeof MENU !== 'undefined' && MENU === 'net') renderAny();
    })
    .catch(() => {});
}
function lanRoomsHtml() {
  const L = LAN.rooms || [];
  if (!L.length)
    return `<p><small>Комнаты, созданные в вашей сети, появятся здесь сами (обновляется каждые 10 секунд).</small></p>`;
  return (
    `<h4>Комнаты рядом</h4>` +
    L.map(
      m =>
        `<div class="pr"><b>${esc(m.room)}</b><span>${esc(m.host || 'создатель')}</span><span>${m.n} игр.</span><span><button onclick="joinRoom('${esc(m.room)}')">Войти</button></span></div>`
    ).join('')
  );
}

// поддерживаем соединение живым
setInterval(() => {
  if (NET.on) netSend({ t: 'ping' });
}, 20000);
