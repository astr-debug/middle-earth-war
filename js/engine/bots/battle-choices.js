// Боты: решения по свойствам героев, потери, отступление, Кольцо
// ---------- бой: решения по свойствам ----------
function curMargin(side) {
  const r = calcCore(),
    b = G.battle;
  const W = battleWinner(r, b.card.a, b.card.d);
  return { win: W === side, d: r[side].total - r[OTH(side)].total, r };
}
// Решения бота на вопросы свойств героев: по одному обработчику на вид вопроса.
// c — что известно о вопросе: b (бой), a (вопрос), s/o (стороны), me, p, f (бот и его фракция), oc (карта соперника), pi
const BOT_ANSWERS = {
  consent: ({ b, a, s, o, me, p, f, oc, pi }) => {
    return botCmd('answer', allied(a.who, bp(a.side)));
  },
  erestor: ({ b, a, s, o, me, p, f, oc, pi }) => {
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
    return botCmd('answer', best);
  },
  undulus: ({ b, a, s, o, me, p, f, oc, pi }) => {
    let best = null,
      bu = pairU(s, b.card[s], oc, pi) + 0.1;
    for (const k of p.discard) {
      const u = pairU(s, { f, i: k, own: me }, oc, pi);
      if (u > bu) {
        bu = u;
        best = k;
      }
    }
    return botCmd('answer', best);
  },
  defuse: ({ b, a, s, o, me, p, f, oc, pi }) => {
    return botCmd('answer', true);
  },
  t3: ({ b, a, s, o, me, p, f, oc, pi }) => {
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
    return botCmd('answer', best);
  },
  celeb: ({ b, a, s, o, me, p, f, oc, pi }) => {
    let best = 0,
      bv = -99;
    a.opts.forEach((o, i) => {
      const g = UNIT[o[1]].str - UNIT[o[0]].str + (o[1] === 'о' ? 0.5 : 0);
      if (g > bv) {
        bv = g;
        best = i;
      }
    });
    return botCmd('answer', best);
  },
  ori: ({ b, a, s, o, me, p, f, oc, pi }) => {
    let best = null,
      bv = -1;
    for (const k of p.discard) {
      const v = HEROES[f][k][1] + (HEROES[f][k][4] ? 1 : 0);
      if (v > bv) {
        bv = v;
        best = k;
      }
    }
    return botCmd('answer', best);
  },
  thranduil: ({ b, a, s, o, me, p, f, oc, pi }) => {
    const used = usedOrders(me);
    const cur = G.orders[b.to];
    const cb = cur && cur.p === me && ORD[cur.k].t === 'D' ? ORD[cur.k].b : -1;
    const k = ['D2', 'D1'].find(x => !used.has(x) && ORD[x].b > cb);
    return botCmd('answer', k || null);
  },
  malbeth: ({ b, a, s, o, me, p, f, oc, pi }) => {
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
    return botCmd('answer', best);
  },
  grobok: ({ b, a, s, o, me, p, f, oc, pi }) => {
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
    return botCmd('answer', best);
  },
  coins: ({ b, a, s, o, me, p, f, oc, pi }) => {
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
    return botCmd('answer', pick);
  },
  golf: ({ b, a, s, o, me, p, f, oc, pi }) => {
    const L = sideUnits(s);
    const i = L.indexOf('п') >= 0 ? L.indexOf('п') : L.indexOf('о') >= 0 ? L.indexOf('о') : -1;
    if (i < 0) return botCmd('answer', null);
    const m0 = curMargin(s);
    const sv = [...L];
    const L2 = [...L];
    L2.splice(i, 1);
    setSideUnits(s, L2);
    b.golf[s] = true;
    const m1 = curMargin(s);
    setSideUnits(s, sv);
    delete b.golf[s];
    return botCmd('answer', (m1.win && !m0.win) || (m1.win === m0.win && m1.d > m0.d + 0.5) ? i : null);
  },
  supreq: ({ b, a, s, o, me, p, f, oc, pi }) => {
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
    return botCmd('answer', best);
  },
  saleme: ({ b, a, s, o, me, p, f, oc, pi }) => {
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
    return botCmd('answer', m0.win && bv < 10 ? null : best);
  },
  gulmatar: ({ b, a, s, o, me, p, f, oc, pi }) => {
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
    return botCmd('answer', pick);
  },
  alatar: ({ b, a, s, o, me, p, f, oc, pi }) => {
    const m = curMargin(s);
    if (!m.win && m.d < -4 && s === 'd')
      return botCmd(
        'answer',
        sideUnits(s).map((_, i) => i)
      );
    return botCmd('answer', []);
  },
  saruman: ({ b, a, s, o, me, p, f, oc, pi }) => botCmd('answer', botStrongestFoe(o)),
  siren: ({ b, a, s, o, me, p, f, oc, pi }) => botCmd('answer', botStrongestFoe(o)),
  karsh: ({ b, a, s, o, me, p, f, oc, pi }) => {
    const L = sideUnits(o);
    let bi = -1;
    L.forEach((u, i) => {
      if (u !== 'о' && (bi < 0 || UNIT[u].str > UNIT[L[bi]].str)) bi = i;
    });
    return botCmd('answer', bi < 0 ? null : bi);
  },
  bilbo: ({ b, a, s, o, me, p, f, oc, pi }) => {
    return botCmd('answer', bilboPick(me));
  },
  balin: ({ b, a, s, o, me, p, f, oc, pi }) => {
    return botCmd('answer', null);
  }
};
// Самый сильный отряд противника (номер в его списке) — для Сирена и Сарумана
function botStrongestFoe(o) {
  const L = sideUnits(o);
  let bi = -1;
  L.forEach((u, i) => {
    if (bi < 0 || UNIT[u].str > UNIT[L[bi]].str) bi = i;
  });
  return bi < 0 ? null : bi;
}
// Тауриэль: восстановить самый сильный из погибших
function botRestorePick(opts) {
  return [...opts].sort((x, y) => UNIT[y].str - UNIT[x].str)[0];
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
  const handler = BOT_ANSWERS[a.kind];
  if (handler) return handler({ b, a, s, o, me, p, f, oc, pi });
  return botCmd('answer', null);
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
  botCmd('killAnswer', idx);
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
    return botCmd('retreatAnswer', null, per);
  }
  botCmd('retreatAnswer', opts[0]);
}
function botPost(pi) {
  const q = G.battle.ask;
  if (q.kind === 'elrond') {
    const nx = elrondPeek();
    return botCmd('postAnswer', /^[DFHJL]/.test(nx) || !!(EVMAP[nx].fac && !EVMAP[nx].fac.includes(P(pi).f)));
  }
  if (q.kind === 'bilbo') return botCmd('postAnswer', bilboPick(pi));
  if (q.kind === 'pengolod') {
    const en = bp(OTH(q.side));
    const k = ['ring', 'arken', 'palantir'].sort((x, y) => G[x].indexOf(en) - G[y].indexOf(en))[0];
    return botCmd('postAnswer', k);
  }
  botCmd('postAnswer', null);
}
function botRing() {
  const b = G.battle;
  if (!b || b.stage !== 'reveal' || b.ring || G.ringUsed || b.botRing) return;
  botDecideFairly(
    G.ring.find(i => P(i).alive),
    botRingOnce
  );
}
function botRingOnce() {
  // решение о Кольце, если оно у бота
  const b = G.battle;
  if (!b || b.stage !== 'reveal' || b.ring || G.ringUsed || b.botRing) return;
  const rt = G.ring.find(i => P(i).alive);
  if (!isBot(rt) || (rt !== b.att && rt !== b.def)) return;
  const side = rt === b.att ? 'a' : 'd';
  const r0 = battleCalc();
  if (battleWinner(r0, b.card.a, b.card.d) === side) return botCmd('botRingDecision', null);
  // пробуем: поможет ли Кольцо выиграть (на копии, партия не меняется)
  b.ring = side;
  const r1 = battleCalc();
  b.ring = null;
  const use = battleWinner(r1, b.card.a, b.card.d) === side && rnd() <= botLv(rt).ring;
  botCmd('botRingDecision', use ? side : null);
}

// ---------- владычество ----------
