// Движок: константы, карта (территории и соседства), приказы, отряды, состояние партии G
// ===== Игра Кольца v2 — движок по правилам автора (hot-seat) =====
const D = window.GAMEDATA;
const N = D.names.length;
const ADJ = Array.from({ length: N }, () => new Set());
for (const [a, b] of D.adj) {
  ADJ[a].add(b);
  ADJ[b].add(a);
}
const T = n => D.names.indexOf(n);
// ---- карта партии: выключенные территории (G.off) убираются из соседства ----
const ADJ0 = ADJ.map(s => new Set(s));
let OFFK = '';
function isOff(t) {
  return !!(G && G.off && G.off.includes(t));
}
function applyOff() {
  const off = new Set((G && G.off) || []);
  const k = [...off].sort((a, b) => a - b).join(',');
  if (k === OFFK) return;
  OFFK = k;
  for (let t = 0; t < N; t++) {
    ADJ[t].clear();
    if (off.has(t)) continue;
    for (const n of ADJ0[t]) if (!off.has(n)) ADJ[t].add(n);
  }
}
// Отряды, которые из-за старой ошибки оказались на выключенной территории, возвращаются на карту:
// на соседнюю свою территорию (если есть место) или на соседнюю свободную; иначе отряд пропадает.
function rescueOffUnits() {
  if (!G || !G.off || !G.units) return;
  for (const t of G.off) {
    const pi = G.owner[t];
    const units = G.units[t] || [];
    G.units[t] = [];
    G.owner[t] = -1;
    if (pi == null || pi < 0) continue;
    for (const u of units) {
      const near = [...ADJ0[t]].filter(n => !isOff(n));
      const to =
        near.find(n => G.owner[n] === pi && G.units[n].length < CAP) ??
        near.find(n => G.owner[n] < 0 && !G.units[n].length);
      if (to == null) continue;
      G.units[to].push(u);
      G.owner[to] = pi;
      log(`${P(pi).f}: отряд с территории вне карты партии вернулся в «${D.names[to]}».`);
    }
  }
}
const CAP = 3;

// Замки (часть карты): +3 к обороне, доход 1, найм и улучшение
const CASTLE = new Set(
  [
    'Карн Дум',
    'Дол Гулдур',
    'Эдорас',
    'Эребор',
    'Хельмова Падь',
    'Железные холмы',
    'Изенгард',
    'Кханд',
    'Лотлориэн',
    'Минас Моргул',
    'Минас Тирит',
    'Гундабад',
    'Ривенделл',
    'Горгород',
    'Чертоги Трандуила',
    'Шир',
    'Форност',
    'Синие горы',
    'Нуменор',
    'Линдон'
  ]
    .map(T)
    .filter(t => t >= 0)
);

const UNIT = {
  п: { name: 'Пехота', str: 1, lim: 10 },
  к: { name: 'Кавалерия', str: 2, lim: 7 },
  э: { name: 'Стражи', str: 3, lim: 1 },
  о: { name: 'Осадное орудие', str: 0, lim: 3 }
};
function unitStr(u, vsWalls) {
  return u === 'о' ? (vsWalls ? 4 : 0) : UNIT[u].str;
}

// фракция доступна, только если её столица есть на текущей карте (Синие горы появятся с новой картой)
for (const f of Object.keys(FACTIONS)) if (T(FACTIONS[f].home) < 0) delete FACTIONS[f];
// Стартовый порядок треков — баланс по свойствам карт (19.12, версия 2)
const TRACK_VER = 2;
const TRACK_START = Object.fromEntries(
  Object.entries(TRACK_START_ALL).map(([k, v]) => [k, v.filter(f => FACTIONS[f])])
);
const HIST_ORDER = TRACK_START.arken;

// Карты героев: [имя, сила, мечи, щиты, текст]

// 7 приказов у каждой фракции, по одному каждого вида
const ORD = {
  A1: { t: 'A', b: 1, label: 'Атака +1', ic: '⚔+1' },
  A0: { t: 'A', b: 0, label: 'Атака 0', ic: '⚔0' },
  Am: { t: 'A', b: 0, label: 'Атака 0', ic: '⚔0' },
  D2: { t: 'D', b: 2, label: 'Защита +2', ic: '🛡+2' },
  D1: { t: 'D', b: 1, label: 'Защита +1', ic: '🛡+1' },
  S1: { t: 'S', b: 1, label: 'Поддержка +1', ic: '✚+1' },
  S0: { t: 'S', b: 0, label: 'Поддержка 0', ic: '✚0' }
};
const COST = { п: 1, о: 1, up: 1, mine: 1, barracks: 1, fort: 3 };

// ===== Состояние =====
let G = null;
const LS = 'ringgame_v3';
function lsKey() {
  return typeof NET !== 'undefined' && NET.on ? 'ringgame_room_' + NET.room : LS;
}
function save() {
  if (window._SIM) return;
  try {
    localStorage.setItem(lsKey(), JSON.stringify(G));
  } catch (e) {}
}
function load() {
  try {
    const s = localStorage.getItem(lsKey());
    const g = s ? JSON.parse(s) : null;
    return g && g.units && g.units.length === N ? g : null; /* сохранение от другой карты не открываем */
  } catch (e) {
    return null;
  }
}

