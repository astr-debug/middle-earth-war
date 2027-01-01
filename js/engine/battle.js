// Бой: подсчёт силы, свойства героев, поддержка, потери и отступление
// ===== Бой со свойствами героев (автоматически) =====
const OTH = s => (s === 'a' ? 'd' : 'a');
function bp(side) {
  const b = G.battle;
  return side === 'a' ? b.att : b.def;
}
function cardOf(side) {
  const c = G.battle.card[side];
  return c ? HEROES[c.f][c.i] : null;
}
function cname(side) {
  const c = cardOf(side);
  return c ? c[0] : '';
}
// Галадриэль: все текстовые свойства карты противника не действуют (документ 20.12); знаки мечей и щитов на карте остаются
function fname(side) {
  return P(bp(side)).f;
}
const T3 = 'Торин III Каменный Шлем';
function effName(side) {
  const b = G.battle,
    n = cname(side);
  return (n === T3 && b.t3 && b.t3[side]) || n;
}
function galProt(side) {
  const b = G.battle;
  return !!fxOf(effName(side)).protects && !(b.blocked && b.blocked[side]) && !b.cancelled;
}
function galNote(side, nm) {
  const b = G.battle;
  b.galN = b.galN || {};
  if (b.galN[nm]) return;
  b.galN[nm] = 1;
  b.notes.push(`Галадриэль: свойство «${nm}» на ${fname(side)} не действует.`);
}
const GAL_HOSTILE = new Set(['Поландо', 'Мериадок', 'Гиль-галад', 'Гилдор', 'Пенголод', 'Оин']);
function active(side, name) {
  const b = G.battle;
  return (
    effName(side) === name &&
    !b.disabled[side] &&
    !(b.blocked && b.blocked[side]) &&
    !b.cancelled &&
    !(!fxOf(name).protects && galProt(OTH(side)) && !b.disabled[OTH(side)])
  );
}
// Палантир: если свойства двух карт противоречат друг другу, действует только свойство того, кто выше на треке Палантира.
// Знаки мечей и щитов на картах это не затрагивает. Если свойства не противоречат — работают оба.
function applyPalantirConflicts() {
  const b = G.battle;
  b.blocked = {};
  const na = cname('a'),
    nd = cname('d');
  if (!na || !nd) return;
  const clash = (x, y) =>
    CONFLICTS.some(([k, list]) => (k === x && list.includes(y)) || (k === y && list.includes(x)));
  if (!clash(na, nd)) return;
  const lo = palRank('a') < palRank('d') ? 'd' : 'a',
    hi = OTH(lo);
  b.blocked[lo] = true;
  b.notes.push(
    `Палантир: свойство «${cname(lo)}» не действует — оно противоречит «${cname(hi)}», а ${P(bp(hi)).f} выше на треке Палантира.`
  );
}
// рука опустела: в руку возвращаются все карты из сброса, кроме последней сыгранной — она остаётся в сбросе
// Рука пустеет — в неё возвращается сброс, кроме последней сыгранной карты.
// Карты со свойством alwaysReturns (Фродо) не мешают руке считаться пустой.
function refillHand(p) {
  const fro = p.hand.filter(i => HEROES[p.f] && HEROES[p.f][i] && fxOf(HEROES[p.f][i][0]).alwaysReturns);
  if (p.hand.length > fro.length) return;
  if (fro.length) {
    if (!p.discard.length) return;
    p.hand = [];
    refillHand(p);
    p.hand = p.hand.concat(fro);
    return;
  }
  if (p.discard.length <= 1) {
    p.hand = p.discard;
    p.discard = [];
    return;
  }
  const last = p.discard[p.discard.length - 1];
  p.hand = p.discard.slice(0, -1);
  p.discard = [last];
}
function sideUnits(side) {
  const b = G.battle;
  return side === 'a' ? b.moving : G.units[b.to];
}
function setSideUnits(side, list) {
  const b = G.battle;
  if (side === 'a') b.moving = list;
  else G.units[b.to] = list;
}
function palRank(side) {
  return G.palantir.indexOf(bp(side));
}
function ringRank(pi) {
  return G.ring.indexOf(pi);
}
function aliveCount() {
  return G.players.filter(p => p.alive).length;
}

