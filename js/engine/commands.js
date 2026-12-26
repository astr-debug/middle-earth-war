// =====================================================================
// Команды игроков.
// Всё, чем игрок меняет партию, — это команда из этого списка. В сетевой
// игре браузер не меняет партию сам: он отправляет команду на сервер,
// сервер проверяет, имеет ли игрок право её дать, и выполняет её.
//
// who — кто может дать команду:
//   'any'      — любой живой игрок (свои приказы, покупки, чат, пауза)
//   'decider'  — только тот, чьё решение сейчас ждёт игра (decider())
//   'attacker' — игрок, который сейчас выполняет приказы атаки
//   'palantir' — первый на треке Палантира в фазе Палантира
//   'event'    — игрок, чей шаг события сейчас идёт
// run(pi, args) — выполнить; вернуть текст ошибки или null.
// =====================================================================

const COMMANDS = {
  // приказы, покупки, готовность, отмена, чат, пауза
  act: { who: 'any', paused: true, run: (pi, [a, args]) => applyAct(String(a), cmdArr(args), pi) },
  surrender: { who: 'any', run: pi => surrender(pi) },
  useRing: { who: 'any', run: pi => useRing(pi) },
  setTurnSec: { who: 'any', run: (pi, [v]) => setTurnSecRule(v) },

  // бой
  answer: { who: 'decider', run: (pi, [v]) => answer(v) },
  pickCard: { who: 'decider', run: (pi, [i]) => pickCard(cmdInt(i)) },
  supportChoose: { who: 'decider', run: (pi, [side]) => supportChoose(cmdSide(side)) },
  supportPreset: { who: 'decider', run: (pi, [picks]) => supportPreset(pi, cmdObj(picks)) },
  supOfferAnswer: { who: 'decider', run: (pi, [yes]) => supOfferAnswer(!!yes) },
  battleResolve: {
    who: 'decider',
    when: () => G.battle && G.battle.stage === 'reveal',
    run: () => battleResolve()
  },
  killAnswer: { who: 'decider', run: (pi, [idx]) => killAnswer(cmdArr(idx).map(cmdInt)) },
  retreatAnswer: { who: 'decider', run: (pi, [dest, per]) => retreatAnswer(dest, per) },
  postAnswer: { who: 'decider', run: (pi, [v]) => postAnswer(v) },

  // поход
  attackPickFrom: { who: 'attacker', run: (pi, [t]) => attackPickFrom(cmdInt(t)) },
  attackPickTo: { who: 'attacker', run: (pi, [t]) => attackPickTo(cmdInt(t)) },
  attackGo: { who: 'attacker', run: () => attackGo() },
  attackCancelOrder: { who: 'attacker', run: () => attackCancelOrder() },
  attackBack: { who: 'attacker', run: () => attackBack() },
  attackSetTake: { who: 'attacker', run: (pi, [i, v]) => attackSetTake(cmdInt(i), v) },

  // Палантир
  setOrder: { who: 'palantir', run: (pi, [t, k]) => setOrder(cmdInt(t), String(k), pi) },
  palantirDone: { who: 'palantir', run: () => palantirDone() },

  // события
  evPick: { who: 'event', run: (pi, [t]) => evPick(cmdInt(t)) },
  evPickUnit: { who: 'event', run: (pi, [i]) => evPickUnit(cmdInt(i)) },
  evArrange: { who: 'event', run: (pi, [order]) => evArrange(cmdArr(order)) },
  evSkip: { who: 'event', run: () => evSkip() },
  evNext: { who: 'event', run: () => evNext() }
};

// Простые проверки аргументов: всё, что пришло по сети, — недоверенное
function cmdInt(v) {
  const n = Math.trunc(+v);
  return Number.isFinite(n) ? n : -1;
}
function cmdArr(v) {
  return Array.isArray(v) ? v : [];
}
function cmdObj(v) {
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}
function cmdSide(v) {
  return v === 'a' || v === 'd' ? v : null;
}

// Может ли игрок pi сейчас дать команду с таким правом
function commandAllowed(who, pi) {
  if (pi == null || !P(pi) || !P(pi).alive) return false;
  if (who === 'any') return true;
  if (who === 'decider') return decider() === pi;
  if (who === 'attacker') return G.phase === 'attack' && !G.battle && G.cur === pi;
  if (who === 'palantir') return G.phase === 'palantir' && !G.battle && G.cur === pi;
  if (who === 'event') return G.phase === 'event' && !!(G.evq && G.evq[0] && G.evq[0].pi === pi);
  return false;
}

// Выполнить команду игрока pi с проверкой прав. Возвращает текст ошибки или null.
function runCommand(pi, name, args) {
  const c = Object.prototype.hasOwnProperty.call(COMMANDS, name) ? COMMANDS[name] : null;
  if (!c) return 'Неизвестное действие';
  if (!G || G.phase === 'over') return 'Игра закончена';
  if (G.paused && !c.paused) return 'Игра на паузе';
  // пауза — особый случай: её может поставить и снять любой игрок, даже выбывший
  const isPause =
    name === 'act' && args && (args[0] === 'pause' || args[0] === 'unpause' || args[0] === 'chat');
  if (!isPause && !commandAllowed(c.who, pi)) return 'Сейчас не ваш ход';
  if (c.when && !c.when()) return 'Сейчас так сделать нельзя';
  const r = c.run(pi, cmdArr(args));
  return typeof r === 'string' && r ? r : null;
}
