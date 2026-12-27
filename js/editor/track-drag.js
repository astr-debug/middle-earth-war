// Перетаскивание фракций на треках в редакторе героев — мышью и пальцем.
// Мышь: тянуть сразу. Палец: коснуться и чуть подержать, потом тянуть —
// так обычная прокрутка страницы пальцем не превращается в перетаскивание.
// Пока строку тянут, она сразу встаёт на новое место; при отпускании порядок
// сохраняется через trkMove (js/editor/hero-editor.js).

const TRK_HOLD_MS = 200; // сколько держать палец, прежде чем строка «возьмётся»
const TRK_SLOP_PX = 8; // если палец ушёл дальше до этого — это прокрутка, не перетаскивание
const TRK_EDGE_PX = 60; // у края окна список сам прокручивается
const TRK_SCROLL_STEP = 14;

let trkDrag = null;

// Строки трека, кроме той, которую сейчас тянут
function trkOtherRows(drag) {
  return [...drag.col.querySelectorAll('.r')].filter(r => r !== drag.row);
}

// Перед какой строкой встать, если палец/курсор на высоте y
function trkRowBefore(drag, y) {
  return trkOtherRows(drag).find(r => {
    const b = r.getBoundingClientRect();
    return y < b.top + b.height / 2;
  });
}

function trkActivate(drag) {
  drag.active = true;
  drag.row.classList.add('dr');
  if (navigator.vibrate) navigator.vibrate(15);
}

// Если тянут у верхнего или нижнего края, прокручиваем список
function trkAutoScroll(drag, y) {
  const box = drag.scroller.getBoundingClientRect();
  if (y < box.top + TRK_EDGE_PX) drag.scroller.scrollTop -= TRK_SCROLL_STEP;
  else if (y > box.bottom - TRK_EDGE_PX) drag.scroller.scrollTop += TRK_SCROLL_STEP;
}

function trkDragBegin(row, x, y, byTouch) {
  const col = row.closest('.col');
  trkDrag = {
    row,
    col,
    k: row.dataset.k,
    from: +row.dataset.i,
    x,
    y,
    active: false,
    scroller: row.closest('.hm') || document.scrollingElement,
    timer: byTouch ? setTimeout(() => trkDrag && trkActivate(trkDrag), TRK_HOLD_MS) : null
  };
}

function trkDragMove(x, y) {
  const drag = trkDrag;
  if (!drag) return;
  const far = Math.hypot(x - drag.x, y - drag.y) > TRK_SLOP_PX;
  if (!drag.active) {
    if (!far) return;
    if (drag.timer) return trkDragCancel(); // палец сдвинулся раньше времени — это прокрутка
    trkActivate(drag); // мышь: тянуть сразу, как только сдвинулась
  }
  const before = trkRowBefore(drag, y);
  if (before) drag.col.insertBefore(drag.row, before);
  else drag.col.appendChild(drag.row);
  trkAutoScroll(drag, y);
}

function trkDragEnd() {
  const drag = trkDrag;
  trkDragCancel();
  if (!drag || !drag.active) return;
  const to = [...drag.col.querySelectorAll('.r')].indexOf(drag.row);
  if (to !== drag.from) trkMove(drag.k, drag.from, to);
  else hedRender();
}

function trkDragCancel() {
  if (!trkDrag) return;
  clearTimeout(trkDrag.timer);
  trkDrag.row.classList.remove('dr');
  trkDrag = null;
}

// Строка трека под точкой нажатия (кнопки ▲▼ работают как раньше)
function trkRowFromEvent(e) {
  if (e.target.closest('button')) return null;
  return e.target.closest('#hedG .tk .r');
}

function trkInitDrag() {
  const grid = document.getElementById('hedG');
  if (!grid) return;
  // Мышь
  grid.addEventListener('mousedown', e => {
    const row = e.button === 0 && trkRowFromEvent(e);
    if (!row) return;
    e.preventDefault(); // не выделять текст
    trkDragBegin(row, e.clientX, e.clientY, false);
  });
  addEventListener('mousemove', e => trkDragMove(e.clientX, e.clientY));
  addEventListener('mouseup', trkDragEnd);
  // Палец
  grid.addEventListener(
    'touchstart',
    e => {
      const row = e.touches.length === 1 && trkRowFromEvent(e);
      if (row) trkDragBegin(row, e.touches[0].clientX, e.touches[0].clientY, true);
    },
    { passive: true }
  );
  addEventListener(
    'touchmove',
    e => {
      if (!trkDrag) return;
      if (trkDrag.active) e.preventDefault(); // пока тянем строку, страница не прокручивается
      trkDragMove(e.touches[0].clientX, e.touches[0].clientY);
    },
    { passive: false }
  );
  addEventListener('touchend', trkDragEnd);
  addEventListener('touchcancel', trkDragCancel);
  // Долгое нажатие не должно открывать меню телефона
  grid.addEventListener('contextmenu', e => {
    if (trkRowFromEvent(e)) e.preventDefault();
  });
}

trkInitDrag();
