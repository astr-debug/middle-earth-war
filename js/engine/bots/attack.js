// Боты: походы и поддержка
// ---------- атаки ----------
function chooseMove(pi, from) {
  const lv = botLv(pi),
    st = botStyle(),
    ag = aggrEff(pi),
    dm = distMap(pi),
    m = movable(from),
    foc = teamFocus(pi),
    relax = Math.min(0.6, stall() * 0.15);
  if (!m) return null;
  const all = G.units[from].map((u, i) => ({ u, i })).filter(x => x.i < m);
  let best = null;
  for (const n of ADJ[from]) {
    const o = G.owner[n];
    if (o >= 0 && o !== pi && allied(pi, o)) continue;
    const enemy = o !== -1 && o !== pi && (G.units[n].length || hasBuildings(n) || homeOwner(n) === o);
    if (!enemy) {
      if (o === -1 && G.units[n].length) continue;
      const room = CAP - (o === pi ? G.units[n].length : 0);
      if (room <= 0) continue;
      let take = all.filter(x => x.u !== 'о' || hasWalls(n));
      if (!take.length) take = all;
      const keep =
        (from === P(pi).home || CASTLE.has(from)) && threat(from, pi) > 0.45 && G.units[from].length > 1;
      if (keep) take = take.slice(0, Math.max(1, take.length - 1));
      take = take.slice(0, room);
      if (!take.length) continue;
      let sc =
        o === pi
          ? Math.max(
              (threat(n, pi) - threat(from, pi)) * tValue(n, pi) * 0.6 - 0.3,
              dm[n] < dm[from] && threat(from, pi) < 0.5
                ? 0.5 * ag + Math.min(1, stall() * 0.2) + (foc != null && [...ADJ[n]].includes(foc) ? 0.4 : 0)
                : -1
            )
          : tValue(n, pi) * 0.9 * ag;
      if (keep) sc += 0.2;
      sc += botNoise(pi) * 0.5;
      if (!best || sc > best.sc) best = { n, take: take.map(x => x.i), sc };
      continue;
    }
    const free = false;
    const S = G.solo;
    if (!free && S.bc && S.bc.r === G.round && (S.bc[pi] || 0) >= lv.maxA) continue;
    let take = all.filter(x => x.u !== 'о' || hasWalls(n));
    if (!take.length) continue;
    if (free) {
      take = take.slice(0, CAP);
      const sc = (tValue(n, pi) + 1.5) * 1.1 * ag + botNoise(pi) * 0.5;
      if (!best || sc > best.sc) best = { n, take: take.map(x => x.i), sc };
      continue;
    }
    const p = estAttack(
      pi,
      from,
      n,
      take.map(x => x.u),
      true,
      ORD[G.orders[from].k].b
    );
    const sc =
      p * (tValue(n, pi) * 1.3 + 1.5 + 0.4 * G.units[n].length) * ag * foePri(pi, o) -
      (1 - p) * (1.2 + 0.5 * take.length) +
      botNoise(pi) +
      (n === foc ? 0.8 * (1 + stall() * 0.3) : 0);
    if (!best || sc > best.sc) best = { n, take: take.map(x => x.i), sc, p };
  }
  if (!best || best.sc < lv.thr * 0.8 - relax) return null;
  return best;
}
function botAttack(pi) {
  const srcs = [];
  G.orders.forEach((o, t) => {
    if (o && o.p === pi && ORD[o.k].t === 'A') srcs.push(t);
  });
  if (!srcs.length) {
    botCmd('afterAttackStep');
    return;
  }
  const from = srcs[0];
  botCmd('attackPickFrom', from);
  const mv = chooseMove(pi, from);
  if (!mv) {
    botCmd('attackCancelOrder');
    return;
  }
  if (mv.p != null) botCmd('botCountAttack', pi);
  botCmd('attackPickTo', mv.n);
  botCmd('attackSetTakeList', mv.take);
  const err = botCmd('attackGo');
  if (err) {
    botCmd('attackResetTo', from);
    if (G.orders[from]) botCmd('attackCancelOrder');
    else botCmd('afterAttackStep');
  }
}

// v2: чужой бой — помогаем тому, кто слабее, против сильного и опасного для нас
function powerOf(i) {
  let v = 0;
  for (let t = 0; t < N; t++)
    if (G.owner[t] === i) {
      v += 1 + (CASTLE.has(t) ? 2 : 0) + strength(G.units[t], false) * 0.5;
    }
  return v;
}
function menaceTo(pi, e) {
  let m = 0;
  for (let t = 0; t < N; t++)
    if (G.owner[t] === pi)
      for (const n of ADJ[t])
        if (G.owner[n] === e)
          m += strength(G.units[n], false) * (t === P(pi).home || CASTLE.has(t) ? 1.5 : 1);
  return m;
}
// v2: кого бить в первую очередь — лидера (чаще всего человека) и тех, кого можно добить
function foePri(pi, o) {
  if (o < 0 || !botLv(pi).v2) return 1;
  const S = G.solo;
  const key = 'fp' + G.round;
  S._fp = S._fp && S._fp.k === key ? S._fp : { k: key, pw: {} };
  const pw = i => S._fp.pw[i] ?? (S._fp.pw[i] = powerOf(i));
  const en = enemiesOf(pi);
  const top = Math.max(...en.map(pw));
  let k = 1;
  if (pw(o) >= top - 0.01 && en.length > 1) k += 0.25;
  if (terrCount(o) <= 3) k += 0.35;
  if (!isBot(o) && pw(o) >= top - 0.01) k += 0.1;
  return k;
}
function botNeutralSide(pi) {
  const b = G.battle;
  const pa = powerOf(b.att),
    pd = powerOf(b.def),
    my = powerOf(pi);
  const ra = pa + menaceTo(pi, b.att) * 0.8,
    rd = pd + menaceTo(pi, b.def) * 0.8;
  const d = ra - rd;
  if (Math.abs(d) < my * 0.15 + 1) return null;
  return d > 0 ? 'd' : 'a';
}
