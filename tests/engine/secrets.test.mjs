// Что сервер показывает игроку (книга правил, стр. 11): своё — полностью, чужое тайное — нет,
// союзнику — монеты и приказы.
import { test, ok, eq, engine, seedRandom } from './harness.mjs';

function game(teams) {
  const E = engine(),
    F = E.fns;
  seedRandom(5);
  F.newGame(['Гондор', 'Мордор', 'Рохан']);
  if (teams) E.G.team = teams;
  E.G.players.forEach((p, i) => (p.coins = 3 + i));
  E.G.players.forEach(p => {
    p.discard = p.hand.splice(0, 2);
  });
  return { E, F };
}

test('секреты: своя рука, сброс и монеты видны полностью', () => {
  const { E, F } = game();
  const V = F.playerView(0);
  eq(V.players[0].hand, E.G.players[0].hand, 'рука');
  eq(V.players[0].discard, E.G.players[0].discard, 'сброс');
  eq(V.players[0].coins, E.G.players[0].coins, 'монеты');
});
test('секреты: чужие рука, сброс и монеты скрыты, видно только количество карт', () => {
  const { E, F } = game();
  const V = F.playerView(0);
  for (const q of [1, 2]) {
    ok(
      V.players[q].hand.every(i => i === -1) && V.players[q].hand.length === E.G.players[q].hand.length,
      'рука'
    );
    ok(
      V.players[q].discard.every(i => i === -1),
      'сброс'
    );
    eq(V.players[q].coins, null, 'монеты');
  }
});
test('секреты: союзник видит монеты и приказы, но не карты', () => {
  const { E, F } = game([1, 1, 0]);
  E.G.phase = 'plan';
  E.G.orders[0] = { p: 1, k: 'A1' };
  E.G.orders[1] = { p: 2, k: 'D2' };
  const V = F.playerView(0);
  eq(V.players[1].coins, E.G.players[1].coins, 'монеты союзника');
  eq(V.orders[0], { p: 1, k: 'A1' }, 'приказ союзника');
  ok(V.orders[1].hid, 'приказ соперника не скрыт');
  ok(
    V.players[1].hand.every(i => i === -1),
    'карты союзника видны'
  );
});
test('секреты: после раскрытия приказы видны всем', () => {
  const { E, F } = game();
  E.G.phase = 'attack';
  E.G.orders[0] = { p: 2, k: 'D2' };
  eq(F.playerView(0).orders[0], { p: 2, k: 'D2' }, 'приказ');
});
test('секреты: карта соперника в бою скрыта, пока выбирают карты', () => {
  const { E, F } = game();
  E.G.battle = { att: 1, def: 0, stage: 'cardD', card: { a: { f: 'Мордор', i: 3, own: 1 } } };
  ok(F.playerView(0).battle.card.a.hid, 'карта атакующего видна защитнику');
  eq(F.playerView(1).battle.card.a.i, 3, 'своя карта');
  E.G.battle.stage = 'reveal';
  eq(F.playerView(0).battle.card.a.i, 3, 'после вскрытия');
});
test('секреты: следующее событие, чужие ключи и чужие личные сообщения скрыты', () => {
  const { E, F } = game();
  E.G.nextEv = { t: 'e', id: 'X1' };
  E.G.players.forEach((p, i) => (p.tok = 'tok' + i + 'aaaaaaaa'));
  E.G.chat = [
    { p: 1, to: 2, tx: 'тайна' },
    { p: 1, to: -1, tx: 'всем' }
  ];
  const V = F.playerView(0);
  eq(V.nextEv, null, 'следующее событие');
  ok(V.players[1].tok === 'player-1' && V.players[0].tok === 'tok0aaaaaaaa', 'ключи');
  eq(
    V.chat.map(m => m.tx),
    ['всем'],
    'сообщения'
  );
});
test('секреты: догадка бота не совпадает с правдой по тайному, но сохраняет количества', () => {
  const { E, F } = game();
  let differs = 0;
  for (let s = 1; s <= 20; s++) {
    seedRandom(s);
    const B = F.botBelief(0);
    for (const q of [1, 2]) {
      const real = E.G.players[q];
      eq(
        [B.players[q].hand.length, B.players[q].discard.length],
        [real.hand.length, real.discard.length],
        'количества'
      );
      if (JSON.stringify(B.players[q].hand) !== JSON.stringify(real.hand)) differs++;
    }
  }
  ok(differs > 10, 'догадка почти всегда совпадает с правдой');
});
