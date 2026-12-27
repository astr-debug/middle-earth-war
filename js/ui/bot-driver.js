// Боты в браузере: когда сделать следующий шаг (игра на одном устройстве и с ботами)
// Окно итога боя убрано по просьбе владельца: ждать его закрытия не нужно
function resultOpen() {
  return false;
}
let botT = null;
function botHook() {
  if (!G || !G.solo || G.paused) return;
  if (G.online) return; // в сетевой игре ботами управляет сервер
  if (NET.on && G.phase === 'plan' && G.online && !G.battle) {
    for (const k of Object.keys(G.solo.bots)) {
      const pi = +k;
      if (!P(pi).alive || (G.ready && G.ready[pi]) || G.phase !== 'plan') continue;
      try {
        botPlan(pi);
      } catch (e) {
        console.error('bot plan', e);
      }
      if (G.phase === 'plan' && !(G.ready && G.ready[pi]))
        try {
          botCmd('planDone', pi);
        } catch (e) {}
    }
    if (G.phase === 'plan') return;
  }
  try {
    botLearn();
  } catch (e) {}
  try {
    botRing();
  } catch (e) {}
  if (!NET.on && resultOpen() && !skipBotBattles()) return; // ждём, пока человек закроет итог боя
  if (botBusy() && !botT) {
    const b = G.battle;
    const nb = Object.keys(G.solo.bots).length;
    const stageMs = b
      ? b.stage === 'cardA' || b.stage === 'cardD'
        ? 900
        : 650
      : G.phase === 'build'
        ? 800
        : 600;
    // скрытый бой ботов проходит быстро: смотреть на него некому
    const d = hiddenBotFight() ? 120 : (nb > 3 ? 0.5 : 1) * stageMs;
    botT = setTimeout(
      () => {
        botT = null;
        if (!G || !G.solo) return;
        botStep();
        render();
      },
      d * (window.BOT_SPEED || 1)
    );
  }
}
