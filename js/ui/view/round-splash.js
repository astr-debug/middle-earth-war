// Номер раунда на весь экран в начале каждой фазы замыслов —
// чтобы игроки видели, сколько раундов прошло (и сколько осталось при победе по раундам).
let roundSplashKey = null;
const ROUND_SPLASH_MS = 3000; // сколько номер раунда держится на экране

function roundSplashText() {
  const left = G.roundWin ? G.roundWin - G.round + 1 : null; // вместе с этим раундом
  const sub =
    left == null
      ? 'Замыслы'
      : left > 1
        ? `осталось ${left} ${roundsWord(left)}`
        : left === 1
          ? 'последний раунд'
          : 'дополнительный раунд — до перевеса';
  return `<div class="rs-in"><div class="rs-n">Раунд ${G.round}${G.roundWin ? ` <small>из ${G.roundWin}</small>` : ''}</div><div class="rs-s">${sub}</div></div>`;
}

function roundsWord(n) {
  const a = n % 10,
    b = n % 100;
  if (a === 1 && b !== 11) return 'раунд';
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return 'раунда';
  return 'раундов';
}

function renderRoundSplash() {
  if (!G || G.phase !== 'plan') return;
  const key = G.gid + ':' + G.round;
  if (key === roundSplashKey) return;
  roundSplashKey = key;
  if (document.body.classList.contains('fastfx')) return; // быстрый просмотр ботов — не мешаем
  let el = document.getElementById('rsplash');
  if (!el) {
    el = document.createElement('div');
    el.id = 'rsplash';
    el.onclick = roundSplashEnd;
    document.body.appendChild(el);
  }
  el.innerHTML = roundSplashText();
  el.classList.remove('on');
  void el.offsetWidth; // перезапуск анимации
  el.classList.add('on');
  clearTimeout(el._t);
  el._t = setTimeout(roundSplashEnd, ROUND_SPLASH_MS);
}

// Номер раунда сейчас на экране
function roundSplashBusy() {
  const el = document.getElementById('rsplash');
  return !!el && el.classList.contains('on');
}

// Номер раунда убран — теперь можно показать карту события, если она ждёт
function roundSplashEnd() {
  const el = document.getElementById('rsplash');
  if (el) el.classList.remove('on');
  if (G) evFullCheck();
}
