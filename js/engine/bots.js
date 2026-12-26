// Боты: оценки, поиск по вариантам приказов (проигрывание раунда вперёд), решения в бою и во владычестве
// ===== Бот (игра против компьютера на одном устройстве) =====
// G.solo = {human, bots:{pi:'easy'|'normal'|'hard'}, style:{aggr,def,hold}, seenB, rec}
const BOT_LV = {
  simMe: {
    name: 'sim',
    ag: 1.0,
    maxA: 3,
    maxD: 2,
    noise: 0.3,
    best: 1,
    thr: 0.3,
    ring: 1,
    sup: 0.5,
    hold: 0.4,
    learn: 0,
    opp: 0,
    v2: true,
    K: 1
  },
  simOpp: {
    name: 'sim',
    ag: 1.0,
    maxA: 2,
    maxD: 2,
    noise: 0.6,
    best: 1,
    thr: 0.3,
    ring: 1,
    sup: 0.5,
    hold: 0.4,
    learn: 0,
    opp: 0,
    v2: true,
    K: 1
  },
  easy: {
    name: 'лёгкий',
    ag: 0.9,
    maxA: 2,
    maxD: 1,
    noise: 1.0,
    best: 0.75,
    thr: 0.5,
    ring: 0.6,
    sup: 0.45,
    hold: 0.25,
    learn: 0,
    opp: 0,
    v2: true,
    K: 3,
    S: 1,
    ms: 250
  },
  normal: {
    name: 'нормальный',
    ag: 1.0,
    maxA: 3,
    maxD: 2,
    noise: 0.4,
    best: 0.95,
    thr: 0.3,
    ring: 0.95,
    sup: 0.55,
    hold: 0.4,
    learn: 0.5,
    opp: 0.25,
    v2: true,
    K: 6,
    S: 2,
    ms: 450
  },
  hard: {
    name: 'сложный',
    ag: 1.1,
    maxA: 3,
    maxD: 2,
    noise: 0.2,
    best: 1,
    thr: 0.25,
    ring: 1,
    sup: 0.6,
    hold: 0.45,
    learn: 1,
    opp: 0.5,
    v2: true,
    K: 10,
    S: 3,
    ms: 650
  }
};
BOT_LV.hardOld = { ...BOT_LV.hard, v2: false, K: 1, noise: 0.2, name: 'сложный (старый)' };
BOT_LV.normalOld = {
  name: 'нормальный (старый)',
  ag: 1.0,
  maxA: 2,
  maxD: 2,
  noise: 0.5,
  best: 0.85,
  thr: 0.3,
  ring: 0.9,
  sup: 0.5,
  hold: 0.35,
  learn: 0.5,
  opp: 0.25,
  K: 1
};
const BOTMEM_KEY = 'ring_bot_mem';
function botMem() {
  try {
    return JSON.parse(localStorage.getItem(BOTMEM_KEY)) || {};
  } catch (e) {
    return {};
  }
}
function botMemSave(m) {
  try {
    localStorage.setItem(BOTMEM_KEY, JSON.stringify(m));
  } catch (e) {}
}
function isBot(pi) {
  return !!(G && pi != null && pi >= 0 && ((G.solo && G.solo.bots[pi]) || window._forceBot === pi));
}
function botLv(pi) {
  return BOT_LV[G.solo && G.solo.bots[pi]] || BOT_LV.normal;
}
function botStyle() {
  return (G.solo && G.solo.style) || { aggr: 1, def: 1, hold: 1 };
}
const rnd = () => Math.random();
function botNoise(pi) {
  return (rnd() - 0.5) * botLv(pi).noise * (window._NOISEK ?? 1);
}

