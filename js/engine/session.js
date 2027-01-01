// =====================================================================
// Правила ведения партии: пауза, таймер хода, пропуск хода.
// Их выполняет тот, кто ведёт партию: браузер в игре на одном устройстве
// и с ботами, сервер — в сетевой игре.
// =====================================================================

// ----- пауза: снять её может только тот, кто поставил -----
// Наблюдатель (игра одних ботов) ставит паузу под особым номером WATCHER.
const WATCHER = -1;
// Кто поставил паузу — для текста
function pauseWho(pi) {
  if (pi === WATCHER) return 'Наблюдатель';
  const p = P(pi);
  return p.f + (p.name ? ' (' + p.name + ')' : '');
}
function pauseSet(pi) {
  if (!G || G.phase === 'over') return 'Игра закончена';
  if (pi == null || (pi !== WATCHER && !P(pi))) return 'Пауза доступна только игрокам';
  if (G.paused) return 'Игра уже на паузе';
  G.paused = { pi, left: G.tdl ? Math.max(0, G.tdl - Date.now()) : null };
  log(`${pauseWho(pi)} поставил игру на паузу.`);
  return null;
}
function pauseOff(pi) {
  if (!G || !G.paused) return null;
  if (pi !== G.paused.pi) return 'Снять паузу может только ' + pauseWho(G.paused.pi);
  const l = G.paused.left;
  G.paused = null;
  if (l != null && G.tkey) G.tdl = Date.now() + l;
  log(`${pauseWho(pi)}: пауза снята.`);
  return null;
}

// Карты руки по убыванию силы (скрытые карты соперника, -1, пропускаются)
function byStr(f, L) {
  const H = HEROES[f];
  return L.filter(i => H[i]).sort((a, b) => H[b][1] - H[a][1] || a - b);
}

// ----- таймер хода -----
const TURN_DEFAULT_SEC = 120;
function turnSec() {
  return G && G.turnSec != null ? G.turnSec : TURN_DEFAULT_SEC;
}
function setTurnSecRule(v) {
  G.turnSec = Math.max(0, +v || 0);
  G.tkey = null;
  G.tdl = null;
}
// Ключ текущего ожидания: пока он не меняется, тикает один и тот же таймер
function tmKey() {
  if (!G || G.phase === 'over' || (G.gate && !G.online)) return null;
  const b = G.battle;
  if (simul() && !b && G.phase === 'plan') return 'S|' + G.phase + '|' + G.round + (G.palOpen ? '|pal' : '');
  const d = decider();
  if (d == null || !P(d) || !P(d).alive) return null;
  if (isBot(d)) return null;
  if (b && !['support', 'cardA', 'cardD', 'repick'].includes(b.stage)) return null;
  const stage = b
    ? (b.id || 'b') + '|' + b.stage + '|' + (b.ask ? b.ask.kind : '') + '|' + (b.supQ ? b.supQ.length : '')
    : '';
  return [G.phase, G.round, d, G.idx, stage].join('|');
}
// Время вышло: засчитывается только то, что игрок успел; дальше как будто нажата «Готово»
function timeoutAct() {
  const b = G.battle;
  if (simul() && !b && G.phase === 'plan') {
    // первый на Палантире, который ещё не видел приказов, получает своё время после противников
    const left = alivePlayers().filter(q => !G.ready[q] && !palWaits(q));
    log('Время вышло: ' + left.map(q => P(q).f).join(', ') + ' — ход завершён автоматически.');
    left.forEach(q => {
      if (G.phase === 'plan') planDone(q);
      else if (G.phase === 'build') buildDone(q);
    });
    return;
  }
  const d = decider();
  if (d == null) return;
  const nm = P(d).f;
  if (b) {
    if (b.stage === 'support' && b.supQ.length) {
      log(`${nm}: время вышло — без поддержки.`);
      supportChoose(null);
    } else if (['cardA', 'cardD', 'repick'].includes(b.stage)) {
      const p = P(d);
      const L = byStr(p.f, p.hand).filter(i => !evCardBanned(d, i));
      if (L.length) {
        log(`${nm}: время вышло — сыграна первая карта на руке («${HEROES[p.f][L[0]][0]}»).`);
        pickCard(L[0]);
      }
    }
    return;
  }
  if (G.phase === 'event') {
    log(`${nm}: время вышло.`);
    evAuto(false);
  } else if (G.phase === 'plan') {
    log(`${nm}: время вышло — приказы приняты как есть.`);
    planDone(d);
  } else if (G.phase === 'palantir') {
    startAttacks(); // партия, начатая до нового правила Палантира (раньше была отдельная фаза замены приказа)
  } else if (G.phase === 'build') {
    log(`${nm}: время вышло — владычество закончено.`);
    buildDone(d);
  } else if (G.phase === 'attack') timeoutAttack(nm);
}
function timeoutAttack(nm) {
  let t = G.sel && G.sel.from;
  if (t == null) {
    for (let i = 0; i < N; i++) {
      const o = G.orders[i];
      if (o && o.p === G.cur && ORD[o.k].t === 'A') {
        t = i;
        break;
      }
    }
  }
  if (t == null) return;
  G.sel = { stage: 'to', from: t, k: G.orders[t].k, take: [] };
  log(`${nm}: время вышло — ход пропущен.`);
  attackCancelOrder();
}
// Один шаг таймера; now — текущее время. Возвращает true, если состояние изменилось.
function turnTimerTick(now) {
  if (!G || G.paused) return false;
  const k = turnSec() ? tmKey() : null;
  if (!k) {
    if (!G.tkey && !G.tdl) return false;
    G.tkey = null;
    G.tdl = null;
    return true;
  }
  if (G.tkey !== k) {
    G.tkey = k;
    G.tdl = now + turnSec() * 1000;
    return true;
  }
  if (now <= G.tdl) return false;
  G.tkey = null;
  G.tdl = null;
  timeoutAct();
  return true;
}

