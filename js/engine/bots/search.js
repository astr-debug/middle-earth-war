// Боты: перебор вариантов приказов с проигрыванием раунда
// ---------- поиск: перебор вариантов приказов с проигрыванием раунда вперёд ----------
// Как в современных ботах для «Дипломатии» (SearchBot): кандидаты берутся из эвристической политики,
// каждый проверяется симуляцией раунда, где соперники ходят по своей политике; выбирается лучший по оценке позиции.
function posValue(i) {
  if (!P(i).alive) return -30;
  let v = 0;
  for (let t = 0; t < N; t++)
    if (G.owner[t] === i) {
      v += 1 + (CASTLE.has(t) ? 3 : 0);
      const h = homeOwner(t);
      if (h === i) v += 3;
      else if (h >= 0) v += 2;
      const b = G.bld[t];
      if (b.mine) v += 0.6;
      if (b.barracks) v += 0.3;
      if (b.fort) v += 1;
      v += strength(G.units[t], false) * 0.55;
    }
  v += Math.min(P(i).coins, 12) * 0.08;
  v += P(i).hand.length * 0.15;
  const n = G.players.length;
  for (const k of ['arken', 'palantir', 'ring']) {
    const r = G[k].indexOf(i);
    if (r >= 0) v += ((n - r) / n) * 0.8;
  }
  return v;
}
function relValue(pi) {
  const en = enemiesOf(pi);
  const my = posValue(pi);
  if (!en.length) return my + 50;
  const ev = en.map(posValue);
  const mean = ev.reduce((a, b) => a + b, 0) / ev.length,
    mx = Math.max(...ev);
  return my - 0.6 * mean - 0.4 * mx;
}
function simWith(fn) {
  const sv = G,
    svN = window._SIM;
  window._SIM = true;
  G = JSON.parse(JSON.stringify(sv));
  try {
    return fn();
  } finally {
    G = sv;
    window._SIM = svN;
  }
}
function simPrep(pi) {
  // в копии все становятся ботами среднего уровня, приказы соперников этого раунда скрыты
  const S = G.solo || { bots: {}, style: { aggr: 1, def: 1, hold: 1 } };
  G.solo = S;
  S.bots = {};
  G.players.forEach((p, i) => {
    if (p.alive) S.bots[i] = i === pi ? 'simMe' : 'simOpp';
  });
  S.human = -1;
  S.team = S.team || null;
  G.online = false;
  G.paused = false;
  G.orders = G.orders.map(o => (o && allied(pi, o.p) && o.p !== pi ? o : null));
}
function simRound(pi, orders) {
  return simWith(() => {
    simPrep(pi);
    const r0 = G.round;
    const pl = alivePlayers();
    for (const q of pl) {
      if (q === pi) {
        orders.forEach(([t, k]) => {
          G.orders[t] = { p: pi, k };
        });
        continue;
      }
      if (G.orders.some(o => o && o.p === q)) continue;
      botPlanCore(q);
    }
    G.ready = {};
    pl.forEach(q => (G.ready[q] = true));
    revealOrders();
    let n = 0;
    while (G.phase !== 'over' && G.round === r0 && n < 6000) {
      botStep();
      n++;
    }
    return relValue(pi);
  });
}
function botPlanSearch(pi) {
  const lv = botLv(pi);
  if (G.phase !== 'plan') return false;
  const t0 = performance.now(),
    budget = lv.ms || 500;
  const cands = [],
    seen = new Set();
  for (let k = 0; k < lv.K * 3 && cands.length < lv.K; k++) {
    const o = simWith(() => {
      simPrep(pi);
      G.orders = G.orders.map(x => (x && x.p === pi ? null : x));
      const nk = window._NOISEK;
      window._NOISEK = k === 0 ? 0 : 0.8 + k * 0.35;
      try {
        botPlanCore(pi);
      } finally {
        window._NOISEK = nk;
      }
      return G.orders.map((x, t) => (x && x.p === pi ? [t, x.k] : null)).filter(Boolean);
    });
    const key = JSON.stringify(o);
    if (seen.has(key)) continue;
    seen.add(key);
    cands.push({ o, sum: 0, n: 0 });
  }
  if (cands.length < 2) return false;
  // раунды оценки: каждому кандидату по одной симуляции, пока есть время
  for (let s = 0; s < lv.S; s++) {
    for (const c of cands) {
      if (s > 0 && performance.now() - t0 > budget) break;
      c.sum += simRound(pi, c.o);
      c.n++;
    }
    if (performance.now() - t0 > budget) break;
  }
  let best = null,
    bv = -1e9;
  for (const c of cands) {
    if (!c.n) continue;
    const v = c.sum / c.n + (c === cands[0] ? 0.15 : 0);
    if (v > bv) {
      bv = v;
      best = c;
    }
  }
  if (!best) return false;
  botCmd('botClearOrders', pi);
  for (const [t, k] of best.o) botCmd('setOrder', t, k, pi, true);
  return true;
}
