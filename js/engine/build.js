// Фаза владычества: доход, найм, постройки, указы
// ===== Фаза владычества: доход и строительство =====
function simul() {
  return !!(G && G.online);
}
function planEligible(pi) {
  return P(pi).alive && G.owner.some((o, t) => o === pi && (G.units[t].length || hasBuildings(t)));
}
function decUsed(pi) {
  return (G.dec && G.dec[pi]) || 0;
}
function startBuild(withIncome) {
  G.phase = 'build';
  G.idx = 0;
  G.dec = {};
  G.ready = {};
  G.hist = {};
  if (withIncome)
    for (const pi of alivePlayers()) {
      const inc = income(pi);
      P(pi).coins += inc;
      log(`${P(pi).f}: доход +${inc}.`);
    }
  nextBuilder(); // владычество всегда по очереди, в порядке трека Аркенстона
}
function nextBuilder() {
  const list = alivePlayers();
  if (G.idx < list.length) {
    const pi = list[G.idx];
    G.dec = G.dec || {};
    G.dec[pi] = 0;
    G.hist = {};
    return gate(
      pi,
      'Владычество: нанимайте войска и стройте постройки. Монет: ' +
        P(pi).coins +
        ', указов: ' +
        decreeLimit(pi) +
        '.'
    );
  }
  startEvents();
}
// Дополнительные указы от карт на руке (hand.extraDecree в реестре героев)
function heroExtraDecrees(pi) {
  return typeof handHeroes === 'function'
    ? handHeroes('extraDecree').reduce((n, name) => n + (handFx(pi, name, 'extraDecree') || 0), 0)
    : 0;
}
function decreeLimit(pi) {
  return 3 + (alivePlayers()[0] === pi ? 1 : 0) + heroExtraDecrees(pi);
} // 3 указа во владычество, первому на Аркенстоне +1
function buildDone(pi) {
  if (G.phase !== 'build') return;
  if (pi != null && pi !== G.cur) return 'Сейчас владычество другой фракции';
  if (G.cur != null && P(G.cur)) log(`${P(G.cur).f} закончила владычество.`);
  G.idx++;
  nextBuilder();
}
function buyAt(t, what, pi) {
  if (pi == null) pi = G.cur;
  const p = P(pi),
    u = G.units[t],
    b = G.bld[t];
  if (G.phase !== 'build') return 'Сейчас не владычество';
  if (pi !== G.cur) return 'Сейчас владычество другой фракции';
  if (G.owner[t] !== pi) return 'Это не ваша территория';
  const snap = {
    kind: 'buy',
    t,
    units: [...u],
    bld: { ...b },
    owner: G.owner[t],
    coins: p.coins,
    dec: decUsed(pi),
    logLen: G.log.length
  };
  const pay = c => {
    if (p.coins < c) throw 'Не хватает монет';
    p.coins -= c;
  };
  try {
    if (decUsed(pi) >= decreeLimit(pi)) throw 'Указы на этот ход закончились';
    if (what === 'п' || what === 'о') {
      if (!canRecruitAt(t)) throw 'Нанимать можно только в замке, крепости или где есть казарма';
      if (u.length >= CAP) throw 'На территории уже ' + CAP + ' отряда';
      if (count(pi, what) >= UNIT[what].lim)
        throw 'Лимит: ' + UNIT[what].name + ' — не больше ' + UNIT[what].lim;
      pay(COST[what]);
      u.push(what);
      log(`${p.f}: ${UNIT[what].name.toLowerCase()} в «${D.names[t]}».`);
    } else if (what === 'up_к' || what === 'up_э') {
      if (!canRecruitAt(t)) throw 'Улучшать можно только в замке, крепости или где есть казарма';
      const from = what === 'up_к' ? 'п' : 'к',
        to = what === 'up_к' ? 'к' : 'э';
      const i = u.indexOf(from);
      if (i < 0) throw 'Нет отряда для улучшения';
      if (count(pi, to) >= UNIT[to].lim) throw 'Лимит: ' + UNIT[to].name + ' — не больше ' + UNIT[to].lim;
      pay(COST.up);
      u[i] = to;
      log(`${p.f}: ${UNIT[from].name.toLowerCase()} → ${UNIT[to].name.toLowerCase()} в «${D.names[t]}».`);
    } else if (what === 'mine' || what === 'barracks') {
      if (hasWalls(t)) throw 'В замке и крепости рудник и казарма уже есть';
      if (b[what]) throw 'Уже построено';
      if (bldCount(pi, what) >= BLD_LIM[what])
        throw `Лимит: не больше ${BLD_LIM[what]} ${what === 'mine' ? 'рудников' : 'казарм'} у фракции`;
      pay(COST[what]);
      b[what] = true;
      log(`${p.f}: ${what === 'mine' ? 'рудник' : 'казарма'} в «${D.names[t]}».`);
    } else if (what === 'fort') {
      if (CASTLE.has(t)) throw 'Здесь уже замок';
      if (b.fort) throw 'Уже есть крепость';
      if (hasFort(pi)) throw 'Крепость у фракции может быть только одна';
      pay(COST.fort);
      b.fort = true;
      delete b.mine;
      delete b.barracks;
      log(`${p.f}: крепость в «${D.names[t]}».`);
    } else if (what.startsWith('disband_')) {
      const u2 = what.slice(8);
      const i = u.indexOf(u2);
      if (i < 0) throw 'Нет такого отряда';
      u.splice(i, 1);
      log(`${p.f} распускает: ${UNIT[u2].name.toLowerCase()} в «${D.names[t]}».`);
      if (!u.length) leaveOrigin(t, pi);
    } else if (what === 'destroyFort') {
      if (!b.fort) throw 'Нет крепости';
      delete b.fort;
      log(`${p.f} разрушает свою крепость в «${D.names[t]}».`);
      if (!u.length && !hasBuildings(t)) leaveOrigin(t, pi);
    } else if (what === 'destroyMine' || what === 'destroyBarracks') {
      const k = what === 'destroyMine' ? 'mine' : 'barracks';
      if (!b[k]) throw k === 'mine' ? 'Нет рудника' : 'Нет казармы';
      delete b[k];
      log(`${p.f} сносит ${k === 'mine' ? 'рудник' : 'казарму'} в «${D.names[t]}».`);
      if (!u.length && !hasBuildings(t)) leaveOrigin(t, pi);
    }
  } catch (e) {
    return String(e);
  }
  G.dec = G.dec || {};
  G.dec[pi] = decUsed(pi) + 1;
  snap.line = G.log[G.log.length - 1];
  G.hist = G.hist || {};
  (G.hist[pi] = G.hist[pi] || []).push(snap);
  return null;
}
