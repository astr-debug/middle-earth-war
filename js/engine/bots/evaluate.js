// Боты: оценки территорий, угроз и сил
// ---------- оценки ----------
function base(f, i) {
  const c = HEROES[f][i];
  return c ? c[1] : 0;
}
function cardExp(pi) {
  const p = P(pi);
  const L = p.hand.length ? p.hand : p.discard;
  if (!L.length) return 1;
  return L.reduce((s, i) => s + base(p.f, i), 0) / L.length;
}
function tValue(t, pi) {
  let v = 1;
  if (CASTLE.has(t)) v += 3;
  const b = G.bld[t];
  if (b.fort) v += 2;
  if (b.mine) v += 1;
  if (b.barracks) v += 0.5;
  const h = homeOwner(t);
  if (h >= 0 && h !== pi) v += 3;
  if (h === pi) v += 5;
  return v;
}
function defWalls(t) {
  const u = G.units[t];
  return u.length ? (hasWalls(t) ? 3 : 0) : hasWalls(t) ? 3 : homeOwner(t) >= 0 ? 1 : 0;
}
function supEst(q, to, excl, vsW, known, pi) {
  let s = 0;
  for (const n of ADJ[to]) {
    const ow = G.owner[n];
    if (n === excl || ow < 0 || !allied(ow, q) || !G.units[n].length) continue;
    const v = strength(G.units[n], vsW);
    if (known) {
      const o = G.orders[n];
      if (o && o.p === ow && ORD[o.k].t === 'S') s += v + ORD[o.k].b;
    } else s += v * (ow === pi ? 0.6 : botLv(pi).sup * (ow === q ? 1 : 0.8));
  }
  return s;
}
const sig = x => 1 / (1 + Math.exp(-x));
// вероятность выиграть бой (без знания карт)
function estAttack(pi, from, to, units, known, ordB) {
  const def = G.owner[to],
    walls = hasWalls(to);
  let att = strength(units, walls) + (ordB || 0) + supEst(pi, to, from, walls, known, pi) + cardExp(pi);
  let dp = strength(G.units[to], false) + defWalls(to) + cardExp(def);
  if (known) {
    const o = G.orders[to];
    if (o && o.p === def && ORD[o.k].t === 'D') dp += ORD[o.k].b;
  } else if (G.units[to].length) dp += 0.8;
  dp += supEst(def, to, -1, false, known, pi);
  return sig((att - dp) / 1.6);
}
function learnedAtk(pi, t) {
  const lv = botLv(pi);
  if (!lv.learn) return 0;
  const m = botMem();
  return Math.min(2, ((m.atk || {})[D.names[t]] || 0) * 0.25 * lv.learn);
}
// насколько опасно для территории t
function threat(t, pi) {
  let worst = 0;
  const mine = strength(G.units[t], false) + defWalls(t) + cardExp(pi) * 0.8;
  for (const n of ADJ[t]) {
    const e = G.owner[n];
    if (e < 0 || allied(pi, e) || !G.units[n].length) continue;
    const a =
      strength(G.units[n], hasWalls(t)) + 1 + cardExp(e) + supEst(e, t, n, hasWalls(t), false, pi) * 0.6;
    worst = Math.max(worst, sig((a - mine) / 1.6));
  }
  if (worst > 0) worst = Math.min(1, worst + learnedAtk(pi, t) * 0.1);
  return worst * botStyle().def;
}

// сколько раундов подряд не было ни одного боя
function stall() {
  return Math.max(0, G.round - (G.lastFight == null ? G.round : G.lastFight) - 1);
}
function teamArmy(pi) {
  let v = 0;
  G.players.forEach((p, i) => {
    if (p.alive && allied(pi, i)) v += army(i);
  });
  return v;
}
// общая цель союза: самая уязвимая вражеская земля рядом с нашими войсками
function teamFocus(pi) {
  const S = G.solo;
  if (!S) return null;
  S.focus = S.focus || {};
  const key = (teamOf(pi) || 'p' + pi) + '|' + G.round;
  if (key in S.focus) return S.focus[key];
  let best = null,
    bv = -1e9;
  for (let t = 0; t < N; t++) {
    const o = G.owner[t];
    if (o < 0 || allied(pi, o) || !P(o).alive) continue;
    let near = 0;
    for (const n of ADJ[t]) {
      const ow = G.owner[n];
      if (ow >= 0 && allied(pi, ow)) near += strength(G.units[n], hasWalls(t));
    }
    if (!near) continue;
    const dp = strength(G.units[t], false) + defWalls(t) + supEst(o, t, -1, false, false, pi) + 2;
    const v = near - dp + (homeOwner(t) === o ? 1 : 0) + (terrCount(o) <= 3 ? 2 : 0);
    if (v > bv) {
      bv = v;
      best = t;
    }
  }
  S.focus[key] = best;
  return best;
}
function endBoost(pi) {
  const en = enemiesOf(pi);
  let k = 1 + Math.min(1.2, stall() * 0.3);
  if (en.length === 1) k *= 1.2;
  const ta = teamArmy(pi),
    ea = en.reduce((s, i) => s + army(i), 0);
  if (ea * 3 < ta) k *= 1.3;
  return k;
}
function army(pi) {
  let v = 0;
  for (let t = 0; t < N; t++) if (G.owner[t] === pi) v += strength(G.units[t], false);
  return v;
}
function enemiesOf(pi) {
  return G.players.map((_, i) => i).filter(i => !allied(pi, i) && P(i).alive);
}
function aggrEff(pi) {
  const en = enemiesOf(pi);
  const ea = Math.max(1, Math.max(0, ...en.map(army)));
  const pres = Math.min(2, Math.max(0.5, army(pi) / ea));
  return (
    botLv(pi).ag *
    (botLv(pi).v2 ? window._V2AG || 1.25 : 1) *
    botStyle().aggr *
    (0.75 + 0.35 * pres) *
    (1 + Math.min(0.6, G.round * 0.015)) *
    endBoost(pi)
  );
}
function distMap(pi) {
  const d = Array(N).fill(99),
    q = [];
  for (let t = 0; t < N; t++)
    if (G.owner[t] >= 0 && !allied(pi, G.owner[t]) && P(G.owner[t]).alive) {
      d[t] = 0;
      q.push(t);
    }
  for (let k = 0; k < q.length; k++) {
    const t = q[k];
    for (const n of ADJ[t])
      if (d[n] > d[t] + 1) {
        d[n] = d[t] + 1;
        q.push(n);
      }
  }
  return d;
}
