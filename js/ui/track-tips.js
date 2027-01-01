// Подсказки к трекам: при наведении на столбец трека — что он даёт.
// Выключаются в настройках (хранится в браузере: ring_trktip = '0').
const TRACK_TIPS = {
  arken: {
    name: 'Трек Аркенстона',
    text: 'Задаёт порядок хода в фазе приказов и во владычестве. Первый отдаёт во владычестве на 1 указ больше (4 вместо 3).'
  },
  palantir: {
    name: 'Трек Палантира',
    text: 'Первый на треке ставит приказы последним — после того, как увидит все приказы противников. В бою свойства карт героев срабатывают в порядке этого трека; при противоречии свойство того, кто выше, отменяет свойство соперника.'
  },
  ring: {
    name: 'Трек Кольца',
    text: 'При равенстве сил в бою побеждает тот, кто выше на треке. Первый держит Кольцо: +1 к силе только в одном бою за фазу приказов, где он участвует.'
  }
};

function trackTipsOn() {
  return lsGet('ring_trktip') !== '0';
}

function setTrackTips(on) {
  try {
    localStorage.setItem('ring_trktip', on ? '1' : '0');
  } catch (e) {}
  if (!on) hideTrackTip();
}

function trackTipEl() {
  let el = document.getElementById('trktip');
  if (!el) {
    el = document.createElement('div');
    el.id = 'trktip';
    document.body.appendChild(el);
  }
  return el;
}

function hideTrackTip() {
  const el = document.getElementById('trktip');
  if (el) el.style.display = 'none';
}

// Подсказка у ячейки cell для трека k
function showTrackTip(k, cell) {
  const tip = TRACK_TIPS[k];
  if (!tip || !trackTipsOn()) return;
  const el = trackTipEl();
  el.innerHTML = `<b>${tip.name}</b><p>${tip.text}</p><small>Подсказки можно выключить в настройках.</small>`;
  el.style.display = 'block';
  const r = cell.getBoundingClientRect(),
    w = el.offsetWidth,
    h = el.offsetHeight;
  el.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  el.style.top = (r.top - h - 10 > 8 ? r.top - h - 10 : r.bottom + 10) + 'px';
}

// Подключить подсказки к таблице треков (один раз): столбцы помечены data-trk
function bindTrackTips(table) {
  if (table.dataset.tips) return;
  table.dataset.tips = 1;
  table.addEventListener('mouseover', e => {
    const cell = e.target.closest('[data-trk]');
    if (cell) showTrackTip(cell.dataset.trk, cell);
  });
  table.addEventListener('mouseleave', hideTrackTip);
}
