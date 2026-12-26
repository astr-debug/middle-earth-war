// Таймер хода
// ===================== Таймер хода (владелец, 20.12) =====================
const TURN_OPTS = [
  [0, 'Без ограничения'],
  [60, '1 минута'],
  [90, '1,5 минуты'],
  [120, '2 минуты'],
  [180, '3 минуты'],
  [300, '5 минут']
];
function tmTick() {
  try {
    const el = document.getElementById('l2tm');
    if (G && G.tdl && G.tkey) {
      const s = Math.max(0, Math.ceil((G.tdl - Date.now()) / 1000));
      if (el) {
        el.textContent = '⏳ ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
        el.classList.toggle('low', s <= 20);
      }
    } else if (el) el.textContent = '';
    if (G && G.paused) {
      if (el) el.textContent = '⏸ пауза';
      return;
    }
    // в сетевой игре таймер ведёт сервер
    if (!G || NET.on) return;
    if (turnTimerTick(Date.now())) render();
  } catch (e) {
    console.error(e);
  }
}
setInterval(tmTick, 1000);
