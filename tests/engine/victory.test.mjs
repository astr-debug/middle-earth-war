// Победа по раундам
import { test, eq, ok, engine, seedRandom, freezeClock } from './harness.mjs';

function game(fs = ['Гондор', 'Рохан', 'Мордор']) {
  const E = engine(),
    F = E.fns;
  seedRandom(3);
  freezeClock();
  F.newGame(fs);
  return { E, F, G: E.G };
}
// Отдать фракции pi n пустых ничьих территорий
function give(E, pi, n, units = []) {
  const G = E.G;
  for (let t = 0; t < E.N && n > 0; t++)
    if (G.owner[t] < 0) {
      G.owner[t] = pi;
      G.units[t] = [...units];
      n--;
    }
}

test('победа по раундам: выключена — после 30 раундов игра идёт дальше', () => {
  const { F, G } = game();
  G.round = 30;
  eq(F.checkRoundWin(), false, 'победа без включённого правила');
});
test('победа по раундам: до 30-го раунда не срабатывает, после — побеждает тот, у кого больше территорий', () => {
  const { E, F, G } = game();
  F.setRoundWin(true);
  give(E, 1, 2);
  G.round = 29;
  eq(F.checkRoundWin(), false, 'сработала раньше времени');
  G.round = 30;
  eq([F.checkRoundWin(), G.phase, G.winner, G.winBy], [true, 'over', 1, 'rounds'], 'итог');
});
test('победа по раундам: при равных территориях решают войска, затем деньги', () => {
  const { E, F, G } = game();
  F.setRoundWin(true);
  G.round = 30;
  give(E, 0, 1, ['п']);
  give(E, 2, 1, ['п']); // у Гондора и Мордора по 2 территории и по 2 отряда
  G.players.forEach(p => (p.coins = 3));
  G.players[2].coins = 5;
  F.checkRoundWin();
  eq(G.winner, 2, 'при равных войсках — у кого больше денег');
});
test('победа по раундам: всё поровну — игра продолжается до перевеса', () => {
  const { E, F, G } = game(['Гондор', 'Мордор']);
  F.setRoundWin(true);
  G.round = 30;
  G.players.forEach(p => (p.coins = 3));
  eq(F.checkRoundWin(), false, 'при полном равенстве игра закончилась');
  ok(
    G.log.some(l => l.includes('игра продолжается')),
    'в журнале нет записи о продолжении'
  );
  G.round = 31;
  G.players[0].coins = 4;
  eq([F.checkRoundWin(), G.winner], [true, 0], 'перевес появился — победа');
});
test('победа по раундам: в командной игре побеждает команда лидера', () => {
  const { E, F, G } = game(['Гондор', 'Рохан', 'Мордор', 'Харадрим']);
  G.team = [1, 1, 2, 2];
  F.setRoundWin(true);
  G.round = 30;
  give(E, 1, 3);
  F.checkRoundWin();
  eq([G.winner, G.winTeam], [1, 1], 'победитель и команда');
});
