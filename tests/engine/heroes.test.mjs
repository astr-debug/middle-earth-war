// Свойства героев в подсчёте силы: каждое проверяется на маленьком бое
import { test, eq, ok, engine } from './harness.mjs';

// Бой «атакующий с картой heroA против защитника с картой heroD».
// opts: units — отряды сторон, coins, hands (имена карт на руке), last, fort, order (приказ атаки)
function fight(heroA, heroD, opts = {}) {
  const E = engine(),
    F = E.fns;
  // сначала фракция настоящего героя, потом «простая карта» из другой фракции
  let fa, fd;
  if (heroA === PLAIN) {
    fd = factionOf(E, heroD);
    fa = factionOf(E, heroA, fd);
  } else {
    fa = factionOf(E, heroA);
    fd = factionOf(E, heroD, fa);
  }
  if (heroA === PLAIN) heroA = plainCard(E, fa);
  if (heroD === PLAIN) heroD = plainCard(E, fd);
  F.newGame([fa, fd]);
  const G = E.G;
  const ta = E.T(E.FACTIONS[fa].home);
  const to = [...E.ADJ[ta]].find(t => t !== E.T(E.FACTIONS[fd].home));
  G.owner[to] = 1;
  G.units[to] = opts.dUnits || ['п'];
  G.bld[to] = opts.fort ? { fort: true } : {};
  G.units[ta] = opts.aUnits || ['п', 'к'];
  G.orders[ta] = { p: 0, k: opts.order || 'A1' };
  for (const [pi, names] of [
    [0, opts.aHand || []],
    [1, opts.dHand || []]
  ]) {
    const f = G.players[pi].f;
    G.players[pi].hand = names.map(n => idx(E, f, n));
    G.players[pi].discard = [];
  }
  if (opts.coins) opts.coins.forEach((c, i) => (G.players[i].coins = c));
  if (opts.setup) opts.setup(E, G);
  F.newBattle(ta, to, 0, 1, [...G.units[ta]], opts.order || 'A1');
  const b = G.battle;
  Object.assign(b, {
    stage: 'reveal',
    sup: {},
    xsup: {},
    golf: {},
    blocked: {},
    disabled: opts.disabled || {}
  });
  b.card = { a: { f: fa, i: idx(E, fa, heroA), own: 0 }, d: { f: fd, i: idx(E, fd, heroD), own: 1 } };
  b.last = opts.last || { a: false, d: false };
  b.coinsUsed = { a: 0, d: 0 };
  return {
    E,
    r: F.calcCore(),
    card: (side, name) => E.HEROES[side === 'a' ? fa : fd][idx(E, side === 'a' ? fa : fd, name)]
  };
}
function idx(E, f, name) {
  const i = E.HEROES[f].findIndex(c => c[0] === name);
  if (i < 0) throw new Error(`у фракции ${f} нет героя ${name}`);
  return i;
}
// Фракция героя; для «простой карты» — любая другая фракция
function factionOf(E, hero, not) {
  const plain = f => E.HEROES[f].some(c => !Object.keys(E.fns.fxOf(c[0])).length);
  if (hero === PLAIN) return Object.keys(E.HEROES).find(f => f !== not && plain(f));
  return Object.keys(E.HEROES).find(f => f !== not && E.HEROES[f].some(c => c[0] === hero));
}
// Карта фракции без особого свойства
function plainCard(E, f) {
  const c = E.HEROES[f].find(c => !Object.keys(E.fns.fxOf(c[0])).length && !c[4]);
  return (c || E.HEROES[f].find(c => !Object.keys(E.fns.fxOf(c[0])).length))[0];
}
const PLAIN = '(простая карта)'; // любая карта без особого свойства

