// Боты: выбор карты героя в бою
// ---------- бой: выбор карты ----------
function oppWeights(side, pi) {
  // какие карты вероятнее у противника (учёт привычек человека)
  const b = G.battle,
    o = OTH(side),
    en = bp(o),
    p = P(en),
    lv = botLv(pi);
  let L = [...p.hand];
  if (side === 'd' && b.card.a) L.push(b.card.a.i);
  if (!L.length) L = [...p.discard];
  const m = botMem(),
    tab = (o === 'a' ? m.cardsA : m.cardsD) || {};
  return L.map(j => ({ j, w: 1 + (lv.opp ? (tab[p.f + '|' + HEROES[p.f][j][0]] || 0) * lv.opp : 0) }));
}
function battleWinner(r, ca, cd) {
  const b = G.battle;
  let tieA = ringRank(b.att) < ringRank(b.def);
  const na = ca && HEROES[ca.f][ca.i][0],
    nd = cd && HEROES[cd.f][cd.i][0];
  if (fxOf(na).winsTies) tieA = true;
  if (fxOf(nd).winsTies) tieA = false;
  return r.a.total > r.d.total || (r.a.total === r.d.total && tieA) ? 'a' : 'd';
}
// Грубая оценка свойств, которые срабатывают до подсчёта (bot в реестре героев): [плюс себе, минус противнику]
function preAdj(s, nm, oppSide, oppCard, me) {
  const fx = fxOf(nm);
  if (!fx.bot) return [0, 0];
  const c = {
    b: G.battle,
    s,
    me,
    oppSide,
    oppCard,
    mineU: sideUnits(s),
    oppU: sideUnits(oppSide),
    base,
    my: 0,
    op: 0
  };
  fx.bot(c);
  return [c.my, c.op];
}
function stakeOf(pi) {
  const b = G.battle;
  return (
    (b.def === pi ? 1.25 : 1) * 3 +
    tValue(b.to, pi) * 1.2 +
    (sideUnits('a').length + sideUnits('d').length) * 0.3
  );
}
// полезность пары карт (моя mi против их oj) для стороны side
function pairU(side, mc, oc, pi) {
  const b = G.battle,
    o = OTH(side),
    me = bp(side),
    en = bp(o);
  const sv = {
    a: b.card.a,
    d: b.card.d,
    la: b.last.a,
    ld: b.last.d,
    dis: b.disabled,
    bl: b.blocked,
    hm: [...P(me).hand],
    ho: [...P(en).hand]
  };
  b.card[side] = mc;
  b.card[o] = oc;
  b.last[side] = P(me).hand.length === 1;
  b.last[o] = P(en).hand.length <= 1;
  b.disabled = {};
  b.blocked = {};
  P(me).hand = P(me).hand.filter(x => x !== mc.i);
  if (oc) P(en).hand = P(en).hand.filter(x => x !== oc.i);
  const nmM = HEROES[mc.f][mc.i][0],
    nmO = oc ? HEROES[oc.f][oc.i][0] : '';
  if (fxOf(nmM).protects && oc) b.disabled[o] = true;
  if (fxOf(nmO).protects) b.disabled[side] = true;
  let r;
  try {
    r = calcCore();
  } finally {
    b.card.a = sv.a;
    b.card.d = sv.d;
    b.last.a = sv.la;
    b.last.d = sv.ld;
    b.disabled = sv.dis;
    b.blocked = sv.bl;
    P(me).hand = sv.hm;
    P(en).hand = sv.ho;
  }
  const stake = stakeOf(pi);
  if (side === 'd' && fxOf(nmM).cancelsAttack && !b.disabled[side]) return stake * 0.6;
  if (side === 'a' && fxOf(nmO).cancelsAttack && !b.disabled[o]) return -stake * 0.2;
  const am = b.disabled[side] ? [0, 0] : preAdj(side, nmM, o, oc, me),
    ao = b.disabled[o] || !oc ? [0, 0] : preAdj(o, nmO, side, mc, en);
  r[side].total += am[0] + ao[1];
  r[o].total += am[1] + ao[0];
  const rt = G.ring.find(i => P(i).alive);
  if (!G.ringUsed && !b.ring) {
    if (rt === me) r[side].total += 1;
    else if (rt === en) r[o].total += 0.5;
  }
  const W = battleWinner(r, side === 'a' ? mc : oc, side === 'a' ? oc : mc),
    win = W === side;
  const ws = r[W].sw,
    ls = r[OTH(W)].sh;
  let loss = Math.max(0, ws - ls);
  const loserCard = W === side ? nmO : nmM;
  if (loserCard === 'Том Бомбадил') loss = 0;
  let u =
    (win ? stake : -stake) + (win ? 0.7 : -0.7) * Math.min(loss, sideUnits(W === side ? o : side).length);
  u += 0.06 * (r[side].total - r[o].total);
  if (win) u += fxOf(nmM).botWin || 0;
  return u;
}
function spendCost(pi, f, i) {
  const lv = botLv(pi),
    c = HEROES[f][i];
  let v = c[1];
  const keep = fxOf(c[0]).botKeep;
  if (keep) v += keep(pi, f);
  const h = P(pi).hand.length;
  if (h <= 1) return 0;
  if (h <= 2) v *= 0.5;
  return v * lv.hold * botStyle().hold;
}
function rowFor(side, pi, i, opp) {
  // ожидаемая полезность моей карты i
  const f = P(pi).f,
    nm = HEROES[f][i][0],
    en = bp(OTH(side)),
    ef = P(en).f;
  const W = opp.reduce((s, x) => s + x.w, 0);
  const U = mc => opp.reduce((s, x) => s + x.w * pairU(side, mc, { f: ef, i: x.j, own: en }, pi), 0) / W;
  const row = fxOf(nm).botRow;
  if (row) {
    const v = row({ pi, f, i, U });
    if (v != null) return v;
  }
  return U({ f, i, own: pi }) - spendCost(pi, f, i);
}
function botPickCard(side, pi) {
  const lv = botLv(pi),
    p = P(pi),
    opp = oppWeights(side, pi);
  let rows = p.hand
    .filter(i => !evCardBanned(pi, i))
    .map(i => ({ i, u: rowFor(side, pi, i, opp) + botNoise(pi) * 0.6 }));
  rows.sort((a, b) => b.u - a.u);
  let pick = rows[0].i;
  if (rnd() > lv.best) pick = rows[Math.floor(rnd() * rows.length)].i;
  return pick;
}
