// Командный чат с ботом-союзником: просьбы игрока, ответы бота и его план на раунд.
// Игрок выбирает в чате фракцию-бота своей команды и одну из готовых просьб.
// Просьбы хранятся в G.asks (их видят только тот, кто попросил, и сам бот — см. secrets.js)
// и действуют до конца раунда, в котором бот их выполнил.

const ASK_KINDS = {
  attack: 'Атакуй',
  support: 'Поддержи меня в',
  defend: 'Защищай',
  spare: 'Не нападай на',
  coins: 'Копи монеты'
};
// Просьбы, которые меняют приказы: выполняются в фазе замыслов
const ASK_ORDERS = new Set(['attack', 'support', 'defend']);

// Текст просьбы для чата: «Атакуй «Харад»»
function askText(a) {
  if (a.k === 'spare') return `${ASK_KINDS.spare} ${P(a.f).f}`;
  if (a.k === 'coins') return ASK_KINDS.coins;
  return `${ASK_KINDS[a.k]} «${D.names[a.t]}»`;
}

// Свои территории бота с войсками, соседние с t
function askNearMine(bot, t) {
  return [...ADJ[t]].filter(n => G.owner[n] === bot && G.units[n].length);
}

// Можно ли выполнить просьбу; вернёт текст отказа или null
function askProblem(bot, a) {
  if (a.k === 'coins') return null;
  if (a.k === 'spare')
    return a.f >= 0 && a.f !== bot && P(a.f) && P(a.f).alive ? null : 'не понял, о ком речь';
  if (!(a.t >= 0 && a.t < N) || isOff(a.t)) return 'такой территории нет в этой партии';
  if (a.k === 'defend') return G.owner[a.t] === bot ? null : `«${D.names[a.t]}» не моя`;
  if (a.k === 'attack' && allied(bot, G.owner[a.t])) return `«${D.names[a.t]}» — наша территория`;
  return askNearMine(bot, a.t).length ? null : `рядом с «${D.names[a.t]}» нет моих войск`;
}

function askReply(bot, to, tx) {
  G.chat = G.chat || [];
  G.chat.push({ p: bot, to, tx });
}

// Игрок pi просит бота bot. Возвращает текст ошибки для игрока или null.
function askBot(pi, bot, a) {
  if (!isBot(bot) || bot === pi || !allied(pi, bot) || !P(bot).alive)
    return 'Просить можно только бота из своей команды';
  if (!ASK_KINDS[a.k]) return 'Неизвестная просьба';
  const ask = { bot, from: pi, k: a.k, t: a.t, f: a.f, round: G.round };
  const bad = askProblem(bot, ask);
  if (bad) {
    askReply(bot, pi, `Не могу: ${bad}.`);
    return null;
  }
  G.asks = (G.asks || []).filter(x => !(x.bot === bot && x.k === a.k));
  G.asks.push(ask);
  const now = G.phase === 'plan' && ASK_ORDERS.has(a.k);
  if (now) askApplyOrders(bot);
  const later = ASK_ORDERS.has(a.k) && !now ? ' Приказы уже раскрыты — сделаю в следующем раунде.' : '';
  askReply(bot, pi, `Хорошо: ${askText(ask).toLowerCase()}.${later}`);
  return null;
}

// Обычное сообщение боту-союзнику: бот понимает только просьбы из списка
function askFreeText(pi, bot) {
  if (isBot(bot) && bot !== pi && allied(pi, bot) && P(bot).alive)
    askReply(bot, pi, 'Я понимаю только просьбы из списка под чатом.');
  return null;
}
function asksFor(bot) {
  return (G.asks || []).filter(a => a.bot === bot);
}
function askSpares(bot, foe) {
  return asksFor(bot).some(a => a.k === 'spare' && a.f === foe);
}
function askSavesCoins(bot) {
  return asksFor(bot).some(a => a.k === 'coins');
}

// Свободный приказ нужного вида; если все заняты — забираем у самого «лишнего» приказа этого вида
function askFreeKey(bot, type, keep) {
  const keys = Object.keys(ORD).filter(k => ORD[k].t === type && !evOrdBanned(k));
  const used = usedOrders(bot);
  const free = keys.find(k => !used.has(k));
  if (free) return free;
  const t = G.orders.findIndex((o, n) => o && o.p === bot && ORD[o.k].t === type && !keep.has(n));
  if (t < 0) return null;
  const k = G.orders[t].k;
  botCmd('setOrder', t, null, bot, true);
  return k;
}

