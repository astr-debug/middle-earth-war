// Фаза приказов: походы и атаки
// ===== Фаза приказов (атаки) =====
function startAttacks() {
  G.phase = 'attack';
  G.arrived = {};
  G.ringUsed = false;
  G.idx = 0;
  nextAttacker();
}
// Карта на руке, с которой приказы атаки и обороны выполняют функции друг друга (Трандуил)
function thrOn(pi) {
  return handHas(pi, 'defenseOrderAttacks');
}
function atkOrd(t, pi) {
  const o = G.orders[t];
  if (!o || o.p !== pi) return false;
  const k = ORD[o.k].t;
  return k === 'A' || (k === 'D' && thrOn(pi) && !(G.thrKeep && G.thrKeep[t]));
}
function attacksLeft(pi) {
  return G.orders.some((o, t) => atkOrd(t, pi));
}
function nextAttacker() {
  const list = alivePlayers();
  while (G.idx < list.length) {
    const pi = list[G.idx];
    if (attacksLeft(pi)) {
      G.sel = { stage: 'from' };
      return gate(pi, 'Приказы: выполните свои приказы атаки.');
    }
    G.idx++;
  }
  endRound();
}
function movable(t) {
  return G.units[t].length;
} // отряды, уже ходившие в этой фазе, тоже могут атаковать (владелец, 20.12)
function attackPickFrom(t) {
  const o = G.orders[t];
  if (!o || o.p !== G.cur || !atkOrd(t, G.cur)) return;
  const m = movable(t);
  G.sel = { stage: 'to', from: t, k: o.k, take: G.units[t].map((_, i) => i < m) };
}
function freeT(t) {
  return G.owner[t] === -1 && !G.units[t].length;
}
// Балин: на свободную территорию можно пройти на одну дальше — через свою, свободную или союзную территорию; для атаки — нельзя
function balinTargets(from, pi) {
  const out = new Set();
  for (const n of ADJ[from]) {
    const o = G.owner[n];
    if (!(o === pi || freeT(n) || (o >= 0 && allied(pi, o)))) continue;
    for (const m of ADJ[n]) if (m !== from && !ADJ[from].has(m)) out.add(m);
  }
  return out;
}
const COAST = new Set(
  [
    'Форлиндон',
    'Линдон',
    'Харлиндон',
    'Серые Гавани',
    'Минхириат',
    'Энедвайт',
    'Андраст',
    'Анфалас',
    'Белфалас',
    'Дол Амрот',
    'Умбар',
    'Балхот'
  ]
    .map(n => T(n))
    .filter(t => t >= 0)
);
const NUM_T = T('Нуменор');
// Амандиль: из Нуменора можно перебросить войска на любую свободную прибрежную территорию
function amandilTargets(from, pi) {
  const out = new Set();
  if (from !== NUM_T || NUM_T < 0) return out;
  for (const t of COAST) if (!isOff(t) && freeT(t)) out.add(t);
  return out;
}
// Дальние ходы, которые дают карты на руке (свойство hand.moveReach в реестре героев)
function heroReach(from, pi) {
  const out = new Set();
  for (const name of handHeroes('moveReach')) {
    const fn = handFx(pi, name, 'moveReach');
    if (fn) for (const t of fn(from, pi)) out.add(t);
  }
  return out;
}
function canReach(from, t, pi) {
  return ADJ[from].has(t) || heroReach(from, pi).has(t);
}
function attackPickTo(t) {
  if (!canReach(G.sel.from, t, G.cur)) return;
  if (G.owner[t] >= 0 && G.owner[t] !== G.cur && allied(G.cur, G.owner[t])) return 'Это территория союзника';
  G.sel.to = t;
  G.sel.stage = 'units';
}
// пустая территория без построек становится ничьей (родовая земля возвращается своей фракции)
function normalizeOwners() {
  for (let t = 0; t < N; t++) {
    if (G.owner[t] >= 0 && !G.units[t].length) leaveOrigin(t, G.owner[t]);
  }
}
function afterAttackStep() {
  normalizeOwners();
  if (attacksLeft(G.cur)) {
    G.sel = { stage: 'from' };
  } else {
    G.sel = null;
    G.idx++;
    nextAttacker();
  }
}
function attackCancelOrder() {
  const t = G.sel.from;
  if (ORD[G.orders[t].k].t === 'D') {
    G.thrKeep = G.thrKeep || {};
    G.thrKeep[t] = true;
    log(`${P(G.cur).f} оставляет приказ обороны в «${D.names[t]}».`);
    return afterAttackStep();
  }
  G.orders[t] = null;
  log(`${P(G.cur).f} снимает приказ атаки в «${D.names[t]}».`);
  afterAttackStep();
}
function homeOwner(t) {
  const i = G.players.findIndex(p => p.home === t && p.alive);
  return i;
}
function leaveOrigin(from, pi) {
  if (!G.units[from].length) {
    const h = homeOwner(from);
    if (h >= 0) G.owner[from] = h;
    else if (hasBuildings(from)) G.owner[from] = pi;
    else G.owner[from] = -1;
    if (!G.orders[from] || G.orders[from].p !== G.owner[from] || ORD[G.orders[from].k].t !== 'D')
      G.orders[from] = null;
  }
}
function attackGo() {
  const s = G.sel,
    from = s.from,
    to = s.to,
    pi = G.cur;
  const m = movable(from);
  s.take = s.take.map((v, i) => v && i < m);
  const moving = G.units[from].filter((_, i) => s.take[i]),
    staying = G.units[from].filter((_, i) => !s.take[i]);
  if (G.arrived && G.arrived[from]) G.arrived[from] = Math.min(G.arrived[from], staying.length);
  if (!moving.length) return 'Выберите хотя бы один отряд';
  const def = G.owner[to];
  if (def >= 0 && def !== pi && allied(pi, def)) return 'Это территория союзника';
  const enemy = def !== -1 && def !== pi && (G.units[to].length || hasBuildings(to) || homeOwner(to) === def);
  if (!enemy) {
    const total = (def === pi ? G.units[to] : []).concat(moving);
    if (total.length > CAP) return 'На территории может быть не больше ' + CAP + ' отрядов';
    G.orders[from] = null;
    G.units[from] = staying;
    G.units[to] = total;
    G.arrived[to] = ((def === pi && G.arrived[to]) || 0) + moving.length;
    if (!ADJ[from].has(to)) log(`Балин (на руке): ${P(pi).f} проходит на одну территорию дальше.`);
    if (def !== -1 && def !== pi) log(`${P(pi).f} занимает «${D.names[to]}».`);
    else log(`${P(pi).f}: поход «${D.names[from]}» → «${D.names[to]}».`);
    if (def !== pi && G.orders[to]) G.orders[to] = null;
    G.owner[to] = pi;
    leaveOrigin(from, pi);
    afterAttackStep();
    return null;
  }
  G.orders[from] = null;
  G.units[from] = staying;
  log(`${P(pi).f} атакует «${D.names[to]}» (${P(def).f}).`);
  newBattle(from, to, pi, def, moving, s.k);
  return null;
}
function killN(list, k) {
  list = [...list];
  const order = ['о', 'п', 'к', 'э'];
  for (let i = 0; i < k && list.length; i++) {
    let j = -1;
    for (const u of order) {
      j = list.indexOf(u);
      if (j >= 0) break;
    }
    list.splice(j, 1);
  }
  return list;
}
// выбывший игрок уходит вниз каждого трека (под живых, над выбывшими раньше) и остаётся там серым
function sinkTracks(pi) {
  for (const k of ['arken', 'palantir', 'ring']) {
    const a = G[k];
    if (!a) continue;
    const j = a.indexOf(pi);
    if (j < 0) continue;
    a.splice(j, 1);
    let n = 0;
    while (n < a.length && P(a[n]).alive) n++;
    a.splice(n, 0, pi);
  }
}
function checkElims() {
  G.players.forEach((p, pi) => {
    if (p.alive && terrCount(pi) === 0) {
      p.alive = false;
      sinkTracks(pi);
      log(`${p.f} выбывает из игры.`);
    }
  });
  const alive = G.players.map((p, i) => i).filter(i => P(i).alive);
  if (alive.length && alive.every(i => allied(i, alive[0]))) declareWin(alive);
}
function surrender(pi) {
  if (!G || G.phase === 'over' || !P(pi).alive) return 'Сейчас нельзя';
  if (G.battle) return 'Сдаться можно после окончания боя';
  const list = G.phase === 'plan' ? planOrder() : alivePlayers(), // порядок, по которому идёт G.idx
    pos = list.indexOf(pi),
    wasCur = G.cur === pi;
  for (let t = 0; t < N; t++) {
    if (G.owner[t] === pi) {
      G.owner[t] = -1;
      G.units[t] = [];
      G.bld[t] = {};
    }
    if (G.orders[t] && G.orders[t].p === pi) G.orders[t] = null;
  }
  P(pi).alive = false;
  sinkTracks(pi);
  P(pi).coins = 0;
  log(`${P(pi).f} сдаётся и выбывает из игры. Её земли становятся ничьими.`);
  const alive = G.players.map((p, i) => i).filter(i => P(i).alive);
  if (alive.length && alive.every(i => allied(i, alive[0]))) {
    declareWin(alive);
    return null;
  }
  if (G.palSeer === pi) G.palSeer = null;
  if (G.phase === 'plan' && simul()) {
    planCheckAll();
    return null;
  }
  if (['build', 'plan', 'attack'].includes(G.phase)) {
    if (pos < G.idx) G.idx--;
    else if (pos === G.idx && wasCur) {
      G.sel = null;
      G.gate = null;
      if (G.phase === 'build') nextBuilder();
      else if (G.phase === 'plan') nextPlanner();
      else nextAttacker();
    }
  } else if (G.phase === 'palantir' && wasCur) {
    G.gate = null;
    startAttacks(); // партия, начатая до нового правила Палантира
  }
  return null;
}
function endRound() {
  G.orders = Array(N).fill(null);
  normalizeOwners();
  checkElims();
  if (G.phase === 'over' || checkRoundWin()) return;
  G.round++;
  asksNewRound();
  log(`Раунд ${G.round}.`);
  startBuild(true);
}

