// Просьбы боту-союзнику в чате (js/engine/bots/ask.js)
import { test, ok, eq, engine, seedRandom, freezeClock } from './harness.mjs';

// Партия 2 на 2: игрок 0 (человек) и бот 1 — команда 1, боты 2 и 3 — команда 2
function game() {
  const E = engine(),
    F = E.fns;
  seedRandom(7);
  freezeClock();
  F.newGame(['Гондор', 'Рохан', 'Мордор', 'Харадрим']);
  F.botSetup({ 1: 'normal', 2: 'normal', 3: 'normal' }, 0, [1, 1, 2, 2]);
  return { E, F, G: E.G };
}
// Последнее сообщение бота bot игроку 0
const lastReply = (G, bot) => [...G.chat].reverse().find(m => m.p === bot && m.to === 0);
// Территория рядом с войсками бота, не его и не союзника
function targetNear(E, bot) {
  const G = E.G;
  for (let t = 0; t < E.N; t++)
    if (G.owner[t] === bot && G.units[t].length)
      for (const n of E.ADJ[t]) if (!E.fns.allied(bot, G.owner[n]) && !E.fns.isOff(n)) return n;
  return null;
}

test('просьбы: бот-союзник ставит приказ атаки рядом с названной территорией и отвечает', () => {
  const { E, F, G } = game();
  F.botPlan(1); // бот уже расставил приказы
  const wasReady = !!(G.ready && G.ready[1]);
  const t = targetNear(E, 1);
  ok(t != null, 'нет цели рядом с ботом');
  eq(F.runCommand(0, 'act', ['chat', [1, '', { k: 'attack', t }]]), null, 'команда');
  ok(
    [...E.ADJ[t]].some(n => G.orders[n] && G.orders[n].p === 1 && E.ORD[G.orders[n].k].t === 'A'),
    'нет приказа атаки рядом с целью'
  );
  eq(!!(G.ready && G.ready[1]), wasReady, 'готовность бота не должна меняться');
  ok(lastReply(G, 1).tx.startsWith('Хорошо'), 'ответ бота: ' + lastReply(G, 1).tx);
});

test('просьбы: невыполнимую просьбу бот вежливо отклоняет', () => {
  const { E, F, G } = game();
  const far = [...Array(E.N).keys()].find(
    t =>
      !E.fns.isOff(t) && ![...E.ADJ[t]].some(n => G.owner[n] === 1 && G.units[n].length) && G.owner[t] !== 1
  );
  F.runCommand(0, 'act', ['chat', [1, '', { k: 'attack', t: far }]]);
  ok(lastReply(G, 1).tx.startsWith('Не могу'), lastReply(G, 1).tx);
  ok(!(G.asks || []).length, 'невыполнимая просьба не должна запоминаться');
});

test('просьбы: просить можно только бота своей команды', () => {
  const { F, G } = game();
  ok(
    F.runCommand(0, 'act', ['chat', [2, '', { k: 'coins' }]]),
    'просьба к боту-противнику должна быть отклонена'
  );
  ok(!(G.asks || []).length, 'просьба к противнику запомнилась');
});

test('просьбы: «не нападай» и «копи монеты» бот выполняет', () => {
  const { E, F, G } = game();
  F.runCommand(0, 'act', ['chat', [1, '', { k: 'spare', f: 2 }]]);
  F.runCommand(0, 'act', ['chat', [1, '', { k: 'coins' }]]);
  F.botPlan(1);

  ok(F.askSpares(1, 2) && !F.askSpares(1, 3), 'просьба «не нападай» запомнилась не так');
  const coins = (G.players[1].coins = 5);
  G.phase = 'build';
  F.botBuild(1);
  eq(G.players[1].coins, coins, 'бот потратил монеты, хотя просили копить');
});

test('просьбы и личные сообщения видят только участники разговора', () => {
  const { E, F, G } = game();
  F.runCommand(0, 'act', ['chat', [1, '', { k: 'coins' }]]);
  for (const q of [2, 3]) {
    const V = F.playerView(q);
    ok(!(V.asks || []).length, 'противник видит просьбы');
    ok(!V.chat.some(m => m.to >= 0 && m.to !== q && m.p !== q), 'противник видит чужую переписку');
    const B = F.botBelief(q);
    ok(
      !(B.asks || []).length && !B.chat.some(m => m.to >= 0 && m.to !== q && m.p !== q),
      'бот-противник видит переписку'
    );
  }
  ok(F.playerView(0).asks.length === 1, 'тот, кто просил, свою просьбу видит');
  ok(E.G.chat.length >= 2, 'в чате нет просьбы и ответа');
});

test('замыслы: бот с союзником-человеком ставит приказы после него', () => {
  const { F, G } = game();
  G.palSeer = null; // Палантир проверяется отдельно
  // игра на одном устройстве — по очереди: бот 1 (союзник человека 0) последний
  const order = F.planOrder();
  eq(order[order.length - 1], 1, 'порядок замыслов ' + order.join(','));
  // сетевая игра — одновременно: бот ждёт, пока человек не готов
  G.online = true;
  G.phase = 'plan';
  G.ready = {};
  ok(F.botWaitsForMates(1), 'бот-союзник должен ждать человека');
  ok(!F.botWaitsForMates(2), 'бот другой команды ждать не должен');
  G.ready[0] = true;
  ok(!F.botWaitsForMates(1), 'человек готов — бот больше не ждёт');
});

test('Палантир: первый на треке ставит приказы последним и видит все приказы противников', () => {
  const { F, G } = game();
  G.online = false;
  F.startPlan();
  const top = G.palSeer;
  ok(top != null, 'первый на Палантире не найден');
  const order = F.planOrder();
  eq(order[order.length - 1], top, 'порядок замыслов ' + order.join(','));
  const foe = order.find(q => !F.allied(q, top));
  const t = G.owner.findIndex(o => o === foe);
  G.orders[t] = { p: foe, k: 'A1' };
  ok(F.playerView(top).orders[t].hid, 'до своей очереди он не должен видеть чужой приказ');
  G.palOpen = true;
  eq(F.playerView(top).orders[t], { p: foe, k: 'A1' }, 'в свою очередь видит чужой приказ');
  ok(
    F.playerView(foe).orders.every(o => !o || o.p === foe || F.allied(o.p, foe) || o.hid),
    'противник видит лишнее'
  );
  ok(F.botBelief(top).orders[t], 'бот-палантир видит приказ противника');
});
test('Палантир: в сетевой игре первый ждёт, пока противники закончат, потом ставит сам', () => {
  const { F, G } = game();
  G.online = true;
  F.startPlan();
  const top = G.palSeer,
    others = F.alivePlayers().filter(q => q !== top);
  const mine = G.owner.findIndex(o => o === top);
  ok(F.setOrder(mine, 'D1', top), 'поставил приказ раньше времени');
  ok(F.planDone(top), 'закончил раньше времени');
  others.forEach(q => F.planDone(q));
  eq([G.phase, G.palOpen], ['plan', true], 'очередь Палантира');
  eq(F.setOrder(mine, 'D1', top), undefined, 'теперь ставить можно');
  F.planDone(top);
  eq(G.phase === 'plan', false, 'после него приказы раскрыты');
});