function newBattle(from, to, att, def, moving, ok) {
  G.lastFight = G.round;
  const _u0 =
    [att, def].reduce(
      (x, pi) => x + G.units.reduce((y, L, t) => y + (G.owner[t] === pi ? L.length : 0), 0),
      0
    ) + moving.length;
  G.battle = {
    u0: _u0,
    added: 0,
    from,
    to,
    att,
    def,
    moving,
    ok,
    sup: {},
    supQ: [],
    card: {},
    last: {},
    disabled: {},
    cancelled: false,
    q: [],
    pending: [],
    salemeUnit: null,
    drogot: {},
    gulmatar: {},
    lostFoot: { a: 0, d: 0 },
    ring: null,
    stage: 'support',
    notes: [],
    coinsUsed: {},
    golf: {},
    xsup: {}
  };
  for (const n of ADJ[to]) {
    const o = G.orders[n];
    if (o && ORD[o.k].t === 'S' && G.units[n].length) G.battle.supQ.push(n);
  }
  // Амандиль на руке у защитника: поддержка из Нуменора без приказа (не больше 3)
  if (
    NUM_T >= 0 &&
    NUM_T !== to &&
    G.owner[NUM_T] === def &&
    G.units[NUM_T].length &&
    !G.battle.supQ.includes(NUM_T) &&
    handHas(def, 'numenorDefense')
  )
    G.battle.amand = NUM_T;
  nextSupport();
}
function nextSupport() {
  const b = G.battle;
  if (b.supQ.length) {
    const n = b.supQ[0];
    return gate(G.orders[n].p, `Поддержка из «${D.names[n]}»: кого поддержать в бою за «${D.names[b.to]}»?`);
  }
  for (const pi of [b.att, b.def]) refillHand(P(pi));
  b.stage = 'cardA';
  gate(b.att, 'Бой: выберите карту героя (атака).');
}
function supportChoose(side) {
  const b = G.battle;
  const n = b.supQ.shift();
  if (side && G.orders[n] && !supOK(G.orders[n].p, side)) side = null;
  if (side) b.sup[n] = side;
  // в журнал: кто кого поддержал — чтобы после боя было видно, учлась ли поддержка
  const who = G.orders[n] && G.orders[n].p;
  if (who != null)
    b.notes.push(
      side
        ? `${P(who).f} поддерживает ${P(side === 'a' ? b.att : b.def).f} из «${D.names[n]}».`
        : `${P(who).f} не поддерживает никого из «${D.names[n]}».`
    );
  nextSupport();
}
function takeFromHand(pi, i) {
  const p = P(pi);
  const wasLast = p.hand.length === 1;
  p.hand = p.hand.filter(x => x !== i);
  return wasLast;
}
function pickCard(i) {
  const b = G.battle;
  {
    const who =
      b.stage === 'cardA'
        ? b.att
        : b.stage === 'cardD'
          ? b.def
          : b.stage === 'repick'
            ? bp(b.repickSide)
            : null;
    if (who != null && evCardBanned(who, i)) {
      const H = HEROES[P(who).f];
      const alt = P(who)
        .hand.filter(j => !evCardBanned(who, j))
        .sort((x, y) => H[x][1] - H[y][1]);
      if (!alt.length) return;
      i = alt[0];
    }
  }
  if (b.stage === 'cardA') {
    b.last.a = takeFromHand(b.att, i);
    b.card.a = { f: P(b.att).f, i, own: b.att };
    b.stage = 'cardD';
    return gate(b.def, 'Бой: выберите карту героя (оборона).');
  }
  if (b.stage === 'cardD') {
    b.last.d = takeFromHand(b.def, i);
    b.card.d = { f: P(b.def).f, i, own: b.def };
    b.notes.push(`Карты: ${cname('a')} против ${cname('d')}.`);
    startPre();
    return;
  }
  if (b.stage === 'repick') {
    const side = b.repickSide;
    b.last[side] = takeFromHand(bp(side), i);
    b.card[side] = { f: P(bp(side)).f, i, own: bp(side) };
    b.notes.push(`${P(bp(side)).f} выбирает новую карту: ${cname(side)}.`);
    b.stage = 'pre';
    b.pending.push(side);
    runPre();
  }
}
// --- свойства до подсчёта (в порядке трека Палантира) ---
function addPrev(side, c, lbl) {
  const b = G.battle;
  if (!c) return;
  b.prev = b.prev || { a: [], d: [] };
  b.prev[side].push({ f: c.f, i: c.i, lbl });
}
function startPre() {
  const b = G.battle;
  applyPalantirConflicts();
  b.stage = 'pre';
  b.pending = ['a', 'd'].sort((x, y) => palRank(x) - palRank(y));
  const od = G.orders[b.to];
  if (
    b.defAsked == null &&
    od &&
    od.p === b.def &&
    (ORD[od.k].t === 'D' || (ORD[od.k].t === 'A' && thrOn(b.def)))
  ) {
    b.defAsked = true;
    return ask(
      'd',
      'defuse',
      `Задействовать в этом бою приказ «${ORD[od.k].label}» на «${D.names[b.to]}»? Если задействуете, после боя он будет снят; если нет — останется на месте.`
    );
  }
  runPre();
}
function ask(side, kind, msg, extra) {
  const b = G.battle;
  b.stage = 'choice';
  b.ask = Object.assign({ side, kind, msg }, extra || {});
  gate(bp(side), msg);
}
// Контекст свойства героя для стороны s: кто играет, против кого
function fxCtx(s) {
  const o = OTH(s);
  return { b: G.battle, s, o, me: bp(s), en: bp(o), nm: effName(s) };
}
function runPre() {
  const b = G.battle;
  while (b.pending.length) {
    const s = b.pending.shift(),
      o = OTH(s),
      me = bp(s);
    if (b.disabled[s] || (b.blocked && b.blocked[s])) continue;
    if (cname(s) === T3 && !(b.t3 && s in b.t3)) {
      return ask(s, 't3', 'Торин III: выберите карту своей колоды — будет применено только её свойство.', {
        opts: HEROES[P(me).f].map((c, i) => i).filter(i => HEROES[P(me).f][i][0] !== T3)
      });
    }
    const nm = effName(s),
      fx = fxOf(nm);
    // Галадриэль противника отменяет свойство этой карты
    if (!fx.protects && galProt(o) && !b.disabled[o] && nm) {
      galNote(o, nm);
      continue;
    }
    const r = fx.pre ? fx.pre(fxCtx(s)) : PASS;
    if (r === STOP) return;
    if (r === PASS) {
      applyAuto(s);
      if (b.stage === 'choice' && b.ask) return;
    }
  }
  b.stage = 'reveal';
  G.gate = null;
  G.cur = b.att;
}
// Свойства, которые срабатывают сами (по имени самой карты, без учёта Торина III)
function applyAuto(s) {
  const fx = fxOf(cname(s));
  if (fx.auto) fx.auto(Object.assign(fxCtx(s), { nm: cname(s) }));
}
// Ответ игрока на вопрос боя; свойства героев отвечают через реестр (HERO_ASKS)
function answer(v) {
  const b = G.battle,
    a = b.ask,
    s = a.side;
  b.ask = null;
  b.stage = 'pre';
  if (a.kind === 'defuse') {
    b.defOff = !v;
    b.notes.push(
      v
        ? `${fname('d')} задействует приказ защиты.`
        : `${fname('d')} не задействует приказ защиты — он сохранится.`
    );
  } else if (a.kind === 'consent') {
    if (v) {
      b.xsup[a.t] = s;
      b.notes.push(`${P(a.who).f} поддерживает из «${D.names[a.t]}».`);
    } else b.notes.push(`${P(a.who).f} отказывает в поддержке.`);
  } else if (HERO_ASKS[a.kind] && HERO_ASKS[a.kind](fxCtx(s), v, a) === STOP) return;
  runPre();
}
function finishCancelled() {
  const b = G.battle;
  const back = G.units[b.from].concat(b.moving).slice(0, CAP);
  G.units[b.from] = back;
  if (back.length) G.owner[b.from] = b.att;
  const pa = P(b.att);
  pa.hand.push(b.card.a.i); // атакующий не теряет карту
  discardCard('d', b.card.d);
  for (const pi of [b.att, b.def]) refillHand(P(pi));
  log(b.notes.join(' ') + ` Атака ${pa.f} на «${D.names[b.to]}» отменена.`);
  endBattle();
}
// ----- подсчёт силы -----
// Этапы идут в одном и том же порядке; на каждом этапе срабатывают:
// свойство сыгранной карты (own), карты на руке (hand) и карта противника (foe).
// Значение этапа проходит через обработчики по очереди: v → fx(c, v) → ...
function applyOwn(c, key, v) {
  const f = c.own[key];
  return f ? f(c, v) : v;
}
function applyHand(c, key, v) {
  for (const name of handHeroes(key)) {
    const f = handFx(c.me, name, key);
    if (f) v = f(c, v);
  }
  return v;
}
function supportCounts() {
  const b = G.battle,
    cnt = { a: 0, d: 0 };
  const noSup = { a: hasFx('d', 'blocksFoeSupport'), d: hasFx('a', 'blocksFoeSupport') };
  for (const [n, side] of Object.entries(b.sup)) if (G.orders[n] && !noSup[side]) cnt[side]++;
  for (const [n, side] of Object.entries(b.xsup || {})) if (!noSup[side]) cnt[side]++;
  if (b.amand != null && !noSup.d) cnt.d++;
  return { cnt, noSup };
}
// Приказ, который действует для стороны s в этом бою (или null)
function battleOrder(s) {
  const b = G.battle;
  if (s === 'a') return b.ok;
  const od = G.orders[b.to];
  if (b.defOff || !od || od.p !== b.def) return null;
  const t = ORD[od.k].t;
  return t === 'D' || (t === 'A' && thrOn(b.def)) ? od.k : null;
}
// Сила войск стороны (без поддержки): сила отрядов, Сирен/Салеме/Саруман
function sideUnitsPower(c) {
  const b = c.b,
    s = c.s,
    o = c.o;
  let units = 0;
  const taken = x => x && x.side === o; // отряд, чью силу забрал противник
  sideUnits(s).forEach((u, i) => {
    if (b.sirenUnit && b.sirenUnit.side === s && b.sirenUnit.idx === i) return;
    if (taken(b.salemeUnit) && b.salemeUnit.idx === i) return;
    if (taken(b.sarUnit) && b.sarUnit.idx === i) return;
    units += c.unitVal(u, true);
  });
  if (b.salemeUnit && b.salemeUnit.side === s) units += b.salemeUnit.str;
  if (b.sarUnit && b.sarUnit.side === s) units += c.unitVal(b.sarUnit.u, false);
  return units;
}
function supportPower(c, noSup) {
  const b = c.b,
    s = c.s;
  let support = 0;
  const orderBonus = k => applyOwn(c, 'supportOrder', ORD[k].b + evOrdMod('S'));
  for (const [n, side] of Object.entries(b.sup)) {
    if (side !== s || noSup[s]) continue;
    const od = G.orders[n];
    if (!od) continue;
    let v = 0;
    G.units[n].forEach(u => (v += c.unitVal(u, false)));
    support += v + orderBonus(od.k);
  }
  for (const [n, side] of Object.entries(b.xsup || {})) {
    if (side !== s || noSup[s]) continue;
    let v = 0;
    G.units[n].forEach(u => (v += c.unitVal(u, false)));
    const od = G.orders[n];
    support += v + (od && ORD[od.k].t === 'S' ? orderBonus(od.k) : 0);
  }
  if (s === 'd' && b.amand != null && !noSup.d) support += amandilSupport(c, b.amand, orderBonus);
  return support;
}
// Поддержка из Нуменора по Амандилю: отряды (+ приказ поддержки, если есть), но не больше 3
const AMANDIL_MAX = 3;
function amandilSupport(c, t, orderBonus) {
  let v = 0;
  G.units[t].forEach(u => (v += c.unitVal(u, false)));
  const od = G.orders[t];
  if (od && od.p === c.me && ORD[od.k].t === 'S') v += orderBonus(od.k);
  const got = Math.max(0, Math.min(AMANDIL_MAX, v));
  if (got) c.hfx.push(`Амандиль: поддержка из Нуменора +${got}`);
  return got;
}
function wallsPower(s) {
  if (s !== 'd') return 0;
  const b = G.battle;
  if (G.units[b.to].length) return hasWalls(b.to) ? 3 : 0;
  return hasWalls(b.to) ? 3 : homeOwner(b.to) === b.def ? 1 : 0;
}
function calcSide(s, supCnt, noSup, walls) {
  const b = G.battle,
    o = OTH(s),
    me = bp(s),
    card = cardOf(s);
  // c.own — свойства своей сыгранной карты, c.foeFx — карты противника, c.foe — номер игрока-противника
  const c = {
    b,
    s,
    o,
    me,
    foe: bp(o),
    walls,
    supCount: supCnt[s],
    hfx: [],
    card,
    own: sideFx(s),
    foeFx: sideFx(o),
    cav: countOf(sideUnits(s), 'к')
  };
  const foeFx = c.foeFx;
  const minus = foeFx.foeUnitMinus ? foeFx.foeUnitMinus(c) : 0;
  c.unitVal = (u, mine) => {
    const v = u === 'о' ? (s === 'a' && walls ? 4 : 0) : UNIT[u].str;
    return mine && minus ? Math.max(0, v - minus) : v;
  };
  const foeHook = (key, v) => (foeFx[key] ? foeFx[key](c, v) : v);
  let units = sideUnitsPower(c);
  units = applyHand(c, 'units', units);
  units = foeHook('foeUnits', units);
  c.ordK = battleOrder(s);
  const order = applyOwn(c, 'order', c.ordK ? ORD[c.ordK].b + evOrdMod(ORD[c.ordK].t) : 0);
  c.orderV = order; // для свойств, которые зависят от силы приказа (Кирьятур)
  const support = supportPower(c, noSup);
  let wallsV = wallsPower(s);
  let cardV = card ? card[1] : 0;
  cardV = applyOwn(c, 'card', cardV);
  if (b.golf[s]) cardV += 2;
  cardV = applyHand(c, 'card', cardV);
  cardV = foeHook('foeCard', cardV);
  const extra0 = applyOwn(c, 'extra', 0);
  units = foeHook('foeUnitsLate', units);
  wallsV = applyOwn(c, 'walls', wallsV);
  const m = { sw: card && !b.disabled[s] ? card[2] : 0, sh: card && !b.disabled[s] ? card[3] : 0 };
  if (cname(s) === T3 && b.t3i && b.t3i[s] != null && !b.disabled[s]) {
    const t = HEROES[P(me).f][b.t3i[s]];
    m.sw += t[2];
    m.sh += t[3];
  }
  if (c.own.marks) c.own.marks(c, m);
  for (const name of handHeroes('marks')) {
    const f = handFx(me, name, 'marks');
    if (f) f(c, m);
  }
  if (b.golf[s]) m.sw += 1;
  let extra = extra0;
  if (evFacBonus(me)) {
    extra += 1;
    c.hfx.push('Событие: +1 к силе');
  }
  const ring = b.ring === s ? 1 : 0;
  const r = {
    units,
    order,
    walls: wallsV,
    support,
    card: cardV,
    extra,
    ring,
    sw: m.sw,
    sh: m.sh,
    hfx: c.hfx
  };
  r.total = units + order + wallsV + support + cardV + extra + ring;
  return r;
}
function calcCore() {
  const b = G.battle,
    walls = hasWalls(b.to),
    { cnt, noSup } = supportCounts();
  const res = { a: calcSide('a', cnt, noSup, walls), d: calcSide('d', cnt, noSup, walls) };
  const both = key => {
    for (const s of ['a', 'd']) {
      const f = sideFx(s)[key];
      if (f) f({ b, s, o: OTH(s) }, res);
    }
  };
  both('afterCards');
  both('afterMarks');
  return res;
}
// подсчёт силы + понятные пояснения, что дало каждое свойство героя
function battleCalc() {
  // в сетевой игре силу считает сервер по полной партии (с картами на руке соперника)
  if (G.battle && G.battle.calc) return G.battle.calc;
  const b = G.battle,
    res = calcCore();
  res.fx = [];
  const F = {
    units: 'к силе войск',
    order: 'к приказу',
    walls: 'к защите замка',
    support: 'к поддержке',
    card: 'к силе карты',
    extra: 'к силе',
    sw: 'меч',
    sh: 'щит'
  };
  const word = (k, d) => {
    if (k === 'sw' || k === 'sh') {
      const n = Math.abs(d),
        w =
          k === 'sw'
            ? n === 1
              ? 'меч'
              : n < 5
                ? 'меча'
                : 'мечей'
            : n === 1
              ? 'щит'
              : n < 5
                ? 'щита'
                : 'щитов';
      return (d > 0 ? '+' : '−') + n + ' ' + w;
    }
    return (d > 0 ? '+' : '−') + Math.abs(d) + ' ' + F[k];
  };
  for (const s of ['a', 'd']) {
    const c = cardOf(s);
    if (!c || !c[4] || b.disabled[s] || b.cancelled) continue;
    b.disabled[s] = true;
    let alt;
    try {
      alt = calcCore();
    } finally {
      b.disabled[s] = false;
    }
    const parts = [];
    for (const t of [s, OTH(s)])
      for (const k of Object.keys(F)) {
        const d = res[t][k] - alt[t][k];
        if (d) parts.push((t === s ? '' : 'противнику ') + word(k, d));
      }
    if (parts.length) res.fx.push(`«${c[0]}» (${P(bp(s)).f}): ${parts.join(', ')}`);
  }
  for (const s of ['a', 'd']) for (const x of res[s].hfx) res.fx.push(`${x} (${P(bp(s)).f})`);
  return res;
}
function inHand(pi, name) {
  const p = P(pi);
  return p.hand.some(i => HEROES[p.f][i] && HEROES[p.f][i][0] === name);
}
function inDiscard(pi, name) {
  const p = P(pi);
  return p.discard.some(i => HEROES[p.f][i] && HEROES[p.f][i][0] === name);
}
// Сыгранная карта уходит в сброс или возвращается на руку (свойства из реестра героев)
function discardCard(side, c, won) {
  if (!c) return;
  const p = P(c.own),
    b = G.battle,
    fx = fxOf(HEROES[c.f][c.i][0]),
    off = !!(b && b.disabled[side]);
  const back =
    (fx.returnsAfterUse && b && b.oriDone && !off) ||
    (won && fx.returnsAfterWin && !off) ||
    (fx.alwaysReturns && !off);
  if (back) p.hand.push(c.i);
  else p.discard.push(c.i);
}
function trackDown(key, pi, steps) {
  const a = G[key];
  let i = a.indexOf(pi);
  for (let k = 0; k < steps && i >= 0 && i < a.length - 1 && P(a[i + 1]).alive; k++, i++) {
    [a[i + 1], a[i]] = [a[i], a[i + 1]];
  }
}
function trackUp(key, pi, steps) {
  const a = G[key];
  let i = a.indexOf(pi);
  for (let k = 0; k < steps && i > 0; k++, i--) {
    [a[i - 1], a[i]] = [a[i], a[i - 1]];
  }
}
// «Линдон 7 (войска 3, поддержка 2, приказ 1, карта 1)» — для журнала
function sideSum(x, pi) {
  const parts = [
    ['войска', x.units],
    ['поддержка', x.support],
    ['приказ', x.order],
    ['замок', x.walls],
    ['карта', x.card],
    ['Кольцо', x.ring],
    ['прочее', x.extra]
  ].filter(([, v]) => v);
  return `${P(pi).f} ${x.total} (${parts.map(([k, v]) => k + ' ' + v).join(', ') || '0'})`;
}
function battleResolve() {
  const b = G.battle,
    r = battleCalc();
  for (const x of r.fx) b.notes.push(x + '.');
  let tieA = ringRank(b.att) < ringRank(b.def);
  if (hasFx('a', 'winsTies')) tieA = true;
  if (hasFx('d', 'winsTies')) tieA = false;
  const attWins = b.radaA ? true : r.a.total > r.d.total || (r.a.total === r.d.total && tieA);
  b.notes.push(`Сила: ${sideSum(r.a, b.att)}; ${sideSum(r.d, b.def)}.`);
  if (!b.radaA && r.a.total === r.d.total)
    b.notes.push(`Равенство — побеждает тот, кто выше на треке Кольца: ${P(attWins ? b.att : b.def).f}.`);
  const W = attWins ? 'a' : 'd',
    L = OTH(W);
  let loss = Math.max(0, r[W].sw - r[L].sh);
  if (hasFx(L, 'noLosses') || b.radaA) loss = 0;
  b.res = {
    attWins,
    W,
    L,
    ta: r.a.total,
    td: r.d.total,
    killed: 0,
    lostFoot: 0,
    before: sideUnits(L).length
  };
  sarumanTakes(W);
  const victims = sideUnits(L);
  loss = Math.min(loss, victims.length);
  if (loss > 0) {
    b.stage = 'kill';
    b.ask = { side: L, kind: 'kill', n: loss };
    return gate(bp(L), `Поражение. Мечи противника: выберите ${loss} своих отряд(а), которые погибнут.`);
  }
  resolve2();
}
function killAnswer(idx) {
  const b = G.battle,
    L = b.res.L;
  const list = sideUnits(L);
  const set = new Set(idx);
  const dead = list.filter((_, i) => set.has(i));
  setSideUnits(
    L,
    list.filter((_, i) => !set.has(i))
  );
  b.res.killed = dead.length;
  b.res.lostFoot = dead.filter(u => u === 'п').length;
  b.res.lost = dead;
  b.ask = null;
  restoreAskOrGo();
}
// Тауриэль: проигравший сам выбирает, какой погибший от мечей отряд восстановить (или никакой)
function restoreOptions(side) {
  const R = G.battle.res;
  if (!hasFx(side, 'restoresLost') || !R.lost || !R.lost.length) return [];
  const me = bp(side);
  return [...new Set(R.lost)].filter(u => count(me, u) < UNIT[u].lim);
}
function restoreAskOrGo() {
  const b = G.battle,
    L = b.res.L,
    opts = restoreOptions(L);
  if (!opts.length) return resolve2();
  b.stage = 'restore';
  b.ask = { side: L, kind: 'restore', opts };
  return gate(bp(L), 'Тауриэль: какой погибший отряд восстановить?');
}
function restoreAnswer(u) {
  const b = G.battle;
  b.restoreU = b.ask.opts.includes(u) ? u : null;
  b.ask = null;
  resolve2();
}
// Саруман: если его сторона победила, на оспариваемой территории есть место и не превышен
// лимит отрядов этого вида, выбранный отряд противника переходит к ней; иначе остаётся у противника
function sarumanTakes(W) {
  const b = G.battle,
    sr = b.sarUnit;
  if (!sr || sr.side !== W) return;
  const L = OTH(W),
    list = sideUnits(L),
    u = list[sr.idx];
  if (u !== sr.u) return;
  const mine = W === 'a' ? b.moving : G.units[b.to];
  const have = count(bp(W), u) + (W === 'a' ? countOf(b.moving, u) : 0); // идущие в атаку ещё не на карте
  if (mine.length >= CAP || have >= UNIT[u].lim) {
    const why = mine.length >= CAP ? 'на территории нет места' : `у вас уже все ${UNIT[u].lim} (лимит)`;
    b.notes.push(`Саруман: ${why} — ${UNIT[u].name.toLowerCase()} остаётся у противника.`);
    return;
  }
  setSideUnits(
    L,
    list.filter((_, i) => i !== sr.idx)
  );
  if (W === 'a') b.moving = [...b.moving, u];
  else G.units[b.to] = [...G.units[b.to], u];
  b.notes.push(`Саруман: ${UNIT[u].name.toLowerCase()} переходит к ${fname(W)}.`);
  b.sarUnit = null; // отряд уже у Сарумана — дальше считается как свой
}
function resolve2() {
  const b = G.battle,
    R = b.res,
    fA = P(b.att).f,
    fD = P(b.def).f;
  if (R.attWins) {
    let surv = G.units[b.to].filter(u => u !== 'о');
    surv = sirenKill(surv, 'a');
    {
      const u = taurielPick('d');
      if (u && surv.length < CAP) {
        surv.push(u);
        b.added = (b.added || 0) + 1;
        R.notes_t = 'Тауриэль восстанавливает отряд: ' + UNIT[u].name.toLowerCase() + '.';
      }
    }
    G.units[b.to] = [];
    R.notes = [`Победа ${fA} в «${D.names[b.to]}» (${R.ta}:${R.td}). ${fD}: потери ${R.killed}.`];
    let dests = retreatOptions(b.to, b.def, b.from);
    if (hasFx('a', 'pushesTwo') && !galProt('d')) {
      const f2 = far2(b.to, b.def, b.from);
      if (f2.length) {
        dests = f2;
        R.notes.push('Келеборн отбрасывает противника на две территории дальше.');
      }
    }
    G.bld[b.to] = {};
    G.units[b.to] = b.moving;
    G.arrived[b.to] = b.moving.length;
    G.owner[b.to] = b.att;
    G.orders[b.to] = null;
    if (surv.length && dests.length) {
      b.surv = surv;
      b.stage = 'retreat';
      b.ask = { side: 'd', kind: 'retreat', opts: dests, scatter: hasFx('d', 'scatterRetreat') };
      return gate(
        b.def,
        `Поражение. Куда отступают выжившие (${surv.map(u => UNIT[u].name.toLowerCase()).join(', ')})?`
      );
    }
    if (surv.length) R.notes.push('Отступать некуда — выжившие погибли.');
  } else {
    let surv = b.moving.filter(u => u !== 'о');
    surv = sirenKill(surv, 'd');
    {
      const u = taurielPick('a');
      if (u) {
        surv.push(u);
        b.added = (b.added || 0) + 1;
        R.notes_t = 'Тауриэль восстанавливает отряд: ' + UNIT[u].name.toLowerCase() + '.';
      }
    }
    if (hasFx('d', 'pushesTwo') && !galProt('a') && surv.length) {
      const f2 = far2(b.to, b.att, -1).filter(t => t !== b.from);
      if (f2.length) {
        R.notes = [
          `${fD} отбивает атаку на «${D.names[b.to]}» (${R.ta}:${R.td}). ${fA}: потери ${R.killed}. Келеборн отбрасывает противника на две территории дальше.`
        ];
        b.surv = surv;
        b.stage = 'retreat';
        b.ask = { side: 'a', kind: 'retreat', opts: f2, scatter: hasFx('a', 'scatterRetreat') };
        if (!G.units[b.from].length) leaveOrigin(b.from, b.att);
        return gate(b.att, 'Келеборн отбрасывает ваши войска. Куда отступают выжившие?');
      }
    }
    const back = G.units[b.from].concat(surv);
    const fit = back.slice(0, CAP);
    G.units[b.from] = fit;
    if (fit.length) G.owner[b.from] = b.att;
    else leaveOrigin(b.from, b.att);
    R.notes = [
      `${fD} отбивает атаку на «${D.names[b.to]}» (${R.ta}:${R.td}). ${fA}: потери ${R.killed}, войска вернулись в «${D.names[b.from]}».`
    ];
    if (hasFx('a', 'pushesTwo') && !galProt('d')) {
      const ds = G.units[b.to].filter(u => u !== 'о');
      const dests = retreatOptions(b.to, b.def, b.from);
      G.units[b.to] = [];
      leaveOrigin(b.to, b.def);
      G.orders[b.to] = null;
      R.notes.push(`Келеборн: ${fD} тоже отступает, «${D.names[b.to]}» остаётся пустой.`);
      if (ds.length && dests.length) {
        b.surv = ds;
        b.stage = 'retreat';
        b.ask = { side: 'd', kind: 'retreat', opts: dests, scatter: hasFx('d', 'scatterRetreat') };
        return gate(b.def, `Келеборн: ваши войска должны отступить из «${D.names[b.to]}». Куда?`);
      }
      if (ds.length) R.notes.push('Отступать некуда — войска погибли.');
    }
  }
  resolve3();
}
function retreatAnswer(dest, perUnit) {
  const b = G.battle,
    R = b.res;
  let lost = 0;
  const rp = bp((b.ask && b.ask.side) || 'd');
  const place = (u, d) => {
    if (d != null && G.units[d].length < CAP) {
      G.units[d].push(u);
      G.owner[d] = rp;
      G.arrived = G.arrived || {};
      G.arrived[d] = (G.arrived[d] || 0) + 1;
    } else lost++;
  };
  if (perUnit) b.surv.forEach((u, i) => place(u, perUnit[i]));
  else b.surv.forEach(u => place(u, dest));
  R.notes.push(
    `Отступление ${P(rp).f}${dest != null ? ` в «${D.names[dest]}»` : ''}${lost ? `, ${lost} отряд(а) не поместились и погибли` : ''}.`
  );
  b.surv = null;
  b.ask = null;
  resolve3();
}
// Конец боя: награды героев, карты в сброс, приказы, запись итога, действия после боя
function resolve3() {
  const b = G.battle,
    R = b.res,
    W = R.W,
    L = R.L,
    notes = b.notes.concat(R.notes);
  if (R.attWins && hasFx('d', 'pushesTwo') && !galProt('a')) celebornPullback(b, notes);
  const winP = bp(W),
    loseP = bp(L);
  if (R.notes_t) notes.push(R.notes_t);
  if (R.notes_s) notes.push(R.notes_s);
  heroBattleRewards({ b, W, winP, loseP, notes });
  discardBattleCards(b, W);
  for (const pi of [b.att, b.def]) refillHand(P(pi));
  clearBattleOrders(b, R, notes);
  if (b.ring) G.ringUsed = true;
  log(notes.join(' '));
  recordLastBattle(b, R, W, L);
  rewardUnitsLost(b);
  b.post = heroPostActions(W);
  nextPost();
}
// Келеборн защитника: армия победителя тоже отходит, территория остаётся пустой
function celebornPullback(b, notes) {
  const mv = G.units[b.to];
  G.units[b.to] = [];
  G.units[b.from] = G.units[b.from].concat(mv).slice(0, CAP);
  G.owner[b.from] = b.att;
  leaveOrigin(b.to, b.def);
  notes.push('Келеборн: армия победителя тоже отходит, территория остаётся пустой.');
}
// Сыгранные карты — в сброс или обратно на руку (Грима, Радагаст и свойства самих карт)
function discardBattleCards(b, W) {
  if (b.stolen) {
    const sc = b.stolen.card;
    if (W === b.stolen.side) P(sc.own).discard.push(sc.i);
    else P(sc.own).hand.push(sc.i);
    discardCard(b.stolen.side, b.grimaCard, W === b.stolen.side);
    discardCard(OTH(b.stolen.side), b.card[OTH(b.stolen.side)], W !== b.stolen.side);
  } else if (b.radaA && b.card.d) {
    discardCard('a', b.card.a, true);
    P(b.card.d.own).hand.push(b.card.d.i);
  } else {
    discardCard('a', b.card.a, W === 'a');
    discardCard('d', b.card.d, W === 'd');
  }
}
// Использованные приказы поддержки и защиты снимаются; Углук переносит приказ атаки
function clearBattleOrders(b, R, notes) {
  for (const [n, side] of Object.entries(b.sup)) {
    if (hasFx(side, 'keepsSupportOrders')) continue;
    G.orders[n] = null;
  }
  const od = G.orders[b.to];
  const defUsed = !R.attWins && !b.defOff && od && od.p === b.def && ORD[od.k].t === 'D';
  if (defUsed && !hasFx('d', 'carriesOrder')) {
    G.orders[b.to] = null;
    notes.push('Приказ защиты использован и снят.');
  }
  if (!hasFx('a', 'carriesOrder')) return;
  if (R.attWins && G.owner[b.to] === b.att && G.units[b.to].length) {
    G.orders[b.to] = { p: b.att, k: b.ok };
    notes.push(`Углук: приказ переходит в «${D.names[b.to]}».`);
  } else if (!R.attWins && G.units[b.from].length && G.owner[b.from] === b.att) {
    G.orders[b.from] = { p: b.att, k: b.ok };
    notes.push('Углук: приказ остаётся.');
  }
}
// Итог боя для журнала, ботов и интерфейса
function recordLastBattle(b, R, W, L) {
  const cn = s => {
    const c = b.card[s];
    return c && HEROES[c.f] && HEROES[c.f][c.i] ? HEROES[c.f][c.i][0] : '';
  };
  G.lastBattle = {
    id: G.round + '-' + G.log.length + '-' + b.to,
    to: b.to,
    att: b.att,
    def: b.def,
    W,
    ta: R.ta,
    td: R.td,
    lossA: L === 'a' ? R.killed : 0,
    lossD: L === 'd' ? R.killed : 0,
    cardA: cn('a'),
    cardD: cn('d')
  };
}
// Свойства «на руке» за погибшие в бою отряды (Алатар)
function rewardUnitsLost(b) {
  const u1 = [b.att, b.def].reduce(
    (x, pi) => x + G.units.reduce((y, L, t) => y + (G.owner[t] === pi ? L.length : 0), 0),
    0
  );
  const dead = Math.max(0, (b.u0 || 0) + (b.added || 0) - u1);
  if (!dead) return;
  for (const pi of [b.att, b.def])
    if (P(pi).alive)
      for (const name of handHeroes('onUnitsLost')) {
        const f = handFx(pi, name, 'onUnitsLost');
        if (f) f(pi, dead);
      }
}
function far2(t, pi, exclude) {
  const ok = n => G.owner[n] === pi || (G.owner[n] === -1 && !G.units[n].length);
  const out = new Set();
  for (const n of ADJ[t]) {
    if (n === exclude || !ok(n)) continue;
    for (const m of ADJ[n])
      if (m !== t && m !== exclude && !ADJ[t].has(m) && ok(m) && G.units[m].length < CAP) out.add(m);
  }
  return [...out];
}
function sirenKill(surv, winSide) {
  const b = G.battle,
    sr = b.sirenUnit;
  if (!sr || sr.by !== winSide) return surv;
  const i = surv.indexOf(sr.u);
  if (i < 0) return surv;
  surv = surv.slice();
  surv.splice(i, 1);
  b.res.notes_s = 'Сирен уничтожает отряд противника: ' + UNIT[sr.u].name.toLowerCase() + '.';
  return surv;
}
function taurielPick(side) {
  const b = G.battle;
  return b.res.L === side && b.restoreU ? b.restoreU : null;
}
function retreatOptions(t, pi, exclude) {
  return [...ADJ[t]].filter(
    n =>
      n !== exclude &&
      G.units[n].length < CAP &&
      (G.owner[n] === pi || (G.owner[n] === -1 && !G.units[n].length))
  );
}
// Следующее действие после боя (Гвайхир, Бильбо и др.) или конец боя
function nextPost() {
  const b = G.battle;
  if (!(b.post && b.post.length)) {
    endBattle();
    return;
  }
  const q = b.post[0],
    act = HERO_POST[q.kind];
  b.stage = 'post';
  b.ask = q;
  return gate(bp(q.side), act ? act.prompt : '');
}
// Награды героев после боя: за победу, за участие (карты на руке), прочее
function heroBattleRewards({ b, W, winP, loseP, notes }) {
  const wf = sideFx(W);
  if (wf.onWin) wf.onWin({ b, s: W, o: OTH(W), me: winP, winP, loseP, notes });
  G.players.forEach((p, pi) => {
    if (!p.alive) return;
    for (const name of handHeroes('onBattleEnd')) {
      const f = handFx(pi, name, 'onBattleEnd');
      if (f) f({ b, notes }, pi);
    }
  });
  for (const s of ['a', 'd']) {
    const f = sideFx(s).onBattleEnd;
    if (f) f({ b, s, o: OTH(s), me: bp(s), notes });
  }
}
// Список действий после боя, в порядке свойства post.order
function heroPostActions(W) {
  const list = [];
  for (const s of ['a', 'd']) {
    const p = sideFx(s).post;
    if (!p || p.manual) continue;
    if (p.winnerOnly && s !== W) continue;
    if (p.when && !p.when({ b: G.battle, s, o: OTH(s), me: bp(s) })) continue;
    list.push({ side: s, kind: p.kind, order: p.order });
  }
  return list.sort((x, y) => x.order - y.order).map(({ side, kind }) => ({ side, kind }));
}
function postAnswer(v) {
  const b = G.battle,
    q = b.post.shift(),
    act = HERO_POST[q.kind];
  if (act) act.answer({ b, s: q.side, o: OTH(q.side), me: bp(q.side) }, v);
  nextPost();
}
function endBattle() {
  const att = G.battle.att;
  G.battle = null;
  G.cur = att;
  checkElims();
  if (G.phase === 'over') return;
  afterAttackStep();
}
