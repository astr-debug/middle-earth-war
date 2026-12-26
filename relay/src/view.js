// Что видит каждый игрок: партия без чужих тайн (правила — js/engine/secrets.js)
// плюс подсчёт силы в бою, сделанный сервером по полной партии: в нём участвуют
// и карты на руке соперника (Гэндальф, Арвен…), которых игрок не видит.

const HIDDEN_CARD_STAGES = ['cardA', 'cardD', 'repick'];

// pi — номер игрока в партии (null — зритель, не участник)
export function viewFor(E, pi) {
  const calc = sharedBattleCalc(E);
  const V = E.playerView(pi);
  if (V.battle && calc) V.battle.calc = calc;
  return V;
}

function sharedBattleCalc(E) {
  const b = E.G.battle;
  if (!b || !b.card || !b.card.a || !b.card.d || HIDDEN_CARD_STAGES.includes(b.stage)) return null;
  try {
    return E.battleCalc();
  } catch (e) {
    return null;
  }
}