// Поставить приказ нужного вида на территорию t (вместо прежнего)
function askSetOrder(bot, t, type, keep) {
  if (G.orders[t] && G.orders[t].p === bot && ORD[G.orders[t].k].t === type) {
    keep.add(t);
    return true;
  }
  botCmd('setOrder', t, null, bot, true);
  const k = askFreeKey(bot, type, keep);
  if (!k) return false;
  botCmd('setOrder', t, k, bot, true);
  keep.add(t);
  return true;
}

// Лучшая своя территория рядом с t: самая сильная, не занятая другой просьбой
function askBestFrom(bot, t, keep) {
  return askNearMine(bot, t)
    .filter(n => !keep.has(n))
    .sort((x, y) => strength(G.units[y], false) - strength(G.units[x], false))[0];
}

// Подогнать приказы бота под просьбы этого раунда. Бот мог уже расставить приказы —
// тогда он на время «не готов», меняет их и снова готов.
function askApplyOrders(bot) {
  if (G.phase !== 'plan') return;
  const was = G.ready && G.ready[bot];
  if (was) G.ready[bot] = false;
  const keep = new Set();
  for (const a of asksFor(bot)) {
    if (!ASK_ORDERS.has(a.k) || askProblem(bot, a)) continue;
    if (a.k === 'defend') askSetOrder(bot, a.t, 'D', keep);
    else {
      const from = askBestFrom(bot, a.t, keep);
      if (from != null) askSetOrder(bot, from, a.k === 'attack' ? 'A' : 'S', keep);
    }
    a.done = G.round;
  }
  if (was) G.ready[bot] = true;
}

// Новый раунд: выполненные просьбы забываются, невыполненные (заданные после раскрытия) остаются
function asksNewRound() {
  if (!G.asks) return;
  G.asks = G.asks.filter(a => a.done == null && a.round >= G.round - 1);
}

// План бота на раунд — личным сообщением союзникам-людям (после того как бот расставил приказы)
function botTellPlan(bot) {
  const mates = G.players
    .map((_, i) => i)
    .filter(i => i !== bot && allied(bot, i) && !isBot(i) && P(i).alive);
  if (!mates.length || !teamOf(bot)) return;
  const parts = [];
  G.orders.forEach((o, t) => {
    if (!o || o.p !== bot) return;
    const type = ORD[o.k].t;
    if (type === 'A') parts.push(`поход из «${D.names[t]}»`);
    else if (type === 'S') parts.push(`поддержка в «${D.names[t]}»`);
  });
  if (!parts.length) return;
  for (const m of mates) botCmd('botSay', bot, m, `Мой план: ${parts.join(', ')}.`);
}

// ---------- очерёдность замыслов в команде ----------
// Бот, у которого в команде есть живой человек, ставит приказы после него: он видит приказы
// союзника и подстраивается под них (поддерживает его атаки, не дублирует цели).
function botHasHumanMate(pi) {
  return G.players.some((p, i) => i !== pi && p.alive && !isBot(i) && allied(pi, i));
}
// В одновременных замыслах (сетевая игра): ждать, пока союзники-люди не будут готовы
function botWaitsForMates(pi) {
  // первый на треке Палантира ждёт приказов противников; союзника, который сам так ждёт, не ждём
  if (palWaits(pi)) return G.phase === 'plan';
  return (
    G.phase === 'plan' &&
    G.players.some(
      (p, i) =>
        i !== pi &&
        p.alive &&
        !isBot(i) &&
        allied(pi, i) &&
        planEligible(i) &&
        !(G.ready && G.ready[i]) &&
        !palWaits(i)
    )
  );
}
// Порядок замыслов по очереди: боты-союзники людей — после людей,
// первый на треке Палантира — самым последним (он видит все приказы противников)
function planOrder() {
  const list = alivePlayers();
  const late = pi => (pi === G.palSeer ? 2 : G.solo && isBot(pi) && botHasHumanMate(pi) ? 1 : 0);
  return list
    .map((pi, k) => [pi, k])
    .sort((a, b) => late(a[0]) - late(b[0]) || a[1] - b[1])
    .map(([pi]) => pi);
}
