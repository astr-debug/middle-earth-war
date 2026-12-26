// Боты играют честно: если в партии поменять только то, чего бот видеть не должен
// (какие карты у соперника на руке и в сбросе, его монеты, приказы до раскрытия,
// карта в бою до вскрытия), решение бота не меняется.
import { test, ok, engine, seedRandom, freezeClock } from './harness.mjs';

const FACTIONS6 = ['Гондор', 'Мордор', 'Рохан', 'Линдон', 'Эребор', 'Ангмар'];

// Моменты партии ботов, когда решает бот (снимки состояния)
function positions(seed, count) {
  const E = engine(),
    F = E.fns;
  seedRandom(seed);
  freezeClock();
  F.newGame(FACTIONS6.slice(0, 4));
  F.botSetup({ 0: 'hard', 1: 'normal', 2: 'easy', 3: 'hard' }, 99, [1, 1, 0, 0]);
  const out = [];
  for (let n = 0; n < 4000 && out.length < count && E.G.phase !== 'over'; n++) {
    const G = E.G;
    if (G.phase === 'plan' && !G.battle) {
      for (const pi of F.alivePlayers()) if (!G.ready[pi]) out.push({ G: clone(G), pi, plan: true });
      for (const pi of F.alivePlayers()) if (!G.ready[pi]) F.botPlan(pi);
      continue;
    }
    const d = F.decider();
    if (d != null && F.isBot(d) && n % 3 === 0) out.push({ G: clone(G), pi: d, plan: false });
    F.botStep();
  }
  return out;
}
const clone = x => JSON.parse(JSON.stringify(x));

// Та же партия, но тайное других игроков (для бота pi) переложено по-другому
function reshuffleSecrets(E, pi) {
  const G = E.G,
    F = E.fns;
  const b = G.battle;
  G.players.forEach((p, q) => {
    if (q === pi) return;
    const pool = p.hand.concat(p.discard);
    let hiddenSide = null;
    if (b && b.card && ['cardA', 'cardD', 'repick'].includes(b.stage))
      for (const s of ['a', 'd'])
        if (b.card[s] && b.card[s].own === q && (s === 'a' ? b.att : b.def) !== pi) hiddenSide = s;
    if (hiddenSide) pool.push(b.card[hiddenSide].i);
    pool.sort(() => Math.random() - 0.5);
    if (hiddenSide) b.card[hiddenSide] = { ...b.card[hiddenSide], i: pool.pop() };
    p.hand = pool.splice(0, p.hand.length);
    p.discard = pool;
    if (!F.allied(q, pi)) p.coins = Math.floor(Math.random() * 10);
  });
  if (G.phase === 'plan')
    G.orders = G.orders.map(o =>
      o && o.p !== pi && !F.allied(o.p, pi) ? (Math.random() < 0.5 ? null : { p: o.p, k: 'S0' }) : o
    );
}

function intent(E, pos) {
  const F = E.fns;
  E.G = clone(pos.G);
  seedRandom(777);
  freezeClock();
  if (pos.plan) return JSON.stringify(F.botDecideFairly(pos.pi, () => F.botPlanOnce(pos.pi), false));
  return JSON.stringify(F.botIntent());
}

test('боты: решение не зависит от чужих карт, сброса, монет и скрытых приказов', () => {
  const E = engine();
  let checked = 0,
    withSecrets = 0;
  for (const seed of [11, 12, 13]) {
    for (const pos of positions(seed, 40)) {
      const a = intent(E, pos);
      E.G = clone(pos.G);
      seedRandom(seed * 31 + checked);
      reshuffleSecrets(E, pos.pi);
      const changed = { G: clone(E.G), pi: pos.pi, plan: pos.plan };
      const b = intent(E, changed);
      ok(
        a === b,
        `бот ${pos.pi} (фаза ${pos.G.phase}${pos.G.battle ? ', бой: ' + pos.G.battle.stage : ''}) решил по-разному: ${a.slice(0, 200)} / ${b.slice(0, 200)}`
      );
      checked++;
      if (JSON.stringify(pos.G.players) !== JSON.stringify(changed.G.players)) withSecrets++;
    }
  }
  ok(
    checked >= 60 && withSecrets >= 30,
    `проверено мало моментов: ${checked}, с изменёнными тайнами ${withSecrets}`
  );
});
