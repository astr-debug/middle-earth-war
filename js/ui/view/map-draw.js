// Рисование на карте и общие помощники отрисовки (гербы, цвета, кто смотрит)
const esc = x =>
  String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// стрелка атаки на карте: откуда и куда нападают (видно, когда окно боя свёрнуто)
function drawAttack() {
  const b = G.battle,
    [x1, y1] = D.pt[b.from],
    [x2, y2] = D.pt[b.to],
    col = fc(b.att);
  const dx = x2 - x1,
    dy = y2 - y1,
    L = Math.hypot(dx, dy) || 1,
    nx = -dy / L,
    ny = dx / L,
    cx = (x1 + x2) / 2 + nx * L * 0.18,
    cy = (y1 + y2) / 2 + ny * L * 0.18;
  const cut = Math.min(55, L * 0.3),
    tx = x2 - cx,
    ty = y2 - cy,
    tl = Math.hypot(tx, ty) || 1,
    ex = x2 - (tx / tl) * cut,
    ey = y2 - (ty / tl) * cut,
    sx = x1 + ((cx - x1) / Math.hypot(cx - x1, cy - y1)) * Math.min(30, L * 0.2),
    sy = y1 + ((cy - y1) / Math.hypot(cx - x1, cy - y1)) * Math.min(30, L * 0.2);
  const d = `M${sx} ${sy} Q${cx} ${cy} ${ex} ${ey}`;
  el('path', { d, class: 'atkb' });
  el('path', { d, class: 'atkar', style: `stroke:${col}` });
  const ux = tx / tl,
    uy = ty / tl,
    hs = 34,
    px = -uy,
    py = ux;
  el('polygon', {
    points: `${ex + ux * hs} ${ey + uy * hs} ${ex + px * hs * 0.62} ${ey + py * hs * 0.62} ${ex - px * hs * 0.62} ${ey - py * hs * 0.62}`,
    class: 'atkh',
    style: `fill:${col}`
  });
  el('circle', { cx: x2, cy: y2, r: 62, class: 'atkt' });
  const mv = b.moving || [];
  if (mv.length) {
    const mx = 0.25 * x1 + 0.5 * cx + 0.25 * ex,
      my = 0.25 * y1 + 0.5 * cy + 0.25 * ey,
      H = 48;
    const ws = mv.map(u => MPW[u] * H);
    const tot = ws.reduce((a, c) => a + c, 0) + (mv.length - 1) * 3;
    let qx = mx - tot / 2;
    mv.forEach((u, i) => {
      img({
        href: `ui/mp/${CK[P(b.att).f]}_${MP[u]}.png`,
        x: qx,
        y: my - H / 2,
        width: ws[i],
        height: H,
        filter: 'url(#sh)'
      });
      qx += ws[i] + 3;
    });
  }
}
function hexA(h, a) {
  const n = parseInt(h.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}
function el(tag, attrs, text) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  gU.appendChild(e);
  return e;
}
const LIGHT = ['#ffffff', '#e6c23a', '#8fb3d9', '#c8892b'];
const MP = { п: 'inf', к: 'cav', э: 'eli', о: 'sie' },
  MPW = { п: 0.62, к: 0.85, э: 0.62, о: 1.14 };
const crestF = f => 'ui/crest_' + CK[f] + '.png';
const crest = (pi, cls) =>
  pi === '?'
    ? `<span class="crest ${cls || ''}" style="display:inline-block;text-align:center">🎲</span>`
    : `<img class="crest ${cls || ''}" src="${crestF(typeof pi === 'string' ? pi : P(pi).f)}" alt="">`;
const fName = f => (f === '?' ? 'Случайная фракция' : f);
function img(attrs) {
  const e = el('image', attrs);
  e.setAttributeNS('http://www.w3.org/1999/xlink', 'href', attrs.href);
  return e;
}

function viewer() {
  return NET.on ? myIndex() : G && G.solo ? G.solo.human : G.cur;
}
// союзник видит приказы и золото своей команды
function seeAlly(p) {
  if (isWatching()) return true; // наблюдатель партии ботов видит всё: золото и приказы всех
  const v = viewer();
  if (v == null) return false;
  if (p === v) return true;
  return !!teamOf(v) && allied(p, v);
}
function renderAny() {
  render();
}
// Старая таблица треков над картой скрыта: треки показывает панель «Треки»
function renderTracks() {
  const el = document.getElementById('trk');
  if (el) el.style.display = 'none';
}
