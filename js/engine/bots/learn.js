// Боты: обучение на партиях человека
function botLearn() {
  if (!G || !G.solo) return;
  const S = G.solo,
    h = S.human;
  if (h == null || isBot(h)) return;
  const lb = G.lastBattle;
  if (lb && lb.id !== S.seenB) {
    S.seenB = lb.id;
    const m = botMem();
    if (lb.att === h) {
      m.atk = m.atk || {};
      const k = D.names[lb.to];
      m.atk[k] = (m.atk[k] || 0) + 1;
      if (lb.cardA) {
        m.cardsA = m.cardsA || {};
        const c = P(h).f + '|' + lb.cardA;
        m.cardsA[c] = (m.cardsA[c] || 0) + 1;
      }
    }
    if (lb.def === h && lb.cardD) {
      m.cardsD = m.cardsD || {};
      const c = P(h).f + '|' + lb.cardD;
      m.cardsD[c] = (m.cardsD[c] || 0) + 1;
    }
    botMemSave(m);
  }
  if (G.phase === 'over' && !S.rec) {
    S.rec = true;
    const m = botMem();
    const botWon = !allied(G.winner, h);
    const lvMax = Math.max(...Object.values(S.bots).map(l => BOT_LV[l].learn));
    m.games = (m.games || 0) + 1;
    if (botWon) m.botWins = (m.botWins || 0) + 1;
    if (lvMax) {
      const cur = m.style || { aggr: 1, def: 1, hold: 1 },
        used = S.style,
        k = botWon ? 0.5 : -0.25,
        ns = {};
      for (const x of ['aggr', 'def', 'hold'])
        ns[x] = Math.min(1.6, Math.max(0.6, cur[x] + (used[x] - cur[x]) * k));
      if (!botWon) ns.def = Math.min(1.6, ns.def + 0.04);
      m.style = ns;
    }
    (m.hist = m.hist || []).push({ w: botWon ? 1 : 0, r: G.round, lv: Object.values(S.bots)[0] });
    if (m.hist.length > 30) m.hist.shift();
    botMemSave(m);
  }
}

// Показывать ли бои между ботами (настройка игрока в этом браузере)
function skipBotBattles() {
  try {
    return localStorage.getItem('ring_skipbb') === '1';
  } catch (e) {
    return false;
  }
}
