// =====================================================================
// Тайная информация (книга правил, стр. 11): карты героев на руке, сброс,
// монеты, выбранная в бою карта и приказы до раскрытия. Союзники видят
// монеты и приказы друг друга. Следующее событие знает только тот, у кого
// на руке Элронд.
//
// playerView(pi) — партия глазами игрока pi: тайное заменено заглушками
//   (так сервер отправляет партию игроку).
// botBelief(pi) — партия, какой её может представить себе бот pi: тайное
//   заменено правдоподобной случайной раскладкой. Бот решает по ней,
//   а ход применяется к настоящей партии — так боты играют честно.
// =====================================================================

const HIDDEN_CARD_STAGES = ['cardA', 'cardD', 'repick'];

// Видит ли игрок pi тайное игрока q, которое открыто союзникам (монеты, приказы)
function seesAllyInfo(pi, q) {
  return q === pi || (pi != null && allied(q, pi));
}

function playerView(pi) {
  const V = JSON.parse(JSON.stringify(G));
  V.players.forEach((p, q) => {
    if (q === pi) return;
    p.hand = p.hand.map(() => -1);
    p.discard = p.discard.map(() => -1);
    if (!seesAllyInfo(pi, q)) p.coins = null;
    p.tok = typeof p.tok === 'string' && p.tok.startsWith('bot-') ? 'bot-' + q : 'player-' + q;
  });
  hideForeignOrders(V, pi, o => ({ p: o.p, k: Object.keys(ORD)[0], hid: true }));
  hideBattleCards(V, pi, c => ({ f: c.f, i: -1, own: c.own, hid: true }));
  hideEvents(V, pi);
  hideChat(V, pi);
  V.hist = pi != null && V.hist && V.hist[pi] ? { [pi]: V.hist[pi] } : {};
  return V;
}

// Личные сообщения и просьбы ботам видят только участники разговора
function hideChat(V, pi) {
  if (Array.isArray(V.chat))
    V.chat = V.chat.filter(m => m.to == null || m.to < 0 || m.p === pi || m.to === pi);
  if (Array.isArray(V.asks)) V.asks = V.asks.filter(a => a.from === pi || a.bot === pi);
}
function botBelief(pi) {
  const V = JSON.parse(JSON.stringify(G));
  const hiddenCards = {}; // игрок -> карты, которые бот не видит (рука, сброс, карта в бою до вскрытия)
  V.players.forEach((p, q) => {
    if (q === pi) return;
    hiddenCards[q] = p.hand.concat(p.discard);
    if (!seesAllyInfo(pi, q)) p.coins = guessCoins(q);
  });
  hideBattleCards(V, pi, c => {
    hiddenCards[c.own] = (hiddenCards[c.own] || []).concat([c.i]);
    return { ...c, guess: true };
  });
  // карты сортируются перед перемешиванием: догадка не должна зависеть от того, где карты лежат на самом деле
  for (const [q, cards] of Object.entries(hiddenCards))
    dealGuess(V, +q, shuffled(cards.sort((x, y) => x - y)));
  hideForeignOrders(V, pi, () => null);
  hideEvents(V, pi);
  hideChat(V, pi);
  V.hist = {};
  return V;
}
// Раскладка-догадка: те же количества карт на руке, в сбросе и в бою, но какие именно — случайно
function dealGuess(V, q, cards) {
  const p = V.players[q];
  const b = V.battle;
  const inBattle =
    b && b.card ? ['a', 'd'].filter(s => b.card[s] && b.card[s].guess && b.card[s].own === q) : [];
  for (const s of inBattle) b.card[s] = { f: b.card[s].f, i: cards.pop(), own: q };
  p.hand = cards.splice(0, p.hand.length);
  p.discard = cards;
}
// Сколько монет может быть у соперника: по его доходу
function guessCoins(q) {
  return Math.max(1, income(q));
}

// Во время замыслов чужие приказы не видны (союзникам — видны; первому на треке Палантира —
// все, когда пришла его очередь ставить приказы)
function hideForeignOrders(V, pi, mask) {
  if (V.phase !== 'plan' || palSees(pi)) return;
  V.orders = V.orders.map(o => (o && !seesAllyInfo(pi, o.p) ? mask(o) : o));
}
// Пока соперник выбирает карту, ваша ему не видна
function hideBattleCards(V, pi, mask) {
  const b = V.battle;
  if (!b || !b.card || !HIDDEN_CARD_STAGES.includes(b.stage)) return;
  for (const side of ['a', 'd']) {
    const owner = side === 'a' ? b.att : b.def;
    const c = b.card[side];
    // свою карту игрок знает, даже если её забрал соперник (Грима)
    if (c && owner !== pi && c.own !== pi) b.card[side] = mask(c);
  }
}
// Порядок колоды событий не знает никто; следующее событие — только владелец Элронда
function hideEvents(V, pi) {
  for (const k of ['evDeck', 'evDeck2']) if (Array.isArray(V[k])) V[k] = shuffled(V[k]);
  const elrond = pi != null && G.players[pi] && G.players[pi].alive && handHas(pi, 'seesNextEvent');
  if (!elrond) V.nextEv = null;
}
