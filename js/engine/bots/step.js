// Боты: один шаг бота и честная игра (решение по догадке)
function botAct() {
  const pi = decider();
  if (!isBot(pi)) return false;
  const b = G.battle;
  if (G.phase === 'event' && !b) {
    botCmd('evAuto', true);
    return;
  }
  if (b) {
    if (b.stage === 'support') {
      const A = allied(pi, b.att),
        Dd = allied(pi, b.def);
      let side = A && !Dd ? 'a' : Dd && !A ? 'd' : null;
      if (!side && !A && !Dd && botLv(pi).v2) side = botNeutralSide(pi);
      if (side && bp(side) !== pi && !isBot(bp(side))) {
        return botCmd('botOfferSupport', side, pi);
      } // бот сам предлагает помощь, человек решает, принять ли
      return botCmd('supportChoose', side);
    }
    if (b.stage === 'cardA') return botCmd('pickCard', botPickCard('a', pi));
    if (b.stage === 'cardD') return botCmd('pickCard', botPickCard('d', pi));
    if (b.stage === 'repick') return botCmd('pickCard', botPickCard(b.repickSide, pi));
    if (b.stage === 'choice') return botAnswer(pi);
    if (b.stage === 'kill') return botKill(pi);
    if (b.stage === 'restore') return botCmd('restoreAnswer', botRestorePick(b.ask.opts));
    if (b.stage === 'retreat') return botRetreat(pi);
    if (b.stage === 'post') return botPost(pi);
    if (b.stage === 'reveal') {
      botRing();
      return botCmd('battleResolve');
    }
    return;
  }
  if (G.phase === 'plan') return botPlan(pi);
  if (G.phase === 'palantir') return botPalantir(pi);
  if (G.phase === 'attack') return botAttack(pi);
  if (G.phase === 'build') return botBuild(pi);
}
// запасной ход, если решение не сдвинуло игру (чтобы бот никогда не зависал)
function botFallback() {
  const pi = decider(),
    b = G.battle;
  if (!isBot(pi)) return;
  if (b) {
    const p = P(pi);
    if (b.stage === 'support') return botCmd('supportChoose', null);
    if (b.stage === 'cardA' || b.stage === 'cardD' || b.stage === 'repick')
      return botCmd('pickCard', p.hand[0]);
    if (b.stage === 'choice')
      return botCmd(
        'answer',
        b.ask.kind === 'alatar' ? [] : b.ask.kind === 'coins' || b.ask.kind === 'gulmatar' ? 0 : null
      );
    if (b.stage === 'kill') return botCmd('killAnswer', [...Array(b.ask.n).keys()]);
    if (b.stage === 'restore') return botCmd('restoreAnswer', b.ask.opts[0]);
    if (b.stage === 'retreat') return botCmd('retreatAnswer', b.ask.opts[0]);
    if (b.stage === 'post') return botCmd('postAnswer', null);
    if (b.stage === 'reveal') return botCmd('battleResolve');
    return;
  }
  if (G.phase === 'plan') return botCmd('planDone', pi);
  if (G.phase === 'palantir') return botCmd('palantirDone');
  if (G.phase === 'attack') {
    botCmd('botDropAttack', pi);
    return botCmd('afterAttackStep');
  }
  if (G.phase === 'build') return botCmd('buildDone', pi);
}
// ---------- честная игра ботов ----------
// Все действия бота идут через botCmd. Бот решает на botBelief — партии, где
// чужие тайны заменены случайной правдоподобной раскладкой, — а записанные
// действия потом повторяются на настоящей партии. Так бот не видит чужих карт,
// сброса, монет и приказов до раскрытия.
const BOT_CMD_FNS = {
  answer: (...a) => answer(...a),
  pickCard: (...a) => pickCard(...a),
  supportChoose: (...a) => supportChoose(...a),
  botSay: (...a) => askReply(...a),
  battleResolve: () => battleResolve(),
  killAnswer: (...a) => killAnswer(...a),
  retreatAnswer: (...a) => retreatAnswer(...a),
  postAnswer: (...a) => postAnswer(...a),
  attackPickFrom: (...a) => attackPickFrom(...a),
  attackPickTo: (...a) => attackPickTo(...a),
  attackGo: () => attackGo(),
  attackCancelOrder: () => attackCancelOrder(),
  afterAttackStep: () => afterAttackStep(),
  setOrder: (...a) => setOrder(...a),
  palantirDone: () => palantirDone(),
  evAuto: (...a) => evAuto(...a),
  planDone: (...a) => planDone(...a),
  buildDone: (...a) => buildDone(...a),
  buyAt: (...a) => buyAt(...a),
  // действия, которые раньше бот делал прямо в партии
  botCountAttack: pi => {
    const S = G.solo;
    if (!S.bc || S.bc.r !== G.round) S.bc = { r: G.round };
    S.bc[pi] = (S.bc[pi] || 0) + 1;
  },
  attackSetTakeList: take => {
    const set = new Set(take);
    if (G.sel) G.sel.take = G.units[G.sel.from].map((_, i) => set.has(i));
  },
  attackResetTo: from => {
    G.sel = { stage: 'to', from, k: G.orders[from] ? G.orders[from].k : 'A0', take: [] };
  },
  botRingDecision: side => {
    const b = G.battle;
    if (!b) return;
    b.botRing = true;
    if (side) {
      b.ring = side;
      b.notes.push(`${P(bp(side)).f} использует Кольцо.`);
    }
  },
  botOfferSupport: (side, from) => {
    const b = G.battle;
    if (b) b.supOffer = { t: b.supQ[0], side, from };
  },
  botClearOrders: pi => {
    G.orders = G.orders.map(x => (x && x.p === pi ? null : x));
  },
  botDropAttack: pi => {
    const t = G.orders.findIndex(o => o && o.p === pi && ORD[o.k].t === 'A');
    if (t >= 0) G.orders[t] = null;
    else
      G.orders.forEach((o, x) => {
        if (o && o.p === pi && ORD[o.k].t === 'D') {
          G.thrKeep = G.thrKeep || {};
          G.thrKeep[x] = true;
        }
      });
  }
};
let BOT_REC = null; // записанные действия бота (пока он решает на догадке)
function botCmd(name, ...args) {
  if (BOT_REC && !window._SIM) BOT_REC.push([name, args]);
  return BOT_CMD_FNS[name](...args);
}
// Решение бота pi по его догадке о партии; действия применяются к настоящей партии.
// apply=false — только узнать, что бот решил (для проверок), партия не меняется.
function botDecideFairly(pi, decide, apply = true) {
  if (BOT_REC || window._SIM || pi == null || !P(pi)) return decide();
  const real = G;
  G = botBelief(pi);
  BOT_REC = [];
  let rec;
  try {
    decide();
  } finally {
    rec = BOT_REC;
    BOT_REC = null;
    G = real;
  }
  if (!apply) return rec;
  for (const [name, args] of rec) BOT_CMD_FNS[name](...args);
}
// Что бот, который сейчас решает, сделал бы (без изменения партии)
function botIntent() {
  return botDecideFairly(decider(), botStepOnce, false);
}
function botStep() {
  botDecideFairly(decider(), botStepOnce);
  if (G && G.gate && G.solo) G.gate = null;
}
function botStepOnce() {
  const before = JSON.stringify([
    G.battle && G.battle.supOffer,
    G.phase,
    G.cur,
    G.battle && G.battle.stage,
    G.battle && G.battle.ask,
    G.orders,
    G.units,
    G.sel,
    G.idx
  ]);
  try {
    botAct();
  } catch (e) {
    console.error('bot', e);
  }
  if (G.gate && G.solo) G.gate = null;
  const after = JSON.stringify([
    G.battle && G.battle.supOffer,
    G.phase,
    G.cur,
    G.battle && G.battle.stage,
    G.battle && G.battle.ask,
    G.orders,
    G.units,
    G.sel,
    G.idx
  ]);
  if (before === after) {
    try {
      botFallback();
    } catch (e) {
      console.error('bot fallback', e);
    }
    if (G.gate && G.solo) G.gate = null;
  }
}

// ---------- обучение ----------