// bots: {номер игрока: уровень}; human: номер человека (null — только смотрит); watch: режим наблюдателя
function botSetup(bots, human, team, watch) {
  const m = botMem();
  const st = m.style || { aggr: 1, def: 1, hold: 1 };
  const lvMax = Math.max(...Object.values(bots).map(l => BOT_LV[l].learn));
  const jit = k => (lvMax ? Math.min(1.6, Math.max(0.6, st[k] + (rnd() - 0.5) * 0.2)) : 1);
  G.solo = {
    human: watch ? null : human == null ? 0 : human,
    watch: !!watch,
    bots,
    team: team || null,
    style: { aggr: jit('aggr'), def: jit('def'), hold: jit('hold') },
    seenB: null,
    rec: false
  };
  for (const pi of Object.keys(bots)) {
    P(+pi).name = 'Бот, ' + BOT_LV[bots[pi]].name;
  }
  log(
    `Боты: ${Object.keys(bots)
      .map(pi => P(+pi).f + ' — ' + BOT_LV[bots[pi]].name)
      .join(', ')}.`
  );
  if (team) {
    const T = {};
    team.forEach((t, i) => {
      if (t) (T[t] = T[t] || []).push(P(i).f);
    });
    for (const t of Object.keys(T)) log(`${teamName(+t)}: ${T[t].join(', ')}.`);
  }
}

