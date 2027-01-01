// Фаза замыслов: расстановка приказов.
// Палантир: первый на треке Палантира ставит приказы последним — после того, как увидит
// все приказы противников (G.palSeer — кто это, G.palOpen — его очередь уже пришла).
// ===== Фаза замыслов =====
function startPlan() {
  G.thrKeep = {};
  G.phase = 'plan';
  G.idx = 0;
  G.orders = Array(N).fill(null);
  G.ready = {};
  G.hist = {};
  G.palSeer = palSeerFor();
  G.palOpen = false;
  if (simul()) {
    G.cur = null;
    G.gate = null;
    for (const pi of alivePlayers()) if (!planEligible(pi)) G.ready[pi] = true;
    planCheckAll();
    return;
  }
  nextPlanner();
}
// Первый на треке Палантира, если ему есть что ставить и есть хоть один противник с приказами
function palSeerFor() {
  const top = G.palantir.find(pi => P(pi).alive);
  if (top == null || !planEligible(top)) return null;
  return alivePlayers().some(q => q !== top && planEligible(q)) ? top : null;
}
// Видит ли игрок pi сейчас все приказы противников (его очередь по Палантиру)
function palSees(pi) {
  return !!G && G.phase === 'plan' && pi != null && G.palSeer === pi && !!G.palOpen;
}
// Ждёт ли игрок pi своей очереди по Палантиру (ставить приказы ещё нельзя)
function palWaits(pi) {
  return !!G && G.phase === 'plan' && pi != null && G.palSeer === pi && !G.palOpen;
}
function palOpenNow() {
  G.palOpen = true;
  log(`Палантир: ${P(G.palSeer).f} видит все приказы противников и ставит свои.`);
}
// Одновременные замыслы: все готовы — раскрытие; готовы все, кроме первого на Палантире, — его очередь
function planCheckAll() {
  const left = alivePlayers().filter(q => !G.ready[q]);
  if (!left.length) return revealOrders();
  if (G.palSeer != null && !G.palOpen && left.length === 1 && left[0] === G.palSeer) palOpenNow();
}
function nextPlanner() {
  const list = planOrder();
  while (G.idx < list.length) {
    const pi = list[G.idx];
    if (G.owner.some((o, t) => o === pi && (G.units[t].length || hasBuildings(t)))) {
      if (pi === G.palSeer) {
        palOpenNow();
        return gate(pi, 'Палантир: вы видите все приказы противников — поставьте свои.');
      }
      return gate(pi, 'Замыслы: поставьте приказы (у вас 7 приказов, каждый — один раз).');
    }
    G.idx++;
  }
  revealOrders();
}
function revealOrders() {
  G.hist = {};
  G.palSeer = null;
  G.palOpen = false;
  log('Приказы раскрыты.');
  startAttacks();
}
function planDone(pi) {
  if (simul()) {
    if (pi == null || !P(pi).alive || G.phase !== 'plan') return;
    if (palWaits(pi)) return 'Палантир: вы ставите приказы, когда противники закончат';
    G.ready[pi] = true;
    G.hist[pi] = [];
    log(`${P(pi).f} расставила приказы.`);
    planCheckAll();
    return;
  }
  G.idx++;
  nextPlanner();
}
function usedOrders(pi) {
  const s = new Set();
  G.orders.forEach(o => {
    if (o && o.p === pi) s.add(o.k);
  });
  return s;
}
function setOrder(t, k, pi, noHist) {
  if (pi == null) pi = G.cur;
  if (G.phase === 'plan' && G.ready && G.ready[pi]) return;
  if (palWaits(pi)) return 'Палантир: вы ставите приказы, когда увидите приказы противников';
  const prev = G.orders[t];
  if (G.owner[t] !== pi || !(G.units[t].length || hasBuildings(t))) return;
  if (k && ORD[k].t !== 'D' && !G.units[t].length) return;
  if (k && typeof evOrdBanned === 'function' && evOrdBanned(k))
    return 'Событие: такие приказы сейчас отдавать нельзя';
  if (k && usedOrders(pi).has(k) && !(G.orders[t] && G.orders[t].k === k)) return;
  G.orders[t] = k ? { p: pi, k } : null;
  if (!noHist && G.phase === 'plan') {
    G.hist = G.hist || {};
    (G.hist[pi] = G.hist[pi] || []).push({ kind: 'order', t, prev });
  }
}
function canUndo(pi) {
  return (
    pi != null &&
    G &&
    ['plan', 'build'].includes(G.phase) &&
    !(G.ready && G.ready[pi]) &&
    !!(G.hist && G.hist[pi] && G.hist[pi].length)
  );
}
function undoAct(pi) {
  if (!canUndo(pi)) return 'Нечего отменять';
  const s = G.hist[pi].pop();
  if (s.kind === 'order') {
    G.orders[s.t] = s.prev;
    return null;
  }
  if (s.kind === 'buy') {
    G.units[s.t] = s.units;
    G.bld[s.t] = s.bld;
    G.owner[s.t] = s.owner;
    P(pi).coins = s.coins;
    G.dec[pi] = s.dec;
    const i = G.log.lastIndexOf(s.line);
    if (i >= 0) G.log.splice(i, 1);
    return null;
  }
  return null;
}
// действия игрока: в сетевой игре гость отправляет их хосту, хост применяет
function applyAct(a, args, pi) {
  if (a === 'pause') return pauseSet(pi);
  if (a === 'unpause') return pauseOff(pi);
  if (G && G.paused && a !== 'chat') return 'Игра на паузе';
  if (a === 'order') return setOrder(args[0], args[1], pi) || null;
  if (a === 'buy') return buyAt(args[0], args[1], pi);
  if (a === 'plandone') return planDone(pi) || null;
  if (a === 'builddone') return buildDone(pi) || null;
  if (a === 'undo') return undoAct(pi);
  if (a === 'chat') {
    const to = args[0] | 0,
      tx = String(args[1] || '')
        .slice(0, 200)
        .trim();
    const ask = args[2] && typeof args[2] === 'object' ? args[2] : null; // просьба боту-союзнику
    const say = ask && ASK_KINDS[ask.k] ? askText(ask) : tx;
    if (!say || pi == null) return null;
    G.chat = G.chat || [];
    G.chat.push({ p: pi, to: to >= 0 && G.players[to] ? to : -1, tx: say });
    const err = ask ? askBot(pi, to, { k: String(ask.k), t: ask.t | 0, f: ask.f | 0 }) : askFreeText(pi, to);
    if (G.chat.length > 200) G.chat = G.chat.slice(-200);
    return err;
  }
  return null;
}
