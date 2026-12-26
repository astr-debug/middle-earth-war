// Эталонные партии: партии ботов с одними и теми же случайными числами и случайные бои
// должны давать тот же итог, что записан в golden.json. Так любая перестановка кода,
// которая нечаянно меняет поведение, сразу видна.
// Если правила меняются нарочно: node tests/engine/run.mjs --update-golden
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { test, ok, engine, seedRandom, freezeClock } from './harness.mjs';

const FILE = new URL('./golden.json', import.meta.url);
const UPDATE = process.argv.includes('--update-golden');
const LEVELS = ['easy', 'normal', 'hard', 'normalOld', 'hardOld'];
const digest = x => createHash('sha1').update(JSON.stringify(x)).digest('hex').slice(0, 16);

function botGame(seed) {
  const E = engine(),
    F = E.fns;
  seedRandom(seed);
  freezeClock();
  const pool = Object.keys(E.FACTIONS);
  const pick = [];
  for (let i = 0; i < 5; i++) pick.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  F.newGame(pick);
  const bots = {};
  pick.forEach((_, i) => (bots[i] = LEVELS[(i + seed) % LEVELS.length]));
  F.botSetup(bots, 99, null);
  for (let n = 0; E.G.phase !== 'over' && E.G.round <= 10 && n < 60000; n++) {
    if (E.G.phase === 'plan' && !E.G.battle) {
      for (const pi of F.alivePlayers()) if (!E.G.ready || !E.G.ready[pi]) F.botPlan(pi);
    } else F.botStep();
  }
  const G = E.G;
  if (G.round < 8 && G.phase !== 'over') throw new Error(`партия ${seed} застряла в раунде ${G.round}`);
  return digest({
    log: G.log,
    units: G.units,
    owner: G.owner,
    p: G.players.map(p => [p.coins, p.hand, p.discard, p.alive])
  });
}

// Случайные бои: сила сторон по calcCore
function battleFuzz(seed) {
  const E = engine(),
    F = E.fns;
  const U = ['п', 'к', 'э', 'о'];
  const out = [];
  const Fs = Object.keys(E.FACTIONS);
  for (let k = 0; k < 300; k++) {
    seedRandom(seed * 1000 + k * 7919 + 1);
    const R = n => Math.floor(Math.random() * n);
    const fa = Fs[R(Fs.length)];
    let fd = Fs[R(Fs.length)];
    if (fd === fa) fd = Fs[(Fs.indexOf(fa) + 1) % Fs.length];
    F.newGame([fa, fd]);
    const G = E.G;
    const ta = E.T(E.FACTIONS[fa].home);
    const to = [...E.ADJ[ta]][0];
    G.owner[to] = 1;
    G.units[to] = [...Array(1 + R(3))].map(() => U[R(4)]);
    G.units[ta] = [...Array(1 + R(3))].map(() => U[R(4)]);
    if (Math.random() < 0.3) G.bld[to].fort = true;
    G.orders[ta] = { p: 0, k: 'A1' };
    if (Math.random() < 0.5) G.orders[to] = { p: 1, k: 'D1' };
    for (const p of G.players) {
      p.coins = R(6);
      const h = [0, 1, 2, 3, 4, 5, 6].sort(() => Math.random() - 0.5);
      p.hand = h.slice(0, 4);
      p.discard = h.slice(4);
    }
    F.newBattle(ta, to, 0, 1, [...G.units[ta]], 'A1');
    const b = G.battle;
    Object.assign(b, { stage: 'reveal', golf: {}, disabled: {}, blocked: {}, sup: {}, xsup: {} });
    b.card = { a: { f: fa, i: G.players[0].hand[0], own: 0 }, d: { f: fd, i: G.players[1].hand[0], own: 1 } };
    b.last = { a: Math.random() < 0.2, d: Math.random() < 0.2 };
    b.coinsUsed = { a: R(2), d: R(2) };
    out.push(F.calcCore());
  }
  return digest(out);
}

test('эталон: партии ботов и случайные бои дают прежний итог', () => {
  const now = { games: [1, 2, 3, 4, 5, 6].map(botGame), battles: battleFuzz(7) };
  if (UPDATE || !existsSync(FILE)) {
    writeFileSync(FILE, JSON.stringify(now, null, 2) + '\n');
    return;
  }
  const was = JSON.parse(readFileSync(FILE, 'utf8'));
  ok(now.battles === was.battles, 'изменился подсчёт силы в бою');
  const diff = now.games.map((g, i) => (g === was.games[i] ? null : i + 1)).filter(Boolean);
  ok(!diff.length, 'изменился ход партий ботов №' + diff.join(', '));
});
