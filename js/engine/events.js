// Колода событий и карты треков; фаза «Событие»
// ===== Колода реликвий (треки) и колода событий — по файлу владельца «Игра_3» =====
// Порядок раунда: Замыслы → Палантир → Приказы → Владычество → Событие (сначала реликвия, потом событие).
const TRK_NM = { ring: 'Кольца', palantir: 'Палантира', arken: 'Аркенстона' };
const RELICS = (() => {
  const L = []; // колода событий по файлу владельца «Игра_1»: 5 карт на каждый трек
  for (const k of ['arken', 'palantir', 'ring'])
    for (let a = 2; a <= 6; a++)
      L.push({
        k,
        from: a,
        to: a - 1,
        txt: `Игрок на ${a}-м месте трека ${TRK_NM[k]} перемещается на ${a - 1}-е место.`
      });
  return L;
})();
const EV_TRK_ORDER = ['palantir', 'arken', 'ring']; // события выпадают по кругу: Палантир → Аркенстон → Кольцо
const EVENTS = [
  // колода событий по файлу владельца «Игра_2», лист «КС №3» (зелёные карты); карты треков — в RELICS
  {
    id: 'X1',
    txt: 'Каждый игрок может обучить один пеший отряд на любой подконтрольной территории, даже при отсутствии казармы, замка или крепости.',
    add: ['п', 1]
  },
  {
    id: 'X2',
    txt: 'Каждый игрок может улучшить один пеший отряд до всадников на любой подконтрольной территории, даже при отсутствии казармы, замка или крепости.',
    upg: true
  },
  {
    id: 'X3',
    txt: 'Каждый игрок теряет один пеший отряд на подконтрольной территории по своему выбору.',
    rem: ['п', 1]
  },
  {
    id: 'X4',
    txt: 'Каждый игрок получает по одной дополнительной монете за каждый подконтрольный ему рудник.',
    mineNow: true
  },
  {
    id: 'X5',
    txt: 'Каждый игрок уничтожает один подконтрольный ему рудник по своему выбору.',
    bminus: 'mine'
  },
  { id: 'X6', txt: 'Каждый игрок возвращает из сброса на руку карту героя силой 3.', ret: 3 },
  {
    id: 'X7',
    txt: 'Каждый игрок возвращает из сброса на руку одну карту героя силой 0 по своему выбору, если такая карта имеется.',
    ret0: true
  },
  {
    id: 'X8',
    txt: 'В течение этой фазы все приказы атаки дают дополнительно +1 к силе войск.',
    ord: ['A', 1]
  },
  { id: 'X9', txt: 'В течение этой фазы все приказы атаки получают штраф −1 к силе войск.', ord: ['A', -1] },
  {
    id: 'X10',
    txt: 'В течение этой фазы все приказы обороны дают дополнительно +1 к силе войск.',
    ord: ['D', 1]
  },
  { id: 'X11', txt: 'В течение этой фазы запрещено отдавать приказы поддержки.', ban: 'S' },
  {
    id: 'X12',
    txt: 'В течение этой фазы все приказы поддержки дают дополнительно +1 к силе войск.',
    ord: ['S', 1]
  }
];
const EVMAP = {};
EVENTS.forEach(e => (EVMAP[e.id] = e));
function curEv() {
  return G && G.event ? EVMAP[G.event] : null;
}
function evOrdMod(t) {
  const e = curEv();
  return e && e.ord && e.ord[0] === t ? e.ord[1] : 0;
}
function evOrdBanned(k) {
  const e = curEv();
  return !!(e && e.ban && ORD[k] && ORD[k].t === e.ban);
}
function evFacBonus(pi) {
  const e = curEv();
  return !!(e && e.fac && pi != null && P(pi) && e.fac.includes(P(pi).f));
}
function evCardBanned(pi, i) {
  const e = curEv();
  if (!e || e.cban == null) return false;
  const H = HEROES[P(pi).f];
  if (!H || !H[i] || H[i][1] !== e.cban) return false;
  return P(pi).hand.some(j => H[j] && H[j][1] !== e.cban);
} // если других карт нет — играть можно
function evMineGold(pi) {
  const e = curEv();
  return e && e.mineGold ? bldCount(pi, 'mine') : 0;
}
// колода: 15 карт треков + карты событий; тянутся случайно, но карты треков идут по кругу Палантир → Аркенстон → Кольцо
function evDeckFresh(n) {
  const k = n ? RELICS.filter((r, i) => relicOk(i, n)).length : 15;
  return shuffled(
    Array(k || 15)
      .fill('T')
      .concat(EVENTS.map(e => e.id))
  );
} // карт треков столько, сколько подходит под число игроков
function evDraw(n) {
  if (!G.evDeck2 || !G.evDeck2.length) G.evDeck2 = evDeckFresh(n);
  const c = G.evDeck2.pop();
  if (c === 'T') {
    const k = EV_TRK_ORDER[(G.trkN || 0) % 3];
    G.trkN = (G.trkN || 0) + 1;
    return { t: 'r', i: drawRelic(n, k) };
  }
  return { t: 'e', id: c };
}
function evNextTxt(c) {
  return !c ? '' : c.t === 'r' ? RELICS[c.i].txt : EVMAP[c.id].txt;
}
function shuffled(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function aliveN() {
  return alivePlayers().length;
}

// ---- фаза «Событие» ----
function startEvents() {
  G.phase = 'event';
  G.gate = null;
  G.cur = null;
  G.sel = null;
  G.ready = {};
  G.evq = [];
  // 1) реликвия: только карты, которые подходят под число игроков
  const n = aliveN();
  let c = G.nextEv;
  if (!c || (c.t === 'r' && !relicOk(c.i, n)))
    c = c && c.t === 'r' ? { t: 'r', i: drawRelic(n, RELICS[c.i].k) } : evDraw(n);
  G.evN = (G.evN || 0) + 1;
  G.nextEv = null;
  G.relic = null;
  G.event = null;
  G.evPending = false;
  if (c.t === 'r') {
    const r = RELICS[c.i];
    G.relic = c.i;
    log(`Событие: ${r.txt}`);
    applyRelic(r);
  } else {
    G.event = c.id;
    log(`Событие: ${EVMAP[c.id].txt}`);
    G.evPending = true;
  }
  // следующую карту тянем заранее — её видит Элронд
  G.nextEv = evDraw(n);
  evNext();
}
function relicOk(i, n) {
  const r = RELICS[i];
  return !!r && Math.max(r.from, r.to) <= n;
}
// карты треков не повторяются, пока не выпадут все карты этого трека (потом трек перемешивается заново)
function drawRelic(n, k) {
  G.relUsed = G.relUsed || [];
  const all = RELICS.map((r, i) => i).filter(i => relicOk(i, n) && (!k || RELICS[i].k === k));
  let ok = all.filter(i => !G.relUsed.includes(i));
  if (!ok.length) {
    G.relUsed = G.relUsed.filter(i => !all.includes(i));
    ok = all;
  }
  const i = ok[Math.floor(Math.random() * ok.length)];
  if (i != null) G.relUsed.push(i);
  return i;
}
function applyRelic(r) {
  const a = G[r.k],
    n = aliveN();
  if (r.swap) {
    [a[0], a[n - 1]] = [a[n - 1], a[0]];
    return;
  }
  const pi = a[r.from - 1];
  a.splice(r.from - 1, 1);
  a.splice(r.to - 1, 0, pi);
}
function evQueueFor(e) {
  const Q = [],
    A = alivePlayers();
  if (e.arken3) {
    const w = G.arken.find(q => P(q).alive);
    P(w).coins += 3;
    log(`${P(w).f} (Аркенстон): +3 монеты.`);
  }
  if (e.ret != null)
    for (const q of A) {
      const p = P(q),
        H = HEROES[p.f];
      const back = p.discard.filter(i => H[i] && H[i][1] === e.ret);
      if (back.length) {
        p.discard = p.discard.filter(i => !back.includes(i));
        p.hand = p.hand.concat(back);
        log(`${p.f}: на руку возвращаются ${back.map(i => H[i][0]).join(', ')}.`);
      }
    }
  if (e.abandon) {
    for (let t = 0; t < N; t++) {
      const o = G.owner[t],
        b = G.bld[t];
      if (o >= 0 && !G.units[t].length && (b.mine || b.barracks || b.fort)) {
        G.bld[t] = {};
        G.owner[t] = -1;
        log(`«${D.names[t]}»: постройки разрушены, территория свободна.`);
      }
    }
    normalizeOwners();
  }
  if (e.add)
    for (const q of A) for (let i = 0; i < e.add[1]; i++) Q.push({ pi: q, kind: 'add', u: e.add[0] });
  if (e.rem)
    for (const q of A) for (let i = 0; i < e.rem[1]; i++) Q.push({ pi: q, kind: 'rem', u: e.rem[0] });
  if (e.tax1) for (const q of A) Q.push({ pi: q, kind: 'tax1' });
  if (e.debt)
    for (const q of A) {
      let d = terrCount(q);
      const p = P(q),
        pay = Math.min(p.coins, d);
      p.coins -= pay;
      d -= pay;
      log(`${p.f}: долг ${terrCount(q)}, оплачено монетами ${pay}${d ? ', осталось ' + d : ''}.`);
      if (d > 0) Q.push({ pi: q, kind: 'debt', n: d });
    }
  if (e.bplus) for (const q of A) Q.push({ pi: q, kind: 'bplus', b: e.bplus });
  if (e.bminus) for (const q of A) Q.push({ pi: q, kind: 'bminus', b: e.bminus });
  if (e.mostMines) {
    const mx = Math.max(...A.map(q => bldCount(q, 'mine')));
    if (mx > 0)
      for (const q of A)
        if (bldCount(q, 'mine') === mx)
          Q.push({ pi: q, kind: 'bminus', b: 'mine' }, { pi: q, kind: 'bminus', b: 'mine' });
  }
  if (e.ret1) for (const q of A) if (P(q).discard.length) Q.push({ pi: q, kind: 'ret1' });
  if (e.ret0)
    for (const q of A) {
      const H = HEROES[P(q).f];
      if (P(q).discard.some(i => H[i] && H[i][1] === 0)) Q.push({ pi: q, kind: 'ret1', str: 0 });
    }
  if (e.upg) for (const q of A) Q.push({ pi: q, kind: 'upg' });
  if (e.mineNow)
    for (const q of A) {
      const m = bldCount(q, 'mine');
      if (m) {
        P(q).coins += m;
        log(`${P(q).f}: +${m} мон. за рудники.`);
      }
    }
  return Q;
}
// территории, подходящие для шага
function evTargets(q) {
  const out = [];
  for (let t = 0; t < N; t++) {
    if (G.owner[t] !== q.pi) continue;
    const u = G.units[t],
      b = G.bld[t] || {};
    if (q.kind === 'add' && u.length < CAP && count(q.pi, q.u) < UNIT[q.u].lim) out.push(t);
    if (q.kind === 'rem' && u.includes(q.u)) out.push(t);
    if (q.kind === 'upg' && u.includes('п') && count(q.pi, 'к') < UNIT['к'].lim) out.push(t);
    if (
      (q.kind === 'tax1' || q.kind === 'debt') &&
      (u.length || (q.kind === 'debt' && (b.mine || b.barracks || b.fort)))
    )
      out.push(t);
    if (q.kind === 'bplus') {
      const k = q.b;
      if (k === 'fort') {
        if (!CASTLE.has(t) && !b.fort && !hasFort(q.pi)) out.push(t);
      } else if (!hasWalls(t) && !b[k] && bldCount(q.pi, k) < BLD_LIM[k]) out.push(t);
    }
    if (q.kind === 'bminus' && b[q.b]) out.push(t);
  }
  return out;
}
function evStepValid(q) {
  if (!P(q.pi) || !P(q.pi).alive) return false;
  if (q.kind === 'arrange') return aliveN() > 1;
  if (q.kind === 'ret1') {
    const H = HEROES[P(q.pi).f];
    return P(q.pi).discard.some(i => q.str == null || (H[i] && H[i][1] === q.str));
  }
  if (q.kind === 'tax1') return P(q.pi).coins > 0 || evTargets(q).length > 0;
  return evTargets(q).length > 0;
}
const EVQ_MSG = {
  add: q => `Событие: поставьте ${UNIT[q.u].name.toLowerCase()} на свою территорию`,
  rem: q => `Событие: уберите ${UNIT[q.u].name.toLowerCase()} со своей территории`,
  tax1: () => 'Событие: отдайте 1 монету или 1 отряд',
  debt: q => `Событие: долг ${q.n} — распустите отряд или снесите постройку`,
  bplus: q => `Событие: постройте бесплатно ${BNAME[q.b]}`,
  bminus: q => `Событие: снесите ${BNAME[q.b]}`,
  ret1: q =>
    q.str != null
      ? `Событие: верните из сброса карту силой ${q.str}`
      : 'Событие: можете вернуть 1 карту из сброса на руку',
  upg: () => 'Событие: можете улучшить пеший отряд до всадников',
  arrange: q => `Событие: расставьте фракции на треке ${TRK_NM[q.k]}`
};
const BNAME = { mine: 'рудник', barracks: 'казармы', fort: 'крепость' };
function evNext() {
  if (G.evPending) {
    G.evPending = false;
    G.evq = G.evq.concat(evQueueFor(EVMAP[G.event]));
  }
  while (G.evq.length && !evStepValid(G.evq[0])) G.evq.shift();
  if (G.evq.length) {
    const q = G.evq[0];
    return gate(q.pi, EVQ_MSG[q.kind](q));
  }
  G.evq = null;
  normalizeOwners();
  checkElims();
  if (G.phase === 'over') return;
  startPlan();
}
// ответы
function evPick(t) {
  const q = G.evq && G.evq[0];
  if (!q) return;
  const p = P(q.pi),
    u = G.units[t],
    b = G.bld[t];
  if (q.kind === 'tax1' && t === 'coin') {
    if (p.coins < 1) return;
    p.coins--;
    log(`${p.f} отдаёт 1 монету.`);
    G.evq.shift();
    return evNext();
  }
  if (q.kind === 'ret1') {
    if (t == null) {
      G.evq.shift();
      return evNext();
    }
    if (!p.discard.includes(t)) return;
    if (q.str != null && HEROES[p.f][t][1] !== q.str) return;
    p.discard = p.discard.filter(i => i !== t);
    p.hand.push(t);
    log(`${p.f} возвращает на руку «${HEROES[p.f][t][0]}».`);
    G.evq.shift();
    return evNext();
  }
  if (!evTargets(q).includes(t)) return;
  if (q.kind === 'add') {
    u.push(q.u);
    log(`${p.f}: +${UNIT[q.u].name.toLowerCase()} в «${D.names[t]}».`);
  } else if (q.kind === 'rem') {
    u.splice(u.indexOf(q.u), 1);
    log(`${p.f}: −${UNIT[q.u].name.toLowerCase()} в «${D.names[t]}».`);
  } else if (q.kind === 'upg') {
    u[u.indexOf('п')] = 'к';
    log(`${p.f}: пеший отряд в «${D.names[t]}» стал всадниками.`);
  } else if (q.kind === 'tax1' || q.kind === 'debt') {
    if (u.length) {
      const w = u.slice().sort((x, y) => UNIT[x].str - UNIT[y].str)[0];
      return evAskUnit(t);
    } else {
      const k = ['mine', 'barracks', 'fort'].find(k => b[k]);
      delete b[k];
      log(`${p.f}: снесено (${BNAME[k]}) в «${D.names[t]}».`);
    }
  } else if (q.kind === 'bplus') {
    b[q.b] = true;
    log(`${p.f}: бесплатно ${BNAME[q.b]} в «${D.names[t]}».`);
  } else if (q.kind === 'bminus') {
    delete b[q.b];
    log(`${p.f}: снесено (${BNAME[q.b]}) в «${D.names[t]}».`);
  }
  evDone(q);
}
// выбор, какой отряд распустить на территории
function evAskUnit(t) {
  G.evq[0].t = t;
  save();
}
function evPickUnit(i) {
  const q = G.evq && G.evq[0];
  if (!q || q.t == null) return;
  const u = G.units[q.t],
    p = P(q.pi);
  if (i < 0 || i >= u.length) return;
  const x = u.splice(i, 1)[0];
  log(`${p.f}: распущен отряд (${UNIT[x].name.toLowerCase()}) в «${D.names[q.t]}».`);
  delete q.t;
  evDone(q);
}
function evDone(q) {
  normalizeOwners();
  if (q.kind === 'debt') {
    q.n--;
    if (q.n > 0 && evStepValid(q)) return save();
  }
  G.evq.shift();
  evNext();
}
function evArrange(order) {
  const q = G.evq && G.evq[0];
  if (!q || q.kind !== 'arrange') return;
  const a = G[q.k],
    n = aliveN(),
    me = q.pi;
  const na = order.filter((x, i) => a.slice(0, n).includes(x) && order.indexOf(x) === i);
  if (na.length !== n) return;
  for (let i = 0; i < n; i++) a[i] = na[i];
  log(`${P(me).f} расставляет трек ${TRK_NM[q.k]}: ${na.map(x => P(x).f).join(', ')}.`);
  G.evq.shift();
  evNext();
}
// время вышло / игрок не на связи: потери выполняются сами, бонусы пропускаются
function evAuto(isBot) {
  const q = G.evq && G.evq[0];
  if (!q) return;
  if (q.kind === 'arrange') {
    const a = G[q.k],
      n = aliveN();
    const all = a.slice(0, n);
    if (isBot) all.sort((x, y) => (allied(q.pi, y) ? 1 : 0) - (allied(q.pi, x) ? 1 : 0));
    return evArrange(all);
  }
  const T = evTargets(q);
  if (q.kind === 'ret1') {
    const p = P(q.pi),
      H = HEROES[p.f];
    const L = p.discard.filter(i => q.str == null || (H[i] && H[i][1] === q.str));
    if (isBot || q.str != null) {
      const best = L.sort((x, y) => H[y][1] - H[x][1])[0];
      return evPick(best);
    }
    return evPick(null);
  }
  if (!isBot && (q.kind === 'add' || q.kind === 'bplus' || q.kind === 'upg')) {
    G.evq.shift();
    return evNext();
  }
  if (q.kind === 'tax1' && P(q.pi).coins > 0) return evPick('coin');
  if (q.t != null) {
    const u = G.units[q.t];
    const i = u.indexOf(u.slice().sort((x, y) => UNIT[x].str - UNIT[y].str)[0]);
    return evPickUnit(i);
  }
  if (!T.length) {
    G.evq.shift();
    return evNext();
  }
  // бот: ставит туда, где граница опаснее; снимает там, где безопаснее
  let t = T[0];
  if (isBot && typeof distMap === 'function') {
    try {
      const dm = distMap(q.pi);
      const sc = x => (dm[x] == null ? 99 : dm[x]);
      T.sort((x, y) => sc(x) - sc(y));
      t = q.kind === 'add' || q.kind === 'bplus' || q.kind === 'upg' ? T[0] : T[T.length - 1];
    } catch (e) {
      t = T[0];
    }
  }
  evPick(t);
  if (G.evq && G.evq[0] === q && q.t != null) evAuto(isBot);
}
// Элронд: посмотреть следующее событие и, если хочется, убрать его вниз колоды
function elrondPeek() {
  if (!G.evDeck || !G.evDeck.length) G.evDeck = shuffled(EVENTS.map(e => e.id));
  return G.evDeck[0];
}
function elrondBottom() {
  if (!G.evDeck || !G.evDeck.length) return;
  G.evDeck.push(G.evDeck.shift());
}