// ----- игрок не на связи: его ход пропускается -----
function skipFor(pi) {
  const p = P(pi),
    b = G.battle;
  G.gate = null;
  log(`${p.f} не на связи больше минуты — ход пропущен.`);
  if (b) return skipBattleStep(b);
  if (G.phase === 'palantir')
    startAttacks(); // партия, начатая до нового правила Палантира
  else if (G.phase === 'event') evAuto(false);
  else if (G.phase === 'attack') skipAttacks(pi);
  else if (G.phase === 'build') buildDone(pi);
}
function skipBattleStep(b) {
  if (b.stage === 'support') supportChoose(null);
  else if (b.stage === 'cardA' || b.stage === 'cardD' || b.stage === 'repick') {
    const who = b.stage === 'cardA' ? b.att : b.stage === 'cardD' ? b.def : bp(b.repickSide);
    const h = P(who).hand;
    const i = h.slice().sort((x, y) => HEROES[P(who).f][x][1] - HEROES[P(who).f][y][1])[0];
    pickCard(i);
  } else if (b.stage === 'choice') answer(null);
  else if (b.stage === 'kill') killAnswer([...Array(b.ask.n).keys()]);
  else if (b.stage === 'restore') restoreAnswer(b.ask.opts[0]);
  else if (b.stage === 'retreat') retreatAnswer(b.ask.opts[0]);
  else if (b.stage === 'post') postAnswer(null);
  else if (b.stage === 'reveal') battleResolve();
}
function skipAttacks(pi) {
  for (let t = 0; t < N; t++) {
    const o = G.orders[t];
    if (o && o.p === pi && ORD[o.k].t === 'A') G.orders[t] = null;
    if (o && o.p === pi && ORD[o.k].t === 'D') {
      G.thrKeep = G.thrKeep || {};
      G.thrKeep[t] = true;
    }
  }
  G.cur = pi;
  G.sel = null;
  afterAttackStep();
}
// Кто сейчас должен действовать в последовательных шагах (для пропуска хода)
function actorNow() {
  if (!G || G.phase === 'over') return null;
  if (G.gate) return G.gate.pi;
  if (G.battle) return G.battle.stage === 'reveal' ? G.battle.att : G.cur;
  if (G.phase === 'palantir' || G.phase === 'attack' || G.phase === 'event') return G.cur;
  return null;
}