// кто сейчас должен принять решение
function decider() {
  if (!G || G.phase === 'over') return null;
  const b = G.battle;
  if (G.phase === 'event' && !b) return G.evq && G.evq.length ? G.evq[0].pi : null;
  if (b) {
    if (b.stage === 'support') {
      if (b.supOffer) return bp(b.supOffer.side);
      return b.supQ.length ? G.orders[b.supQ[0]].p : null;
    }
    if (b.stage === 'cardA') return b.att;
    if (b.stage === 'cardD') return b.def;
    if (b.stage === 'repick') return bp(b.repickSide);
    if (b.stage === 'choice') return b.ask.kind === 'consent' ? b.ask.who : bp(b.ask.side);
    if (b.stage === 'kill' || b.stage === 'retreat' || b.stage === 'post') return bp(b.ask.side);
    if (b.stage === 'reveal') return b.att;
    return null;
  }
  return G.cur;
}
function botBusy() {
  if (!G || !G.solo || G.phase === 'over') return false;
  const d = decider();
  if (!isBot(d)) return false;
  const b = G.battle;
  if (b && b.stage === 'reveal' && NET.on) return isBot(b.att);
  if (b && b.stage === 'reveal' && (!isBot(b.att) || !isBot(b.def) || !skipBotBattles())) return false; // бой досматривает человек и сам жмёт кнопку
  return true;
}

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
// ---------- замыслы ----------
function botPlan(pi) {
  if (!window._SIM && botLv(pi).K > 1) {
    try {
      if (botPlanSearch(pi)) return planDone(pi);
    } catch (e) {
      console.error('bot search', e);
    }
  }
  botPlanCore(pi);
  planDone(pi);
}
function botPlanCore(pi) {
  const lv = botLv(pi),
    st = botStyle(),
    ag = aggrEff(pi),
    dm = distMap(pi),
    foc = teamFocus(pi),
    relax = Math.min(0.6, stall() * 0.15);
  const mine = [];
  for (let t = 0; t < N; t++) if (G.owner[t] === pi && (G.units[t].length || hasBuildings(t))) mine.push(t);
  const cands = [];
  for (const t of mine) {
    if (!G.units[t].length) continue;
    const leave =
      t === P(pi).home || CASTLE.has(t) ? threat(t, pi) * tValue(t, pi) * 0.5 : threat(t, pi) * 0.6;
    for (const n of ADJ[t]) {
      const o = G.owner[n];
      if (o >= 0 && o !== pi && allied(pi, o)) continue;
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
  picks.forEach((c, i) => setOrder(c.t, aKeys[i], pi, true));
  // защита
  const rest = mine.filter(t => !used.has(t));
  const thr = rest
    .map(t => ({ t, v: threat(t, pi) * tValue(t, pi) + botNoise(pi) * 0.5 }))
    .sort((a, b) => b.v - a.v);
  const dK = ['D2', 'D1'];
  let di = 0;
  const dset = new Set();
  for (const x of thr) {
    if (di >= lv.maxD) break;
    if (x.v < 0.4) break;
    setOrder(x.t, dK[di++], pi, true);
    dset.add(x.t);
  }
  // поддержка: соседи наших целей и наших угрожаемых земель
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
  sups.slice(0, 2).forEach((x, i) => setOrder(x.t, sK[i], pi, true));
  // оставшиеся защиты — на самые ценные земли
  for (const x of thr) {
    if (di >= lv.maxD) break;
    if (G.orders[x.t]) continue;
    setOrder(x.t, dK[di++], pi, true);
  }
}
function botPalantir(pi) {
  const lv = botLv(pi);
  if (lv.learn) {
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
      if (best != null) setOrder(best, freeD, pi, true);
    }
  }
  palantirDone();
}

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
  G.orders = G.orders.map(x => (x && x.p === pi ? null : x));
  for (const [t, k] of best.o) setOrder(t, k, pi, true);
  return true;
}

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
    afterAttackStep();
    return;
  }
  const from = srcs[0];
  attackPickFrom(from);
  const mv = chooseMove(pi, from);
  if (!mv) {
    attackCancelOrder();
    return;
  }
  if (mv.p != null) {
    const S = G.solo;
    if (!S.bc || S.bc.r !== G.round) S.bc = { r: G.round };
    S.bc[pi] = (S.bc[pi] || 0) + 1;
  }
  attackPickTo(mv.n);
  const set = new Set(mv.take);
  G.sel.take = G.units[from].map((_, i) => set.has(i));
  const err = attackGo();
  if (err) {
    G.sel = { stage: 'to', from, k: G.orders[from] ? G.orders[from].k : 'A0', take: [] };
    if (G.orders[from]) attackCancelOrder();
    else afterAttackStep();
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

// ---------- бой: решения по свойствам ----------
function curMargin(side) {
  const r = calcCore(),
    b = G.battle;
  const W = battleWinner(r, b.card.a, b.card.d);
  return { win: W === side, d: r[side].total - r[OTH(side)].total, r };
}
function botAnswer(pi) {
  const b = G.battle,
    a = b.ask,
    s = a.side,
    o = OTH(s),
    me = bp(s),
    p = P(me),
    f = p.f;
  const oc = b.card[o];
  if (a.kind === 'consent') return answer(allied(a.who, bp(a.side)));
  if (a.kind === 'erestor') {
    const opp = oc ? [{ j: oc.i, w: 1 }] : oppWeights(s, pi);
    const curU = pairU(s, b.card[s], oc, pi);
    let best = null,
      bu = curU + 0.2;
    for (const k of p.hand) {
      const u = pairU(s, { f, i: k, own: me }, oc, pi) - spendCost(pi, f, k);
      if (u > bu) {
        bu = u;
        best = k;
      }
    }
    return answer(best);
  }
  if (a.kind === 'undulus') {
    let best = null,
      bu = pairU(s, b.card[s], oc, pi) + 0.1;
    for (const k of p.discard) {
      const u = pairU(s, { f, i: k, own: me }, oc, pi);
      if (u > bu) {
        bu = u;
        best = k;
      }
    }
    return answer(best);
  }
  if (a.kind === 'defuse') return answer(true);
  if (a.kind === 't3') {
    let best = null,
      bd = -1e9;
    b.t3 = b.t3 || {};
    b.t3i = b.t3i || {};
    for (const k of a.opts) {
      b.t3[s] = HEROES[f][k][0];
      b.t3i[s] = k;
      const [my, op] = preAdj(s, b.t3[s], o, oc, me);
      const m = curMargin(s).d + my - op;
      if (m > bd) {
        bd = m;
        best = k;
      }
    }
    delete b.t3[s];
    delete b.t3i[s];
    return answer(best);
  }
  if (a.kind === 'celeb') {
    let best = 0,
      bv = -99;
    a.opts.forEach((o, i) => {
      const g = UNIT[o[1]].str - UNIT[o[0]].str + (o[1] === 'о' ? 0.5 : 0);
      if (g > bv) {
        bv = g;
        best = i;
      }
    });
    return answer(best);
  }
  if (a.kind === 'ori') {
    let best = null,
      bv = -1;
    for (const k of p.discard) {
      const v = HEROES[f][k][1] + (HEROES[f][k][4] ? 1 : 0);
      if (v > bv) {
        bv = v;
        best = k;
      }
    }
    return answer(best);
  }
  if (a.kind === 'thranduil') {
    const used = usedOrders(me);
    const cur = G.orders[b.to];
    const cb = cur && cur.p === me && ORD[cur.k].t === 'D' ? ORD[cur.k].b : -1;
    const k = ['D2', 'D1'].find(x => !used.has(x) && ORD[x].b > cb);
    return answer(k || null);
  }
  if (a.kind === 'malbeth') {
    let best = null,
      bd = -1e9;
    for (const t of a.opts) {
      const sv = G.orders[t],
        ss = b.sup[t];
      G.orders[t] = null;
      delete b.sup[t];
      const m = curMargin(s).d;
      G.orders[t] = sv;
      if (ss) b.sup[t] = ss;
      if (m > bd) {
        bd = m;
        best = t;
      }
    }
    return answer(best);
  }
  if (a.kind === 'grobok') {
    const base0 = curMargin(s).d;
    let best = null,
      bd = base0 + 1;
    const sto = b.to,
      ssup = { ...b.sup };
    for (const v of a.opts) {
      b.to = v;
      for (const n of Object.keys(b.sup)) if (!ADJ[v].has(+n)) delete b.sup[n];
      const m = curMargin(s).d + tValue(v, me) * 0.15;
      b.to = sto;
      b.sup = { ...ssup };
      if (m > bd) {
        bd = m;
        best = v;
      }
    }
    return answer(best);
  }
  if (a.kind === 'coins') {
    const nm = cname(s);
    const sv = b.coinsUsed[s];
    let pick = 0;
    for (let n = 0; n <= p.coins; n++) {
      b.coinsUsed[s] = n;
      const m = curMargin(s);
      if (m.win) {
        pick = n;
        if (n < Math.min(p.coins, fxOf(nm).botCoinsMin || 0)) continue;
        break;
      }
    }
    delete b.coinsUsed[s];
    return answer(pick);
  }
  if (a.kind === 'golf') {
    const L = sideUnits(s);
    const i = L.indexOf('п') >= 0 ? L.indexOf('п') : L.indexOf('о') >= 0 ? L.indexOf('о') : -1;
    if (i < 0) return answer(null);
    const m0 = curMargin(s);
    const sv = [...L];
    const L2 = [...L];
    L2.splice(i, 1);
    setSideUnits(s, L2);
    b.golf[s] = true;
    const m1 = curMargin(s);
    setSideUnits(s, sv);
    delete b.golf[s];
    return answer((m1.win && !m0.win) || (m1.win === m0.win && m1.d > m0.d + 0.5) ? i : null);
  }
  if (a.kind === 'supreq') {
    let best = null,
      bv = 0;
    for (const t of a.opts) {
      if (G.owner[t] !== me) continue;
      const v = strength(G.units[t], false);
      if (v > bv) {
        bv = v;
        best = t;
      }
    }
    return answer(best);
  }
  if (a.kind === 'saleme') {
    const m0 = curMargin(s);
    let best = null,
      bv = -1e9;
    for (const [u, i] of a.opts) {
      b.salemeUnit = { side: s, idx: i, str: UNIT[u].str };
      const m = curMargin(s);
      b.salemeUnit = null;
      const v = (m.win && !m0.win ? 10 : 0) + m.d - UNIT[u].str * 0.3;
      if (v > bv) {
        bv = v;
        best = i;
      }
    }
    return answer(m0.win && bv < 10 ? null : best);
  }
  if (a.kind === 'gulmatar') {
    const A = [...sideUnits(s)],
      Bv = [...sideUnits(o)];
    let pick = 0,
      bv = -1e9;
    const mx = Math.min(3, A.length, Bv.length);
    for (let n = 0; n <= mx; n++) {
      setSideUnits(s, killN(A, n));
      setSideUnits(o, killN(Bv, n));
      const m = curMargin(s);
      const v = (m.win ? 10 : 0) + m.d * 0.3 - n * 0.4;
      if (v > bv) {
        bv = v;
        pick = n;
      }
    }
    setSideUnits(s, A);
    setSideUnits(o, Bv);
    return answer(pick);
  }
  if (a.kind === 'alatar') {
    const m = curMargin(s);
    if (!m.win && m.d < -4 && s === 'd') return answer(sideUnits(s).map((_, i) => i));
    return answer([]);
  }
  if (a.kind === 'saruman') {
    const L = sideUnits(o);
    let bi = -1;
    L.forEach((u, i) => {
      if (u !== 'о' && (bi < 0 || UNIT[u].str > UNIT[L[bi]].str)) bi = i;
    });
    return answer(bi < 0 ? null : bi);
  }
  if (a.kind === 'karsh') {
    const L = sideUnits(o);
    let bi = -1;
    L.forEach((u, i) => {
      if (u !== 'о' && (bi < 0 || UNIT[u].str > UNIT[L[bi]].str)) bi = i;
    });
    return answer(bi < 0 ? null : bi);
  }
  if (a.kind === 'bilbo') return answer(bilboPick(me));
  if (a.kind === 'balin') return answer(null);
  return answer(null);
}
function bilboPick(pi) {
  if (G.arken.find(i => P(i).alive) !== pi) return 'arken';
  if (G.ring.find(i => P(i).alive) !== pi) return 'ring';
  return 'palantir';
}
function botKill(pi) {
  const b = G.battle,
    L = b.res.L,
    list = sideUnits(L),
    n = b.ask.n;
  const rank = { о: hasWalls(b.to) && L === 'a' ? 3.5 : 0.5, п: 1, к: 2, э: 3 };
  const idx = list
    .map((u, i) => ({ i, v: rank[u] }))
    .sort((x, y) => x.v - y.v)
    .slice(0, n)
    .map(x => x.i);
  killAnswer(idx);
}
function botRetreat(pi) {
  const b = G.battle,
    a = b.ask,
    n = b.surv.length;
  const score = t =>
    (G.owner[t] === pi ? 2 : 0) +
    (hasWalls(t) ? 2 : 0) +
    (t === P(pi).home ? 2 : 0) -
    threat(t, pi) * 2 +
    (G.units[t].length + n <= CAP ? 1.5 : -2) +
    rnd() * 0.1;
  const opts = [...a.opts].sort((x, y) => score(y) - score(x));
  if (a.scatter) {
    const cap = {};
    const per = b.surv.map(() => {
      for (const t of opts) {
        const c = cap[t] ?? CAP - G.units[t].length;
        if (c > 0) {
          cap[t] = c - 1;
          return t;
        }
      }
      return opts[0];
    });
    return retreatAnswer(null, per);
  }
  retreatAnswer(opts[0]);
}
function botPost(pi) {
  const q = G.battle.ask;
  if (q.kind === 'elrond') {
    const nx = elrondPeek();
    return postAnswer(/^[DFHJL]/.test(nx) || !!(EVMAP[nx].fac && !EVMAP[nx].fac.includes(P(pi).f)));
  }
  if (q.kind === 'bilbo') return postAnswer(bilboPick(pi));
  if (q.kind === 'pengolod') {
    const en = bp(OTH(q.side));
    const k = ['ring', 'arken', 'palantir'].sort((x, y) => G[x].indexOf(en) - G[y].indexOf(en))[0];
    return postAnswer(k);
  }
  postAnswer(null);
}
function botRing() {
  // решение о Кольце, если оно у бота
  const b = G.battle;
  if (!b || b.stage !== 'reveal' || b.ring || G.ringUsed || b.botRing) return;
  const rt = G.ring.find(i => P(i).alive);
  if (!isBot(rt) || (rt !== b.att && rt !== b.def)) return;
  b.botRing = true;
  const side = rt === b.att ? 'a' : 'd';
  const r0 = battleCalc();
  if (battleWinner(r0, b.card.a, b.card.d) === side) return;
  b.ring = side;
  const r1 = battleCalc();
  if (battleWinner(r1, b.card.a, b.card.d) !== side || rnd() > botLv(rt).ring) b.ring = null;
  else b.notes.push(`${P(rt).f} использует Кольцо.`);
}

// ---------- владычество ----------
function botBuild(pi) {
  const lv = botLv(pi),
    st = botStyle(),
    p = P(pi);
  let guard = 0;
  while (decUsed(pi) < decreeLimit(pi) && p.coins > 0 && guard++ < 20) {
    const c = [];
    const own = [];
    for (let t = 0; t < N; t++) if (G.owner[t] === pi) own.push(t);
    const foc = teamFocus(pi),
      fk = foc == null ? 0 : Math.min(2.5, 0.8 + stall() * 0.35 + (enemiesOf(pi).length <= 1 ? 0.6 : 0));
    for (const t of own) {
      const u = G.units[t],
        th0 = threat(t, pi),
        w = hasWalls(t),
        front = [...ADJ[t]].some(n => G.owner[n] >= 0 && !allied(pi, G.owner[n]));
      const nf = foc != null && (t === foc || [...ADJ[t]].includes(foc)),
        th = th0 + (nf ? fk * 0.6 : 0);
      if (nf && !canRecruitAt(t) && !G.bld[t].barracks && bldCount(pi, 'barracks') < BLD_LIM.barracks)
        c.push([t, 'barracks', 1.2 + fk]);
      if (
        nf &&
        hasWalls(foc) &&
        u.length < CAP &&
        canRecruitAt(t) &&
        count(pi, 'о') < UNIT['о'].lim &&
        !u.includes('о')
      )
        c.push([t, 'о', 1.0 + fk]);
      if (canRecruitAt(t)) {
        if (u.length < CAP)
          c.push([
            t,
            'п',
            1.1 + th * 1.5 + (front ? 0.4 : 0) - (lv.v2 && count(pi, 'п') >= UNIT['п'].lim - 2 ? 0.6 : 0)
          ]);
        const eW = [...ADJ[t]].some(n => G.owner[n] >= 0 && G.owner[n] !== pi && hasWalls(n));
        if (u.length < CAP && eW && (lv.learn || stall() > 1) && count(pi, 'о') < (stall() > 1 ? 3 : 2))
          c.push([t, 'о', 1.3 * st.aggr + Math.min(1, stall() * 0.2)]);
        if (u.includes('п'))
          c.push([t, 'up_к', 1.2 + th + (front ? 0.3 : 0) + (lv.v2 && p.coins >= 4 ? 0.4 : 0)]);
        if (u.includes('к') && count(pi, 'э') < 1) c.push([t, 'up_э', 1.25 + th]);
      }
      if (!w && !G.bld[t].mine && bldCount(pi, 'mine') < BLD_LIM.mine)
        c.push([t, 'mine', (G.round <= 8 ? 1.6 : 0.9) - th * 0.8]);
      if (
        !w &&
        !G.bld[t].barracks &&
        bldCount(pi, 'barracks') < BLD_LIM.barracks &&
        u.length &&
        (front || lv.learn === 0)
      )
        c.push([t, 'barracks', 0.8 + (front ? 0.3 : 0)]);
      if (!CASTLE.has(t) && !hasFort(pi) && p.coins >= 3 && u.length && (front || th > 0.3))
        c.push([t, 'fort', 1.5 + th]);
    }
    const sc = c.map(([t, w, v]) => ({ t, w, v: v + botNoise(pi) * 0.6 })).sort((a, b) => b.v - a.v);
    let done = false;
    for (const x of sc) {
      if (x.v < 0.4) break;
      if (COST[x.w === 'up_к' || x.w === 'up_э' ? 'up' : x.w] > p.coins) continue;
      if (!buyAt(x.t, x.w, pi)) {
        done = true;
        break;
      }
    }
    if (!done) break;
  }
  buildDone(pi);
}

// ---------- один шаг бота ----------
function botAct() {
  const pi = decider();
  if (!isBot(pi)) return false;
  const b = G.battle;
  if (G.phase === 'event' && !b) {
    evAuto(true);
    return;
  }
  if (b) {
    if (b.stage === 'support') {
      const A = allied(pi, b.att),
        Dd = allied(pi, b.def);
      let side = A && !Dd ? 'a' : Dd && !A ? 'd' : null;
      if (!side && !A && !Dd && botLv(pi).v2) side = botNeutralSide(pi);
      if (side && bp(side) !== pi && !isBot(bp(side))) {
        b.supOffer = { t: b.supQ[0], side, from: pi };
        return;
      } // бот сам предлагает помощь, человек решает, принять ли
      return supportChoose(side);
    }
    if (b.stage === 'cardA') return pickCard(botPickCard('a', pi));
    if (b.stage === 'cardD') return pickCard(botPickCard('d', pi));
    if (b.stage === 'repick') return pickCard(botPickCard(b.repickSide, pi));
    if (b.stage === 'choice') return botAnswer(pi);
    if (b.stage === 'kill') return botKill(pi);
    if (b.stage === 'retreat') return botRetreat(pi);
    if (b.stage === 'post') return botPost(pi);
    if (b.stage === 'reveal') {
      botRing();
      return battleResolve();
    }
    return;
  }
  if (G.phase === 'plan') return botPlan(pi);
  if (G.phase === 'palantir') return botPalantir(pi);
  if (G.phase === 'attack') return botAttack(pi);
  if (G.phase === 'build') return botBuild(pi);
}
// запасной ход, если решение не сдвинуло игру (чтобы бот никогда не зависал)
function botFallback() {
  const pi = decider(),
    b = G.battle;
  if (!isBot(pi)) return;
  if (b) {
    const p = P(pi);
    if (b.stage === 'support') return supportChoose(null);
    if (b.stage === 'cardA' || b.stage === 'cardD' || b.stage === 'repick') return pickCard(p.hand[0]);
    if (b.stage === 'choice')
      return answer(
        b.ask.kind === 'alatar' ? [] : b.ask.kind === 'coins' || b.ask.kind === 'gulmatar' ? 0 : null
      );
    if (b.stage === 'kill') return killAnswer([...Array(b.ask.n).keys()]);
    if (b.stage === 'retreat') return retreatAnswer(b.ask.opts[0]);
    if (b.stage === 'post') return postAnswer(null);
    if (b.stage === 'reveal') return battleResolve();
    return;
  }
  if (G.phase === 'plan') return planDone(pi);
  if (G.phase === 'palantir') return palantirDone();
  if (G.phase === 'attack') {
    const t = G.orders.findIndex(o => o && o.p === pi && ORD[o.k].t === 'A');
    if (t >= 0) {
      G.orders[t] = null;
    } else {
      G.orders.forEach((o, x) => {
        if (o && o.p === pi && ORD[o.k].t === 'D') {
          G.thrKeep = G.thrKeep || {};
          G.thrKeep[x] = true;
        }
      });
    }
    return afterAttackStep();
  }
  if (G.phase === 'build') return buildDone(pi);
}
function botStep() {
  const before = JSON.stringify([
    G.battle && G.battle.supOffer,
    G.phase,
    G.cur,
    G.battle && G.battle.stage,
    G.battle && G.battle.ask,
    G.orders,
    G.units,
    G.sel,
    G.idx
  ]);
  try {
    botAct();
  } catch (e) {
    console.error('bot', e);
  }
  if (G.gate && G.solo) G.gate = null;
  const after = JSON.stringify([
    G.battle && G.battle.supOffer,
    G.phase,
    G.cur,
    G.battle && G.battle.stage,
    G.battle && G.battle.ask,
    G.orders,
    G.units,
    G.sel,
    G.idx
  ]);
  if (before === after) {
    try {
      botFallback();
    } catch (e) {
      console.error('bot fallback', e);
    }
    if (G.gate && G.solo) G.gate = null;
  }
}

// ---------- обучение ----------
function botLearn() {
  if (!G || !G.solo) return;
  const S = G.solo,
    h = S.human;
  if (h == null || isBot(h)) return;
  const lb = G.lastBattle;
  if (lb && lb.id !== S.seenB) {
    S.seenB = lb.id;
    const m = botMem();
    if (lb.att === h) {
      m.atk = m.atk || {};
      const k = D.names[lb.to];
      m.atk[k] = (m.atk[k] || 0) + 1;
      if (lb.cardA) {
        m.cardsA = m.cardsA || {};
        const c = P(h).f + '|' + lb.cardA;
        m.cardsA[c] = (m.cardsA[c] || 0) + 1;
      }
    }
    if (lb.def === h && lb.cardD) {
      m.cardsD = m.cardsD || {};
      const c = P(h).f + '|' + lb.cardD;
      m.cardsD[c] = (m.cardsD[c] || 0) + 1;
    }
    botMemSave(m);
  }
  if (G.phase === 'over' && !S.rec) {
    S.rec = true;
    const m = botMem();
    const botWon = !allied(G.winner, h);
    const lvMax = Math.max(...Object.values(S.bots).map(l => BOT_LV[l].learn));
    m.games = (m.games || 0) + 1;
    if (botWon) m.botWins = (m.botWins || 0) + 1;
    if (lvMax) {
      const cur = m.style || { aggr: 1, def: 1, hold: 1 },
        used = S.style,
        k = botWon ? 0.5 : -0.25,
        ns = {};
      for (const x of ['aggr', 'def', 'hold'])
        ns[x] = Math.min(1.6, Math.max(0.6, cur[x] + (used[x] - cur[x]) * k));
      if (!botWon) ns.def = Math.min(1.6, ns.def + 0.04);
      m.style = ns;
    }
    (m.hist = m.hist || []).push({ w: botWon ? 1 : 0, r: G.round, lv: Object.values(S.bots)[0] });
    if (m.hist.length > 30) m.hist.shift();
    botMemSave(m);
  }
}

// ---------- связь с интерфейсом ----------
function skipBotBattles() {
  try {
    return localStorage.getItem('ring_skipbb') === '1';
  } catch (e) {
    return false;
  }
}
function resultOpen() {
  return false;
  const lb = G && G.lastBattle;
  if (!lb || G.battle) return false;
  if (window._skipB && lb.id !== window._skipFrom) {
    window._seenb = lb.id;
    window._skipB = false;
    return false;
  }
  return window._seenb !== lb.id && !(typeof seenB === 'function' && seenB(lb.id));
}
let botT = null;
function botHook() {
  if (!G || !G.solo || G.paused) return;
  if (NET.on && !NET.host) return; // в сетевой игре ботами управляет хост
  if (NET.on && G.phase === 'plan' && G.online && !G.battle) {
    for (const k of Object.keys(G.solo.bots)) {
      const pi = +k;
      if (!P(pi).alive || (G.ready && G.ready[pi]) || G.phase !== 'plan') continue;
      try {
        botPlan(pi);
      } catch (e) {
        console.error('bot plan', e);
      }
      if (G.phase === 'plan' && !(G.ready && G.ready[pi]))
        try {
          planDone(pi);
        } catch (e) {}
    }
    if (G.phase === 'plan') return;
  }
  try {
    botLearn();
  } catch (e) {}
  try {
    botRing();
  } catch (e) {}
  if (!NET.on && resultOpen() && !skipBotBattles()) return; // ждём, пока человек закроет итог боя
  if (botBusy() && !botT) {
    const b = G.battle;
    const nb = Object.keys(G.solo.bots).length;
    const d =
      (nb > 3 ? 0.5 : 1) *
      (b ? (b.stage === 'cardA' || b.stage === 'cardD' ? 900 : 650) : G.phase === 'build' ? 800 : 600);
    botT = setTimeout(
      () => {
        botT = null;
        if (!G || !G.solo) return;
        botStep();
        render();
      },
      d * (window.BOT_SPEED || 1)
    );
  }
}