test('герои: Имрахиль удваивает приказ атаки', () => {
  const { r } = fight('Имрахиль', PLAIN, { order: 'A1' });
  eq(r.a.order, 2, 'приказ');
});
test('герои: свойство отменённой карты не действует', () => {
  const { r } = fight('Имрахиль', PLAIN, { order: 'A1', disabled: { a: true } });
  eq(r.a.order, 1, 'приказ');
});
test('герои: Галадриэль противника отменяет свойство (Имрахиль)', () => {
  const { r } = fight('Имрахиль', 'Галадриэль', { order: 'A1' });
  eq(r.a.order, 1, 'приказ');
});
test('герои: Мериадок уменьшает силу карты противника на 2', () => {
  const { r, card } = fight('Мериадок', 'Гэндальф');
  eq(r.d.card, Math.max(0, card('d', 'Гэндальф')[1] - 2), 'сила карты защитника');
});
test('герои: сила карты Дрогота — монеты противника', () => {
  const { r } = fight('Дрогот', PLAIN, { coins: [0, 5] });
  eq(r.a.card, 5, 'сила карты');
});
test('герои: Беорн последней картой — +2 к силе и 2 меча', () => {
  const plain = fight('Беорн', PLAIN);
  const last = fight('Беорн', PLAIN, { last: { a: true, d: false } });
  eq(last.r.a.card - plain.r.a.card, 2, 'прибавка к силе');
  eq(last.r.a.sw - plain.r.a.sw, 2, 'прибавка мечей');
});
test('герои: Арвен на руке защитника — +1 к силе карты', () => {
  const without = fight(PLAIN, 'Элронд');
  const withArwen = fight(PLAIN, 'Элронд', { dHand: ['Арвен'] });
  eq(withArwen.r.d.card - without.r.d.card, 1, 'прибавка');
  ok(
    withArwen.r.d.hfx.some(x => x.includes('Арвен')),
    'нет пояснения про Арвен'
  );
});
test('герои: Гилдор на руке атакующего — +1 меч', () => {
  const without = fight('Кирдан', PLAIN);
  const withG = fight('Кирдан', PLAIN, { aHand: ['Гилдор'] });
  eq(withG.r.a.sw - without.r.a.sw, 1, 'прибавка мечей');
});
test('герои: Оин в обороне ослабляет каждый отряд атакующего на 1', () => {
  const { r } = fight(PLAIN, 'Оин', { aUnits: ['п', 'к'] });
  eq(r.a.units, 0 + 1, 'сила войск атакующего (пехота 0, кавалерия 1)');
});
test('герои: Эльрос — +1 к силе карты, пока Нуменор ваш', () => {
  const card = E => E.HEROES['Нуменор'].find(c => c[0] === 'Эльрос Тар-Миньятур')[1];
  const mine = fight(PLAIN, 'Эльрос Тар-Миньятур');
  eq(mine.r.d.card, card(mine.E) + 1, 'Нуменор у защитника');
  const lost = fight(PLAIN, 'Эльрос Тар-Миньятур', { setup: (E, G) => (G.owner[E.T('Нуменор')] = 0) });
  eq(lost.r.d.card, card(lost.E), 'Нуменор у противника');
});
test('герои: Кирьятур — мечи и щиты по силе своего приказа', () => {
  const { r, card } = fight('Кирьятур', PLAIN, { order: 'A1' });
  eq(r.a.sw, card('a', 'Кирьятур')[2] + r.a.order, 'мечи');
  eq(r.a.sh, card('a', 'Кирьятур')[3] + r.a.order, 'щиты');
  ok(r.a.order > 0, 'приказ должен давать силу');
});
test('герои: Тар-Альдарион — +1 за каждый свой пеший отряд', () => {
  const plain = fight('Ар-Фаразон Золотой', PLAIN, { aUnits: ['п', 'п', 'к'] });
  const ta = fight('Тар-Альдарион', PLAIN, { aUnits: ['п', 'п', 'к'] });
  eq(ta.r.a.extra - plain.r.a.extra, 2, 'прибавка');
});
test('герои: Амандиль на руке — поддержка из Нуменора при обороне, не больше 3', () => {
  const setup = (E, G) => {
    const n = E.T('Нуменор');
    G.owner[n] = 1;
    G.units[n] = ['к', 'к', 'п'];
  };
  const without = fight(PLAIN, 'Тар-Минастир', { setup });
  const withA = fight(PLAIN, 'Тар-Минастир', { setup, dHand: ['Амандиль'] });
  eq(withA.r.d.support - without.r.d.support, 3, 'поддержка (5 по отрядам, но не больше 3)');
  ok(
    withA.r.d.hfx.some(x => x.includes('Амандиль')),
    'нет пояснения про Амандиля'
  );
});
test('герои: Король-чародей забирает щиты противника себе в мечи', () => {
  const base = fight(PLAIN, 'Боромир');
  const kc = fight('Король чародей', 'Боромир');
  eq(kc.r.d.sh, 0, 'щиты защитника');
  ok(kc.r.a.sw >= base.r.d.sh, 'мечи атакующего не выросли на щиты защитника');
});
test('герои: Гиль-галад поднимает силу карты до силы карты противника', () => {
  const { r } = fight('Гиль-галад', 'Гэндальф');
  ok(r.a.card >= r.d.card, `сила ${r.a.card} меньше ${r.d.card}`);
});
test('герои: Бурдур удваивает карту, если у защитника нет приказа защиты', () => {
  const { r, card } = fight('Бурдур', PLAIN);
  eq(r.a.card, card('a', 'Бурдур')[1] * 2, 'сила карты');
});
test('герои: Бурдур при атаке без приказа защиты получает ещё 1 меч', () => {
  const { r, card } = fight('Бурдур', PLAIN);
  eq(r.a.sw, card('a', 'Бурдур')[2] + 1, 'мечи');
});
test('герои: Болг — знаков меча столько, какая сила напечатана на карте противника', () => {
  const { r, card } = fight('Болг', 'Мериадок');
  eq(r.a.sw, card('a', 'Болг')[2] + card('d', 'Мериадок')[1], 'мечи');
});
test('герои: Саруман — сила выбранного отряда у него; победил — отряд переходит к нему', () => {
  const { E } = fight('Саруман', PLAIN, { aUnits: ['к', 'к'], dUnits: ['к'] });
  const G = E.G,
    b = G.battle,
    to = b.to;
  b.sarUnit = { side: 'a', idx: 0, u: 'к' };
  const r = E.fns.calcCore();
  eq([r.a.units, r.d.units], [6, 0], 'сила войск');
  G.arrived = Array(E.N).fill(0); // в настоящей игре заводится фазой атак
  E.fns.battleResolve();
  eq([G.owner[to], [...G.units[to]].sort().join('')], [0, 'ккк'], 'кто владеет и чьи отряды');
});
test('герои: Саруман победил, но лимит отрядов этого вида исчерпан — отряд остаётся у противника', () => {
  const { E } = fight('Саруман', PLAIN, { aUnits: ['к', 'к'], dUnits: ['э'] });
  const G = E.G,
    b = G.battle,
    to = b.to;
  const mine = G.owner.findIndex((o, t) => o < 0 && t !== to && t !== b.from);
  G.owner[mine] = 0;
  G.units[mine] = ['э']; // у Сарумана уже есть страж (лимит 1)
  b.sarUnit = { side: 'a', idx: 0, u: 'э' };
  G.arrived = Array(E.N).fill(0);
  E.fns.battleResolve();
  eq(G.units[to].includes('э'), false, 'страж не перешёл');
});
test('герои: Саруман проиграл — отряд остаётся у противника', () => {
  const { E } = fight('Саруман', PLAIN, { aUnits: ['п'], dUnits: ['к', 'э'] });
  const G = E.G,
    b = G.battle,
    to = b.to;
  b.sarUnit = { side: 'a', idx: 0, u: 'к' };
  E.fns.battleResolve();
  while (G.battle && G.battle.stage === 'kill') E.fns.killAnswer([...Array(G.battle.ask.n).keys()]);
  eq([G.owner[to], [...G.units[to]].sort().join('')], [1, 'кэ'], 'защитник сохранил отряды');
});
test('герои: Сирен — игрок сам выбирает отряд противника', () => {
  const { E } = fight('Сирен', PLAIN, { dUnits: ['п', 'к'] });
  const b = E.G.battle;
  b.stage = 'choice';
  b.ask = { side: 'a', kind: 'siren' };
  E.fns.answer(0);
  eq([b.sirenUnit.idx, b.sirenUnit.u], [0, 'п'], 'выбран отряд');
});
test('герои: Тауриэль — проигравший сам выбирает, какой погибший отряд восстановить', () => {
  const { E } = fight('Болг', 'Тауриэль', { aUnits: ['к', 'к', 'к'], dUnits: ['п', 'к'] });
  const F = E.fns,
    G = E.G;
  G.arrived = Array(E.N).fill(0); // в настоящей игре заводится фазой атак
  F.battleResolve();
  eq(G.battle.stage, 'kill', 'сначала выбор погибших');
  F.killAnswer([0, 1]);
  eq([G.battle.stage, G.battle.ask.opts.join('')], ['restore', 'пк'], 'вопрос Тауриэли');
  F.restoreAnswer('к');
  eq(G.battle.surv.join(''), 'к', 'восстановлена кавалерия');
});
test('герои: Элендиль — мечи по своим отрядам, щиты по отрядам противника', () => {
  const { r, card } = fight('Элендиль', PLAIN, { aUnits: ['п', 'п', 'к'], dUnits: ['п', 'к'] });
  eq(r.a.sw, card('a', 'Элендиль')[2] + 3, 'мечи');
  eq(r.a.sh, card('a', 'Элендиль')[3] + 2, 'щиты');
});
test('герои: Тар-Палантир — противник теряет силу войск за пройденные деления трека (включая текущее)', () => {
  const E0 = fight(PLAIN, 'Тар-Палантир', { aUnits: ['к', 'к'] });
  const G = E0.E.G;
  const k = G.players.length - G.palantir.indexOf(1);
  eq(E0.r.a.units, Math.max(0, 4 - k), 'сила войск атакующего');
});

test('бой: в журнале видно, кто кого поддержал, и из чего сложилась сила', () => {
  const { E } = fight(PLAIN, PLAIN);
  const F = E.fns,
    G = E.G,
    b = G.battle;
  const n = [...E.ADJ[b.to]].find(t => t !== b.from && G.owner[t] < 0);
  G.orders = G.orders || Array(E.N).fill(null);
  G.orders[n] = { p: 0, k: 'S0' };
  G.owner[n] = 0;
  G.units[n] = ['п'];
  b.supQ = [n];
  F.supportChoose('a');
  ok(
    b.notes.some(x => x.includes('поддерживает')),
    'нет записи о поддержке'
  );
  const r = F.battleCalc();
  const line = F.sideSum(r.a, b.att);
  ok(line.includes('поддержка 1') && line.includes(String(r.a.total)), 'строка силы: ' + line);
});