// ----- поддержка: заранее выбранные решения игрока -----
// picks: {территория: 'a' | 'd' | null}; применяются по очереди, пока очередь поддержки дошла до них
function applySupPre() {
  const b = G && G.battle;
  let g = 0;
  while (
    b &&
    G.battle === b &&
    b.stage === 'support' &&
    b.supQ.length &&
    b.supPre &&
    b.supQ[0] in b.supPre &&
    g++ < 20
  )
    supportChoose(b.supPre[b.supQ[0]]);
}
function supportPreset(pi, picks) {
  const b = G.battle;
  if (!b || b.stage !== 'support') return 'Сейчас не время поддержки';
  b.supPre = b.supPre || {};
  for (const [t, side] of Object.entries(picks || {})) {
    const od = G.orders[t];
    if (!od || od.p !== pi || !b.supQ.includes(+t)) continue;
    b.supPre[t] = side === 'a' || side === 'd' ? side : null;
  }
  applySupPre();
  return null;
}
// Ответ на предложение поддержки от бота
function supOfferAnswer(yes) {
  const b = G && G.battle,
    o = b && b.supOffer;
  if (!o) return null;
  b.supOffer = null;
  supportChoose(yes ? o.side : null);
  return null;
}
// Кольцо: первый на треке Кольца добавляет +1 в одном бою за фазу приказов
function ringHolder() {
  return G.ring.find(i => P(i).alive);
}
function canUseRing(pi) {
  const b = G.battle;
  if (!b || b.stage !== 'reveal' || G.ringUsed || b.ring) return false;
  const rt = ringHolder();
  return rt === pi && (rt === b.att || rt === b.def);
}
function useRing(pi) {
  if (!canUseRing(pi)) return 'Кольцо сейчас использовать нельзя';
  G.battle.ring = pi === G.battle.att ? 'a' : 'd';
  return null;
}
// Поход: вернуться к выбору цели и отметить, какие отряды идут
function attackBack() {
  if (G.sel) G.sel.stage = 'to';
}
function attackSetTake(i, v) {
  if (G.sel && Array.isArray(G.sel.take) && i >= 0 && i < G.sel.take.length) G.sel.take[i] = !!v;
}
// Событие: пропустить свой шаг
function evSkip() {
  if (G.evq && G.evq.length) G.evq.shift();
  evNext();
}

