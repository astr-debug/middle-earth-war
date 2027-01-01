// Боты: замыслы (расстановка приказов); первый на Палантире видит приказы противников
// ---------- замыслы ----------
function botPlan(pi) {
  botDecideFairly(pi, () => botPlanOnce(pi));
}
function botPlanOnce(pi) {
  if (!window._SIM && botLv(pi).K > 1) {
    try {
      if (botPlanSearch(pi)) {
        askApplyOrders(pi);
        botPalantirDefense(pi);
        botCmd('planDone', pi);
        return botTellPlan(pi);
      }
    } catch (e) {
      console.error('bot search', e);
    }
  }
  botPlanCore(pi);
  askApplyOrders(pi);
  botPalantirDefense(pi);
  botCmd('planDone', pi);
  botTellPlan(pi);
}
// Замыслы бота: атаки на самые выгодные цели, защита угрожаемых земель, поддержка своих боёв
function botPlanCore(pi) {
  const lv = botLv(pi),
    st = botStyle(),
    ag = aggrEff(pi),
    dm = distMap(pi),
    foc = teamFocus(pi),
    relax = Math.min(0.6, stall() * 0.15);
  const mine = [];
  for (let t = 0; t < N; t++) if (G.owner[t] === pi && (G.units[t].length || hasBuildings(t))) mine.push(t);
  const cands = planAttackCands(pi, mine, ag, dm, foc);
  const { picks, used } = planPickAttacks(pi, cands, lv, relax);
  const rest = mine.filter(t => !used.has(t));
  const { thr, dset, di } = planDefense(pi, rest, lv);
  planSupport(pi, rest, picks, thr, dset, foc);
  planRestDefense(pi, thr, lv, di);
}
// Варианты походов: из каждой своей земли с войсками в каждую соседнюю, с оценкой выгоды
function planAttackCands(pi, mine, ag, dm, foc) {
  const cands = [];
  for (const t of mine) {
    if (!G.units[t].length) continue;
    const leave =
      t === P(pi).home || CASTLE.has(t) ? threat(t, pi) * tValue(t, pi) * 0.5 : threat(t, pi) * 0.6;
    for (const n of ADJ[t]) {
      const o = G.owner[n];
      if (o >= 0 && o !== pi && (allied(pi, o) || askSpares(pi, o))) continue; // союзник или «не нападай»
      if (o === pi) {
        if (
          dm[n] < dm[t] &&
          dm[t] < 99 &&
          G.units[n].length + G.units[t].length <= CAP &&
          threat(t, pi) < 0.5
        )
          cands.push({
            t,
            n,
            sc:
              0.55 * ag +
              (dm[n] === 1 ? 0.3 : 0) +
              Math.min(1, stall() * 0.2) +
              (foc != null && [...ADJ[n]].includes(foc) ? 0.4 : 0) +
              botNoise(pi) * 0.5,
            battle: false
          });
        continue;
      }
      const free = o < 0 && !G.units[n].length;
      let sc,
        battle = false;
      if (o < 0 && G.units[n].length) continue;
      const eb = o >= 0 ? 1.5 : 0;
      if (free) sc = (tValue(n, pi) + eb) * 0.9 * ag - leave * 0.7;
      else {
        battle = true;
        const p = estAttack(pi, t, n, G.units[t], false, 1);
        sc =
          p * (tValue(n, pi) * 1.3 + eb + 0.4 * G.units[n].length) * ag * foePri(pi, o) -
          (1 - p) * (1.2 + 0.5 * G.units[t].length) -
          leave;
        if (n === foc) sc += 0.8 * (1 + stall() * 0.3);
      }
      cands.push({ t, n, sc: sc + botNoise(pi), battle });
    }
  }
  return cands;
}
// Лучшие походы (не больше трёх, боёв — не больше, чем позволяет уровень) и приказы атаки на них
function planPickAttacks(pi, cands, lv, relax) {
  cands.sort((a, b) => b.sc - a.sc);
  const used = new Set(),
    tgt = new Set(),
    picks = [];
  let nb = 0;
  for (const c of cands) {
    if (picks.length >= 3) break;
    if (used.has(c.t) || tgt.has(c.n) || c.sc < lv.thr - relax) continue;
    if (c.battle && nb >= lv.maxA) continue;
    if (c.battle) nb++;
    used.add(c.t);
    tgt.add(c.n);
    picks.push(c);
  }
  const aKeys = ['A1', 'A0', 'Am'];
  picks.sort((a, b) => b.battle - a.battle || b.sc - a.sc);
  picks.forEach((c, i) => botCmd('setOrder', c.t, aKeys[i], pi, true));
  return { picks, used };
}
// Защита самых угрожаемых и ценных земель
function planDefense(pi, rest, lv) {
  const thr = rest
    .map(t => ({ t, v: threat(t, pi) * tValue(t, pi) + botNoise(pi) * 0.5 }))
    .sort((a, b) => b.v - a.v);
  const dK = ['D2', 'D1'];
  let di = 0;
  const dset = new Set();
  for (const x of thr) {
    if (di >= lv.maxD) break;
    if (x.v < 0.4) break;
    botCmd('setOrder', x.t, dK[di++], pi, true);
    dset.add(x.t);
  }
  return { thr, dset, di };
}
// Поддержка: соседи наших целей, наших угрожаемых земель и целей союзников
function planSupport(pi, rest, picks, thr, dset, foc) {
  const want = new Set([
    ...picks.filter(c => c.battle).map(c => c.n),
    ...thr.filter(x => x.v >= 0.4).map(x => x.t)
  ]);
  if (foc != null) want.add(foc);
  // приказы атаки союзников, поставленные раньше нас: поддержим их цели
  G.orders.forEach((o, t) => {
    if (o && o.p !== pi && allied(pi, o.p) && ORD[o.k].t === 'A')
      for (const n of ADJ[t]) {
        const ow = G.owner[n];
        if (ow >= 0 && !allied(pi, ow)) want.add(n);
      }
  });
  const sups = rest
    .filter(t => !dset.has(t) && G.units[t].length && [...ADJ[t]].some(n => want.has(n)))
    .map(t => ({
      t,
      v: strength(G.units[t], false) + ([...ADJ[t]].includes(foc) ? 2 : 0) + botNoise(pi) * 0.3
    }))
    .sort((a, b) => b.v - a.v);
  const sK = ['S1', 'S0'];
  sups.slice(0, 2).forEach((x, i) => botCmd('setOrder', x.t, sK[i], pi, true));
}
// Оставшиеся приказы защиты — на самые ценные земли
function planRestDefense(pi, thr, lv, di) {
  const dK = ['D2', 'D1'];
  for (const x of thr) {
    if (di >= lv.maxD) break;
    if (G.orders[x.t]) continue;
    botCmd('setOrder', x.t, dK[di++], pi, true);
  }
}

// Первый на Палантире видит приказы противников: защита туда, куда метят их атаки
function botPalantirDefense(pi) {
  const lv = botLv(pi);
  if (palSees(pi) && lv.learn) {
    // поставить защиту туда, куда смотрят раскрытые атаки противника
    const used = usedOrders(pi);
    const freeD = ['D2', 'D1'].find(k => !used.has(k));
    if (freeD) {
      let best = null,
        bv = 0.5;
      for (let t = 0; t < N; t++) {
        if (G.owner[t] !== pi || !(G.units[t].length || hasBuildings(t))) continue;
        const o = G.orders[t];
        if (o && ORD[o.k].t !== 'S') continue;
        let hit = 0;
        for (const n of ADJ[t]) {
          const od = G.orders[n];
          if (od && od.p !== pi && ORD[od.k].t === 'A') hit = 1;
        }
        const v = hit * threat(t, pi) * tValue(t, pi);
        if (v > bv) {
          bv = v;
          best = t;
        }
      }
      if (best != null) botCmd('setOrder', best, freeD, pi, true);
    }
  }
}
