// Победа по раундам (хост включает её до начала игры).
// После ROUND_WIN_AT раундов побеждает фракция, у которой больше:
//   1) захваченных территорий, 2) войск на поле, 3) денег в казне — по порядку.
// Если у лучших всё поровну, игра продолжается и проверка повторяется после каждого раунда.
const ROUND_WIN_AT = 30;

function setRoundWin(on) {
  G.roundWin = on ? ROUND_WIN_AT : null;
}

// Сколько отрядов у фракции на поле
function unitsOnField(pi) {
  let n = 0;
  for (let t = 0; t < N; t++) if (G.owner[t] === pi) n += G.units[t].length;
  return n;
}

// Счёт фракции для победы по раундам: [территории, войска, монеты]
function roundScore(pi) {
  return [terrCount(pi), unitsOnField(pi), P(pi).coins];
}

// Сравнение счёта: >0 — у a перевес, <0 — у b, 0 — всё поровну
function cmpScore(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

// Конец раунда: если время вышло — ищем победителя. true — игра закончена
function checkRoundWin() {
  if (!G.roundWin || G.round < G.roundWin || G.phase === 'over') return false;
  const list = alivePlayers()
    .map(pi => ({ pi, s: roundScore(pi) }))
    .sort((x, y) => cmpScore(y.s, x.s));
  log(
    `Раунд ${G.round} окончен — счёт (территории / войска / монеты): ` +
      list.map(x => `${P(x.pi).f} ${x.s.join(' / ')}`).join('; ') +
      '.'
  );
  const [best, next] = list;
  if (next && cmpScore(best.s, next.s) === 0) {
    const tied = list.filter(x => cmpScore(x.s, best.s) === 0).map(x => P(x.pi).f);
    log(`Равенство у ${tied.join(' и ')} по всем трём приоритетам — игра продолжается.`);
    return false;
  }
  // в командной игре вместе с победителем побеждает его команда (победитель — первым в списке)
  const team = alivePlayers().filter(pi => pi !== best.pi && allied(pi, best.pi));
  G.winBy = 'rounds';
  declareWin([best.pi, ...team], `побеждает по итогам ${G.round} раундов`);
  return true;
}