// ----- начало сетевой партии -----
// Родовая земля фракции
const homeT = f => T(FACTIONS[f].home);
// случайные фракции: заменить «?» на свободные фракции
function resolveRandom(fs, off) {
  const taken = new Set(fs.filter(f => f !== '?'));
  const free = Object.keys(FACTIONS)
    .filter(f => !taken.has(f) && !(off || []).includes(homeT(f)))
    .sort(() => Math.random() - 0.5);
  return fs.map(f => (f === '?' ? free.shift() : f));
}
// «Карта вокруг фракций»: земли не дальше steps шагов от столиц плюс кратчайшие пути,
// соединяющие все столицы между собой (чтобы фракции могли дойти друг до друга).
// Возвращает список выключенных территорий.
function mapAroundHomes(fs, steps) {
  const on = homesArea(
    fs.map(homeT).filter(t => t >= 0),
    steps
  );
  return [...Array(N).keys()].filter(t => !on.has(t));
}
function homesArea(homes, steps) {
  const r = Math.max(0, steps | 0);
  const on = new Set();
  for (const h of homes) bfsDist([h]).forEach((d, t) => d <= r && on.add(t));
  linkHomes(homes, on);
  return on;
}
// Расстояния от набора территорий до всех остальных (и откуда пришли — для восстановления пути)
function bfsDist(from) {
  const dist = Array(N).fill(Infinity);
  from.forEach(t => (dist[t] = 0));
  const q = [...from];
  for (let i = 0; i < q.length; i++)
    for (const n of ADJ0[q[i]])
      if (dist[n] === Infinity) {
        dist[n] = dist[q[i]] + 1;
        q.push(n);
      }
  return dist;
}
// Соединить столицы кратчайшими путями: от уже соединённой части — к ближайшей ещё не соединённой столице
function linkHomes(homes, on) {
  if (homes.length < 2) return;
  const tree = new Set([homes[0]]);
  homes.forEach(h => on.add(h));
  let left = homes.slice(1);
  while (left.length) {
    const prev = Array(N).fill(-1),
      seen = new Set(tree),
      q = [...tree];
    let hit = -1;
    for (let i = 0; i < q.length && hit < 0; i++)
      for (const n of ADJ0[q[i]])
        if (!seen.has(n)) {
          seen.add(n);
          prev[n] = q[i];
          if (left.includes(n)) {
            hit = n;
            break;
          }
          q.push(n);
        }
    if (hit < 0) return; // недостижимо (острова без перехода) — оставляем как есть
    for (let t = hit; t >= 0 && !tree.has(t); t = prev[t]) {
      tree.add(t);
      on.add(t);
    }
    // всё, что уже включено и связано с деревом, тоже считаем деревом — пути короче
    for (const t of on) if ([...ADJ0[t]].some(n => tree.has(n))) tree.add(t);
    left = left.filter(h => !tree.has(h));
  }
}
// Связаны ли все столицы через включённые земли
function homesLinked(homes, on) {
  if (homes.length < 2) return true;
  const seen = new Set([homes[0]]),
    q = [homes[0]];
  while (q.length)
    for (const n of ADJ0[q.pop()])
      if (on(n) && !seen.has(n)) {
        seen.add(n);
        q.push(n);
      }
  return homes.every(h => seen.has(h));
}
// lobby: {players: [{tok, name, f, t, bot}], off: [территории вне карты], auto: шагов вокруг столиц или null,
//        roundWin: победа по раундам}
function startLobbyGame(lobby) {
  const L = lobby,
    auto = L.auto == null ? null : L.auto | 0;
  const fs = resolveRandom(
    L.players.map(p => p.f),
    auto != null ? [] : L.off || []
  );
  newGame(fs, auto != null ? mapAroundHomes(fs, auto) : L.off || []);
  L.players.forEach((p, i) => {
    G.players[i].tok = p.tok;
    G.players[i].name = p.name;
  });
  if (L.players.some(p => p.t)) {
    G.team = L.players.map(p => p.t || 0);
    const T = {};
    G.team.forEach((t, i) => {
      if (t) (T[t] = T[t] || []).push(P(i).f);
    });
    for (const t of Object.keys(T)) log(`${teamName(+t)}: ${T[t].join(', ')}.`);
  }
  const bots = {};
  L.players.forEach((p, i) => {
    if (p.bot) bots[i] = p.bot;
  });
  if (Object.keys(bots).length) botSetup(bots, -1, null);
  G.online = true;
  G.gid = Math.random().toString(36).slice(2, 9);
  setRoundWin(!!L.roundWin);
  startPlan();
  G.gate = null;
  G.v = 1;
}

// ----- старые сохранения и игра на одном устройстве -----
// Сохранение из старой версии: событие или реликвия, которых больше нет, убираются
function fixOldState() {
  if (!G) return;
  if (G.relic != null && !RELICS[G.relic]) G.relic = null;
  if (G.event && !EVMAP[G.event]) G.event = null;
  if (
    G.nextEv &&
    ((G.nextEv.t === 'r' && !RELICS[G.nextEv.i]) || (G.nextEv.t === 'e' && !EVMAP[G.nextEv.id]))
  )
    G.nextEv = null;
}
// Экран «передайте устройство» не нужен, когда ходят только боты и один человек
function clearSoloGate() {
  if (G && G.solo && G.gate) G.gate = null;
}
