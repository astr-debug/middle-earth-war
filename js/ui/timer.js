// Таймер хода
// ===================== Таймер хода (владелец, 20.12) =====================
const TURN_OPTS = [
  [0, 'Без ограничения'],
  [60, '1 минута'],
  [90, '1,5 минуты'],
  [120, '2 минуты'],
  [180, '3 минуты'],
  [300, '5 минут']
];
function turnSec() {
  return G && G.turnSec != null ? G.turnSec : 120;
}
function tmKey() {
  if (!G || G.phase === 'over' || (G.gate && !NET.on)) return null;
  const b = G.battle;
  if (simul() && !b && G.phase === 'plan') return 'S|' + G.phase + '|' + G.round;
  const d = decider();
  if (d == null || !P(d) || !P(d).alive) return null;
  if (G.solo && G.solo.bots && G.solo.bots[d]) return null;
  if (b && !['support', 'cardA', 'cardD', 'repick'].includes(b.stage)) return null;
  if (!b && typeof mapPick === 'function' && mapPick()) return null;
  return [
    G.phase,
    G.round,
    d,
    G.idx,
    b
      ? (b.id || 'b') + '|' + b.stage + '|' + (b.ask ? b.ask.kind : '') + '|' + (b.supQ ? b.supQ.length : '')
      : ''
  ].join('|');
}
function timeoutAct() {
  const b = G.battle;
  if (simul() && !b && G.phase === 'plan') {
    const left = alivePlayers().filter(q => !G.ready[q]);
    log('Время вышло: ' + left.map(q => P(q).f).join(', ') + ' — ход завершён автоматически.');
    left.forEach(q => {
      if (G.phase === 'plan') planDone(q);
      else if (G.phase === 'build') buildDone(q);
    });
    return;
  }
  // время вышло: засчитывается только то, что игрок успел; дальше как будто нажата «Готово»
  const d = decider();
  if (d == null) return;
  const nm = P(d).f;
  focus = null;
  if (b) {
    if (b.stage === 'support' && b.supQ.length) {
      log(`${nm}: время вышло — без поддержки.`);
      supportChoose(null);
    } else if (['cardA', 'cardD', 'repick'].includes(b.stage)) {
      const p = P(d);
      const L = byStr(p.f, p.hand).filter(i => !evCardBanned(d, i));
      if (L.length) {
        log(`${nm}: время вышло — сыграна первая карта на руке («${HEROES[p.f][L[0]][0]}»).`);
        pickCard(L[0]);
      }
    }
    return;
  }
  if (G.phase === 'event') {
    log(`${nm}: время вышло.`);
    evAuto(false);
    return;
  }
  if (G.phase === 'plan') {
    log(`${nm}: время вышло — приказы приняты как есть.`);
    planDone(d);
  } else if (G.phase === 'palantir') {
    log(`${nm}: время вышло — палантир без изменений.`);
    palantirDone();
  } else if (G.phase === 'build') {
    log(`${nm}: время вышло — владычество закончено.`);
    buildDone(d);
  } else if (G.phase === 'attack') {
    let t = G.sel && G.sel.from;
    if (t == null) {
      for (let i = 0; i < N; i++) {
        const o = G.orders[i];
        if (o && o.p === G.cur && ORD[o.k].t === 'A') {
          t = i;
          break;
        }
      }
    }
    if (t == null) return;
    G.sel = { stage: 'to', from: t, k: G.orders[t].k, take: [] };
    log(`${nm}: время вышло — ход пропущен.`);
    attackCancelOrder();
  }
}
function tmTick() {
  try {
    const el = document.getElementById('l2tm');
    if (G && G.tdl && G.tkey) {
      const s = Math.max(0, Math.ceil((G.tdl - Date.now()) / 1000));
      if (el) {
        el.textContent = '⏳ ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
        el.classList.toggle('low', s <= 20);
      }
    } else if (el) el.textContent = '';
    if (G && G.paused) {
      if (el) el.textContent = '⏸ пауза';
      return;
    }
    if (!G || (NET.on && !NET.host)) return;
    const k = turnSec() ? tmKey() : null;
    if (!k) {
      if (G.tkey || G.tdl) {
        G.tkey = null;
        G.tdl = null;
        render();
      }
      return;
    }
    if (G.tkey !== k) {
      G.tkey = k;
      G.tdl = Date.now() + turnSec() * 1000;
      render();
      return;
    }
    if (Date.now() > G.tdl) {
      G.tkey = null;
      G.tdl = null;
      timeoutAct();
      render();
    }
  } catch (e) {
    console.error(e);
  }
}
setInterval(tmTick, 1000);
