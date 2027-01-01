// Боты: уровни, настройка, кто решает
// Боты: оценки, поиск по вариантам приказов (проигрывание раунда вперёд), решения в бою и во владычестве
// ===== Бот (игра против компьютера на одном устройстве) =====
// G.solo = {human, bots:{pi:'easy'|'normal'|'hard'}, style:{aggr,def,hold}, seenB, rec}
const BOT_LV = {
  simMe: {
    name: 'sim',
    ag: 1.0,
    maxA: 3,
    maxD: 2,
    noise: 0.3,
    best: 1,
    thr: 0.3,
    ring: 1,
    sup: 0.5,
    hold: 0.4,
    learn: 0,
    opp: 0,
    v2: true,
    K: 1
  },
  simOpp: {
    name: 'sim',
    ag: 1.0,
    maxA: 2,
    maxD: 2,
    noise: 0.6,
    best: 1,
    thr: 0.3,
    ring: 1,
    sup: 0.5,
    hold: 0.4,
    learn: 0,
    opp: 0,
    v2: true,
    K: 1
  },
  easy: {
    name: 'лёгкий',
    ag: 0.9,
    maxA: 2,
    maxD: 1,
    noise: 1.0,
    best: 0.75,
    thr: 0.5,
    ring: 0.6,
    sup: 0.45,
    hold: 0.25,
    learn: 0,
    opp: 0,
    v2: true,
    K: 3,
    S: 1,
    ms: 250
  },
  normal: {
    name: 'нормальный',
    ag: 1.0,
    maxA: 3,
    maxD: 2,
    noise: 0.4,
    best: 0.95,
    thr: 0.3,
    ring: 0.95,
    sup: 0.55,
    hold: 0.4,
    learn: 0.5,
    opp: 0.25,
    v2: true,
    K: 6,
    S: 2,
    ms: 450
  },
  hard: {
    name: 'сложный',
    ag: 1.1,
    maxA: 3,
    maxD: 2,
    noise: 0.2,
    best: 1,
    thr: 0.25,
    ring: 1,
    sup: 0.6,
    hold: 0.45,
    learn: 1,
    opp: 0.5,
    v2: true,
    K: 10,
    S: 3,
    ms: 650
  }
};
BOT_LV.hardOld = { ...BOT_LV.hard, v2: false, K: 1, noise: 0.2, name: 'сложный (старый)' };
BOT_LV.normalOld = {
  name: 'нормальный (старый)',
  ag: 1.0,
  maxA: 2,
  maxD: 2,
  noise: 0.5,
  best: 0.85,
  thr: 0.3,
  ring: 0.9,
  sup: 0.5,
  hold: 0.35,
  learn: 0.5,
  opp: 0.25,
  K: 1
};
const BOTMEM_KEY = 'ring_bot_mem';
function botMem() {
  try {
    return JSON.parse(localStorage.getItem(BOTMEM_KEY)) || {};
  } catch (e) {
    return {};
  }
}
function botMemSave(m) {
  try {
    localStorage.setItem(BOTMEM_KEY, JSON.stringify(m));
  } catch (e) {}
}
function isBot(pi) {
  return !!(G && pi != null && pi >= 0 && ((G.solo && G.solo.bots[pi]) || window._forceBot === pi));
}
function botLv(pi) {
  return BOT_LV[G.solo && G.solo.bots[pi]] || BOT_LV.normal;
}
function botStyle() {
  return (G.solo && G.solo.style) || { aggr: 1, def: 1, hold: 1 };
}
const rnd = () => Math.random();
function botNoise(pi) {
  return (rnd() - 0.5) * botLv(pi).noise * (window._NOISEK ?? 1);
}

// bots: {номер игрока: уровень}; human: номер человека (null — только смотрит); watch: режим наблюдателя
function botSetup(bots, human, team, watch) {
  const m = botMem();
  const st = m.style || { aggr: 1, def: 1, hold: 1 };
  const lvMax = Math.max(...Object.values(bots).map(l => BOT_LV[l].learn));
  const jit = k => (lvMax ? Math.min(1.6, Math.max(0.6, st[k] + (rnd() - 0.5) * 0.2)) : 1);
  G.solo = {
    human: watch ? null : human == null ? 0 : human,
    watch: !!watch,
    bots,
    team: team || null,
    style: { aggr: jit('aggr'), def: jit('def'), hold: jit('hold') },
    seenB: null,
    rec: false
  };
  for (const pi of Object.keys(bots)) {
    P(+pi).name = 'Бот, ' + BOT_LV[bots[pi]].name;
  }
  log(
    `Боты: ${Object.keys(bots)
      .map(pi => P(+pi).f + ' — ' + BOT_LV[bots[pi]].name)
      .join(', ')}.`
  );
  if (team) {
    const T = {};
    team.forEach((t, i) => {
      if (t) (T[t] = T[t] || []).push(P(i).f);
    });
    for (const t of Object.keys(T)) log(`${teamName(+t)}: ${T[t].join(', ')}.`);
  }
}

// кто сейчас должен принять решение
function decider() {
  if (!G || G.phase === 'over') return null;
  const b = G.battle;
  if (G.phase === 'event' && !b) return G.evq && G.evq.length ? G.evq[0].pi : null;
  if (b) {
    if (b.stage === 'support') {
      if (b.supOffer) return bp(b.supOffer.side);
      return b.supQ.length ? G.orders[b.supQ[0]].p : null;
    }
    if (b.stage === 'cardA') return b.att;
    if (b.stage === 'cardD') return b.def;
    if (b.stage === 'repick') return bp(b.repickSide);
    if (b.stage === 'choice') return b.ask.kind === 'consent' ? b.ask.who : bp(b.ask.side);
    if (b.stage === 'kill' || b.stage === 'restore' || b.stage === 'retreat' || b.stage === 'post')
      return bp(b.ask.side);
    if (b.stage === 'reveal') return b.att;
    return null;
  }
  return G.cur;
}
function botBusy() {
  if (!G || !G.solo || G.phase === 'over') return false;
  const d = decider();
  if (!isBot(d)) return false;
  const b = G.battle;
  if (b && b.stage === 'reveal' && G.online) return isBot(b.att);
  if (b && b.stage === 'reveal' && (!isBot(b.att) || !isBot(b.def) || !skipBotBattles())) return false; // бой досматривает человек и сам жмёт кнопку
  return true;
}