// перенос нового порядка треков в уже идущие партии (живые — по новому порядку, выбывшие остаются внизу)
function migrateTracks() {
  if (!G || !G.players || G.trackVer === TRACK_VER || G.phase === 'over') return false;
  for (const k of ['arken', 'palantir', 'ring']) {
    const L = TRACK_START_ALL[k],
      old = G[k] || [...G.players.keys()];
    const alive = old.filter(i => P(i).alive).sort((a, b) => L.indexOf(P(a).f) - L.indexOf(P(b).f));
    G[k] = alive.concat(old.filter(i => !P(i).alive));
  }
  if (G.cur != null && ['plan', 'build', 'attack'].includes(G.phase)) {
    const j = alivePlayers().indexOf(G.cur);
    if (j >= 0) G.idx = j;
  }
  G.trackVer = TRACK_VER;
  try {
    log('Стартовый порядок треков обновлён (баланс).');
  } catch (e) {}
  return true;
}

// переименование фракций (20.12): Лихолесье → Чернолесье, Люди Востока → Харадрим — для сохранённых партий и настроек
const F_RENAME = { Лихолесье: 'Чернолесье', 'Люди Востока': 'Харадрим' };
function fixF(f) {
  return F_RENAME[f] || f;
}
function migrateNames() {
  if (!G || !G.players) return false;
  let ch = false;
  G.players.forEach(p => {
    const n = fixF(p.f);
    if (n !== p.f) {
      p.f = n;
      ch = true;
    }
  });
  return ch;
}
