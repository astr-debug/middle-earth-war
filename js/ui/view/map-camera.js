// Карта: территории, камера, перетаскивание и прокрутка у края экрана
const NS = 'http://www.w3.org/2000/svg';
const svg = document.getElementById('map'),
  cam = document.getElementById('cam');
const gT = document.getElementById('terr'),
  gU = document.getElementById('units');
const panel = document.getElementById('panel'),
  topb = document.getElementById('top'),
  gateEl = document.getElementById('gate');
const paths = [];
for (let t = 0; t < N; t++) {
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', D.d[t]);
  p.setAttribute('class', 'tr');
  p.dataset.t = t;
  {
    const ti = document.createElementNS(NS, 'title');
    ti.textContent = D.names[t];
    p.appendChild(ti);
  }
  gT.appendChild(p);
  paths.push(p);
}

let s = 1,
  tx = 0,
  ty = 0;
const VW = 5120,
  VY0 = 660,
  VY1 = 4096;
function applyCam() {
  cam.setAttribute('transform', `translate(${tx} ${ty}) scale(${s})`);
}
// навести камеру на территории игрока
function focusMine(pi) {
  if (pi == null || !G || !G.owner) return;
  focusSet(t => G.owner[t] === pi);
}
function focusSet(f) {
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9,
    n = 0;
  for (let t = 0; t < N; t++)
    if (f(t)) {
      const bb = paths[t].getBBox();
      x0 = Math.min(x0, bb.x);
      y0 = Math.min(y0, bb.y);
      x1 = Math.max(x1, bb.x + bb.width);
      y1 = Math.max(y1, bb.y + bb.height);
      n++;
    }
  if (!n) return;
  const pr = panel.getBoundingClientRect();
  const bot = pr.height && pr.top < innerHeight ? pr.top : innerHeight;
  const a = toSvg(170, 20),
    b = toSvg(innerWidth - 20, bot - 20);
  const rw = b.x - a.x,
    rh = b.y - a.y;
  if (rw <= 0 || rh <= 0) return;
  const bw = Math.max(x1 - x0, 500),
    bh = Math.max(y1 - y0, 400);
  s = Math.max(1, Math.min(2.2, Math.min(rw / (bw * 1.5), rh / (bh * 1.5))));
  tx = (a.x + b.x) / 2 - (s * (x0 + x1)) / 2;
  ty = (a.y + b.y) / 2 - (s * (y0 + y1)) / 2;
  clamp();
  applyCam();
}
let lastFocusKey = null;
function autoFocus() {
  if (!G || G.phase === 'over' || G.battle) return;
  if (G.gate && !NET.on) return;
  const pi = viewer();
  if (pi == null) return;
  const k = (NET.on ? 'n' : 'h') + pi;
  if (k === lastFocusKey) return;
  lastFocusKey = k;
  if (window._viewRestored) {
    window._viewRestored = false;
    clamp();
    applyCam();
    return;
  }
  focusMine(pi);
}
function clamp() {
  tx = Math.min(0, Math.max(VW - VW * s, tx));
  ty = Math.min(VY0 - VY0 * s, Math.max(VY1 - VY1 * s, ty));
}
function toSvg(cx, cy) {
  const pt = svg.createSVGPoint();
  pt.x = cx;
  pt.y = cy;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
}
function zoomAt(cx, cy, k) {
  const p = toSvg(cx, cy);
  const ns = Math.min(8, Math.max(1, s * k));
  k = ns / s;
  tx = p.x - (p.x - tx) * k;
  ty = p.y - (p.y - ty) * k;
  s = ns;
  clamp();
  applyCam();
}
svg.addEventListener(
  'wheel',
  e => {
    e.preventDefault();
    zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015));
  },
  { passive: false }
);
const ptrs = new Map();
let moved = false,
  st = null,
  pinch = null;
svg.addEventListener('pointerdown', e => {
  svg.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  moved = false;
  st = { x: e.clientX, y: e.clientY, tx, ty };
  if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s };
  }
});
svg.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 2 && pinch) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, (pinch.s * d) / pinch.d / s);
    moved = true;
    return;
  }
  const dx = e.clientX - st.x,
    dy = e.clientY - st.y;
  if (Math.hypot(dx, dy) > 6) {
    moved = true;
    svg.classList.add('drag');
  }
  if (moved) {
    const m = svg.getScreenCTM();
    tx = st.tx + dx / m.a;
    ty = st.ty + dy / m.d;
    clamp();
    applyCam();
  }
});
svg.addEventListener('pointerup', e => {
  svg.classList.remove('drag');
  ptrs.delete(e.pointerId);
  if (ptrs.size < 2) pinch = null;
  if (!moved) {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const t = el && el.dataset && el.dataset.t;
    if (t !== undefined) clickT(+t);
  }
});
svg.addEventListener('pointercancel', e => {
  ptrs.delete(e.pointerId);
  pinch = null;
});

// ---- прокрутка карты у края экрана (как в игре) ----
const EDGE = 26,
  EDGE_SPEED = 1100;
let mx = -1,
  my = -1,
  edgeOn = false,
  edgeT = 0;
function edgeDir() {
  if (mx < 0 || ptrs.size) return null;
  const el = document.elementFromPoint(mx, my);
  if (!el || !svg.contains(el)) return null;
  const W = innerWidth,
    pr = panel.getBoundingClientRect(),
    H = pr.height && pr.top < innerHeight ? pr.top : innerHeight;
  // насколько близко к краю (0 — далеко, 1 — у самого края)
  const near = Math.max(1 - mx / EDGE, 1 - (W - mx) / EDGE, 1 - my / EDGE, 1 - (H - my) / EDGE);
  if (near <= 0 || my > H) return null;
  // направление — от центра экрана к курсору, под любым углом
  const vx = mx - W / 2,
    vy = my - H / 2,
    L = Math.hypot(vx, vy) || 1,
    k = 0.45 + 0.55 * Math.min(1, near);
  return { dx: (-vx / L) * k, dy: (-vy / L) * k };
}
let edgeV = { x: 0, y: 0 };
function edgeLoop(ts) {
  const d = edgeDir();
  const dt = Math.min(0.05, (ts - (edgeT || ts)) / 1000);
  edgeT = ts;
  const tgx = d ? d.dx : 0,
    tgy = d ? d.dy : 0,
    a = Math.min(1, dt * 8); // плавный разгон и торможение
  edgeV.x += (tgx - edgeV.x) * a;
  edgeV.y += (tgy - edgeV.y) * a;
  if (!d && Math.hypot(edgeV.x, edgeV.y) < 0.02) {
    edgeV = { x: 0, y: 0 };
    edgeOn = false;
    return;
  }
  const m = svg.getScreenCTM();
  tx += (edgeV.x * EDGE_SPEED * dt) / m.a;
  ty += (edgeV.y * EDGE_SPEED * dt) / m.d;
  clamp();
  applyCam();
  requestAnimationFrame(edgeLoop);
}
addEventListener('mousemove', e => {
  mx = e.clientX;
  my = e.clientY;
  if (!edgeOn && edgeDir()) {
    edgeOn = true;
    edgeT = 0;
    requestAnimationFrame(edgeLoop);
  }
});
document.addEventListener('mouseleave', () => {
  mx = -1;
});
addEventListener('blur', () => {
  mx = -1;
});