function newGame(fnames, off) {
  const players = fnames.map(f => ({
    f,
    coins: 3,
    hand: HEROES[f].map((_, i) => i),
    discard: [],
    alive: true,
    home: T(FACTIONS[f].home)
  }));
  const units = Array(N)
      .fill(null)
      .map(() => []),
    owner = Array(N).fill(-1),
    bld = Array(N)
      .fill(null)
      .map(() => ({}));
  players.forEach((p, pi) => {
    units[p.home] = ['п'];
    owner[p.home] = pi;
  });
  const ord = k =>
    [...players.keys()].sort(
      (a, b) => TRACK_START[k].indexOf(players[a].f) - TRACK_START[k].indexOf(players[b].f)
    );
  G = {
    gid: Date.now().toString(36), // отличает одну партию от другой (например, какое событие уже показано)
    players,
    units,
    owner,
    bld,
    orders: Array(N).fill(null),
    round: 1,
    phase: 'build',
    arken: ord('arken'),
    palantir: ord('palantir'),
    ring: ord('ring'),
    trackVer: TRACK_VER,
    ringUsed: false,
    idx: 0,
    log: ['Игра началась. Раунд 1.'],
    battle: null,
    sel: null,
    winner: null,
    gate: null,
    cur: null
  };
  const homes = new Set(players.map(p => p.home));
  G.off = (off || []).filter(t => t >= 0 && t < N && !homes.has(t));
  if (!G.off.length) delete G.off;
  applyOff();
  if (G.off) log(`Карта партии: ${N - G.off.length} из ${N} территорий.`);
  G.evN = 0;
  G.trkN = 0;
  G.evDeck2 = null;
  G.nextEv = evDraw(players.length);
  startPlan();
}

const P = i => G.players[i];
const fc = i => FACTIONS[P(i).f].c;
function log(s) {
  G.log.push(s);
  if (G.log.length > 600) G.log.shift();
}
function teamOf(pi) {
  const T = G && (G.team || (G.solo && G.solo.team));
  return T ? T[pi] || 0 : 0;
}
// союзы: поддерживать можно только себя и свою команду (если игрок в команде)
function supOK(pi, side) {
  const b = G.battle;
  if (!b || !teamOf(pi)) return true;
  return allied(pi, side === 'a' ? b.att : b.def);
}
function allied(a, b) {
  if (a === b) return true;
  const t = teamOf(a);
  return !!t && t === teamOf(b);
}
function teamName(t) {
  return 'Команда ' + t;
}
// alive[0] — победитель; how — как победил (для журнала)
function declareWin(alive, how = 'захватывает Средиземье') {
  G.winner = alive[0];
  G.phase = 'over';
  G.gate = null;
  const t = teamOf(alive[0]);
  if (alive.length > 1 && t) {
    G.winTeam = t;
    log(`${teamName(t)} (${alive.map(i => P(i).f).join(', ')}) ${how} — победа!`);
  } else log(`${P(alive[0]).f} ${how} — победа!`);
}
function alivePlayers() {
  return G.arken.filter(pi => P(pi).alive);
}
function hasWalls(t) {
  return CASTLE.has(t) || !!G.bld[t].fort;
}
function canRecruitAt(t) {
  return hasWalls(t) || !!G.bld[t].barracks;
}
function count(pi, u) {
  let c = 0;
  for (let t = 0; t < N; t++) if (G.owner[t] === pi) for (const x of G.units[t]) if (x === u) c++;
  return c;
}
function terrCount(pi) {
  return G.owner.filter(o => o === pi).length;
}
function hasFort(pi) {
  for (let t = 0; t < N; t++) if (G.owner[t] === pi && G.bld[t].fort) return true;
  return false;
}
const MAX_PLAYERS = 6;
const BLD_LIM = { mine: 2, barracks: 2 };
function bldCount(pi, k) {
  let n = 0;
  for (let t = 0; t < N; t++) if (G.owner[t] === pi && G.bld[t] && G.bld[t][k]) n++;
  return n;
}
function hasBuildings(t) {
  const b = G.bld[t];
  return !!(b.mine || b.barracks || b.fort);
}
function income(pi) {
  let c = 0;
  for (let t = 0; t < N; t++)
    if (G.owner[t] === pi) {
      if (G.bld[t].mine) c++;
      if (CASTLE.has(t)) c++;
    }
  return (
    c +
    (typeof evMineGold === 'function' ? evMineGold(pi) : 0) +
    (typeof handHas === 'function' && handHas(pi, 'mineGold') ? bldCount(pi, 'mine') : 0)
  );
} // первый на Аркенстоне больше не получает монету — вместо неё +1 указ
function gate(pi, msg) {
  G.gate = { pi, msg };
  G.cur = pi;
  save();
}
function strength(list, vsWalls) {
  return list.reduce((s, u) => s + unitStr(u, vsWalls), 0);
}
