// Подсказки при наведении
// ---- красивые подсказки вместо стандартных подсказок браузера ----
(function tips() {
  const tip = document.createElement('div');
  tip.id = 'tip';
  document.body.appendChild(tip);
  let cur = null,
    timer = null,
    lx = 0,
    ly = 0;
  function textOf(el) {
    if (el.dataset && el.dataset.tip != null) return el.dataset.tip;
    if (el.getAttribute && el.getAttribute('title')) {
      el.dataset.tip = el.getAttribute('title');
      el.removeAttribute('title');
      return el.dataset.tip;
    }
    if (el.namespaceURI === NS) {
      const t = [...el.children].find(c => c.tagName === 'title');
      if (t) {
        el.dataset.tip = t.textContent;
        t.remove();
        return el.dataset.tip;
      }
    }
    return null;
  }
  function find(el) {
    for (let e = el; e && e !== document.body; e = e.parentNode) {
      if (e.nodeType !== 1) continue;
      const t = textOf(e);
      if (t) return [e, t];
    }
    return null;
  }
  function place() {
    const r = tip.getBoundingClientRect();
    let x = lx + 16,
      y = ly + 20;
    if (x + r.width > innerWidth - 6) x = lx - r.width - 12;
    if (y + r.height > innerHeight - 6) y = ly - r.height - 14;
    tip.style.left = Math.max(6, x) + 'px';
    tip.style.top = Math.max(6, y) + 'px';
  }
  function hide() {
    clearTimeout(timer);
    cur = null;
    tip.classList.remove('on');
  }
  document.addEventListener(
    'mouseover',
    e => {
      const f = find(e.target);
      if (!f) {
        hide();
        return;
      }
      if (f[0] === cur) return;
      hide();
      cur = f[0];
      tip.textContent = f[1];
      timer = setTimeout(() => {
        if (cur !== f[0]) return;
        if (svg.classList.contains('drag')) return;
        tip.classList.add('on');
        place();
      }, 280);
    },
    true
  );
  document.addEventListener(
    'mousemove',
    e => {
      lx = e.clientX;
      ly = e.clientY;
      if (tip.classList.contains('on')) place();
    },
    true
  );
  ['mousedown', 'wheel', 'keydown', 'scroll'].forEach(k => document.addEventListener(k, hide, true));
  document.addEventListener('mouseleave', hide);
  // подсказки на карте пропадают при перетаскивании и прокрутке у края
  const _ac = applyCam;
  applyCam = function () {
    _ac();
    if (cur && cur.namespaceURI === NS) hide();
  };
})();
