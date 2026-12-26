// Что видит каждый игрок.
// Сервер хранит полную партию, а игроку отправляет копию, из которой убрано
// то, что ему знать не положено: чужие карты на руке, чужие тайные приказы,
// чужие карты в бою до вскрытия, порядок колоды событий, чужие личные сообщения.

const HIDDEN_CARD_STAGES = ['cardA', 'cardD', 'repick'];

// pi — номер игрока в партии (null — зритель, не участник)
export function viewFor(E, pi) {
  const full = E.G;
  const battleCalc = sharedBattleCalc(E);
  const V = JSON.parse(JSON.stringify(full));
  const sees = q => q === pi || (pi != null && E.allied(q, pi));
  hidePlayers(V, pi);
  hideOrders(V, E, sees);
  hideBattleCards(V, pi);
  hideEventDeck(V, E, pi);
  hideChat(V, pi);
  if (V.hist) V.hist = pi != null && V.hist[pi] ? { [pi]: V.hist[pi] } : {};
  if (V.battle && battleCalc) V.battle.calc = battleCalc;
  return V;
}

// Подсчёт силы в бою считаем на сервере по полной партии: в нём участвуют
// и карты на руке (Гэндальф, Арвен…), которых игрок у соперника не видит.
function sharedBattleCalc(E) {
  const b = E.G.battle;
  if (!b || !b.card || !b.card.a || !b.card.d || HIDDEN_CARD_STAGES.includes(b.stage)) return null;
  try {
    return E.battleCalc();
  } catch (e) {
    return null;
  }
}

// Чужая рука: остаётся только число карт. Ключ входа (tok) — только свой.
function hidePlayers(V, pi) {
  V.players.forEach((p, i) => {
    if (i === pi) return;
    p.hand = p.hand.map(() => -1);
    p.tok = typeof p.tok === 'string' && p.tok.startsWith('bot-') ? 'bot-' + i : 'player-' + i;
  });
}

// Во время замыслов чужие приказы лежат рубашкой вверх
function hideOrders(V, E, sees) {
  if (V.phase !== 'plan') return;
  const placeholder = Object.keys(E.ORD)[0];
  V.orders = V.orders.map(o => (o && !sees(o.p) ? { p: o.p, k: placeholder, hid: true } : o));
}

// Карты героев в бою: пока соперник выбирает, ваша карта ему не видна
function hideBattleCards(V, pi) {
  const b = V.battle;
  if (!b || !b.card || !HIDDEN_CARD_STAGES.includes(b.stage)) return;
  for (const side of ['a', 'd']) {
    const owner = side === 'a' ? b.att : b.def;
    const c = b.card[side];
    if (c && owner !== pi) b.card[side] = { f: c.f, i: -1, own: c.own, hid: true };
  }
}

// Следующее событие знает только тот, у кого на руке Элронд
function hideEventDeck(V, E, pi) {
  for (const k of ['evDeck', 'evDeck2']) if (Array.isArray(V[k])) V[k] = shuffledCopy(V[k]);
  const elrond = pi != null && E.G.players[pi] && E.G.players[pi].alive && E.handHas(pi, 'seesNextEvent');
  if (!elrond) V.nextEv = null;
}
function shuffledCopy(a) {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

// Личные сообщения видят только отправитель и получатель
function hideChat(V, pi) {
  if (!Array.isArray(V.chat)) return;
  V.chat = V.chat.filter(m => m.to == null || m.to < 0 || m.p === pi || m.to === pi);
}
