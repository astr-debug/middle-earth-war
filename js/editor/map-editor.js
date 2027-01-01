// Редактор карты: территории, границы, соседства
// ===== Редактор карты «Битва за Средиземье» =====
// Данные: узлы (общие точки границ) и территории (кольца из номеров узлов).
// Соседние территории делят одни и те же узлы, поэтому граница двигается сразу у обеих.
const LS_KEY = 'map_editor_v1';
const VB0 = { x: 0, y: 660, w: 5120, h: 3436 };
const FACT = INIT.factions; // [{f,c}]
let S = null; // состояние карты
let UNDO = [],
  REDO = [];
let mode = 'sel',
  selT = null,
  view = { ...VB0 };
let tmp = null; // временные данные инструмента (разрез, рисование, соседство, объединение)
let showNodes = true,
  showLabels = true,
  selN = null;
const $ = id => document.getElementById(id);
const svg = $('map'),
  gT = $('gT'),
  gA = $('gA'),
  gN = $('gN'),
  gL = $('gL'),
  gX = $('gX');
const NS = 'http://www.w3.org/2000/svg';
const mk = (tag, at, par) => {
  const e = document.createElementNS(NS, tag);
  for (const k in at) e.setAttribute(k, at[k]);
  if (par) par.appendChild(e);
  return e;
};
const esc = s =>
  String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let UID = 1;

// ---------- данные ----------
function fromInit() {
  const s = { v: 1, nodes: INIT.nodes.map(p => [p[0], p[1]]), terr: [], adjAdd: [], adjDel: [] };
  INIT.rings.forEach((r, i) =>
    s.terr.push({
      id: UID++,
      name: INIT.names[i],
      ring: [...r],
      castle: INIT.castles.includes(INIT.names[i]),
      home: INIT.homes[INIT.names[i]] || ''
    })
  );
  // соседства игры, которых нет по общим границам, — вручную; и наоборот
  const auto = autoAdjIdx(s),
    key = (a, b) => (a < b ? a + '-' + b : b + '-' + a),
    A = new Set(auto.map(([a, b]) => key(a, b))),
    O = new Set(INIT.orig.map(([a, b]) => key(a, b)));
  for (const k of O)
    if (!A.has(k)) {
      const [a, b] = k.split('-').map(Number);
      s.adjAdd.push([s.terr[a].id, s.terr[b].id]);
    }
  for (const k of A)
    if (!O.has(k)) {
      const [a, b] = k.split('-').map(Number);
      s.adjDel.push([s.terr[a].id, s.terr[b].id]);
    }
  s.terr.forEach((t, i) => {
    orient(s, t);
    t.pt0 = INIT.pt[i];
    t.sig = sigOf(s, t);
  });
  return s;
}
function sigOf(s, t) {
  return t.ring.map(n => s.nodes[n].join(',')).join(' ');
}
function ptOf(t) {
  if (t.ptc && pip(t.ptc[0], t.ptc[1], t.ring)) {
    const R = t.ring.map(P);
    let m = 1e9;
    for (let i = 0; i < R.length; i++)
      m = Math.min(m, segDist(t.ptc[0], t.ptc[1], R[i], R[(i + 1) % R.length])[0]);
    return [Math.round(t.ptc[0]), Math.round(t.ptc[1]), Math.max(10, Math.round(m))];
  }
  return t.pt0 && t.sig === sigOf(S, t) ? t.pt0 : label(t);
} // точка подписи из игры, пока форма не менялась
function maxUid() {
  UID = Math.max(UID, ...S.terr.map(t => t.id + 1));
}
function snap() {
  return JSON.stringify(S);
}
function commit(label) {
  UNDO.push(PRE);
  if (UNDO.length > 60) UNDO.shift();
  REDO = [];
  PRE = snap();
  save();
  renderAll();
  if (label) toast(label);
}
let PRE = null;
function begin() {
  PRE = PRE || snap();
}
function undo() {
  if (!UNDO.length) return toast('Нечего отменять');
  REDO.push(snap());
  S = JSON.parse(UNDO.pop());
  PRE = snap();
  tmp = null;
  if (selT && !T(selT)) selT = null;
  save();
  renderAll();
  toast('Отменено');
}
function redo() {
  if (!REDO.length) return toast('Нечего возвращать');
  UNDO.push(snap());
  S = JSON.parse(REDO.pop());
  PRE = snap();
  tmp = null;
  save();
  renderAll();
  toast('Возвращено');
}
function save() {
  try {
    localStorage.setItem(LS_KEY, snap());
    $('saved').textContent = 'Черновик сохранён в браузере · ' + new Date().toLocaleTimeString().slice(0, 5);
  } catch (e) {}
}
const T = id => S.terr.find(t => t.id === id);
const P = n => S.nodes[n];
function area(s, ring) {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = s.nodes[ring[i]],
      q = s.nodes[ring[(i + 1) % ring.length]];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}
function orient(s, t) {
  if (area(s, t.ring) < 0) t.ring.reverse();
}
function edgesOf(ring) {
  const E = [];
  for (let i = 0; i < ring.length; i++) E.push([ring[i], ring[(i + 1) % ring.length]]);
  return E;
}
function autoAdjIdx(s) {
  const M = new Map();
  s.terr.forEach((t, i) => {
    for (const [a, b] of edgesOf(t.ring)) {
      const k = a < b ? a + '-' + b : b + '-' + a;
      if (!M.has(k)) M.set(k, new Set());
      M.get(k).add(i);
    }
  });
  const R = new Set();
  for (const set of M.values()) {
    const L = [...set];
    for (let i = 0; i < L.length; i++)
      for (let j = i + 1; j < L.length; j++) {
        const a = Math.min(L[i], L[j]),
          b = Math.max(L[i], L[j]);
        R.add(a + '-' + b);
      }
  }
  return [...R].map(k => k.split('-').map(Number));
}
function pairK(a, b) {
  return a < b ? a + '-' + b : b + '-' + a;
}
// итоговое соседство по id: {key:'auto'|'add'|'del'}
function adjMap() {
  const res = new Map();
  for (const [i, j] of autoAdjIdx(S)) res.set(pairK(S.terr[i].id, S.terr[j].id), 'auto');
  for (const [a, b] of S.adjDel) {
    const k = pairK(a, b);
    if (res.get(k) === 'auto') res.set(k, 'del');
  }
  for (const [a, b] of S.adjAdd) {
    const k = pairK(a, b);
    if (!res.has(k)) res.set(k, 'add');
    else if (res.get(k) === 'del') res.set(k, 'auto');
  }
  return res;
}
function neighbors(id) {
  const out = [];
  for (const [k, v] of adjMap()) {
    if (v === 'del') continue;
    const [a, b] = k.split('-').map(Number);
    if (a === id) out.push([b, v]);
    else if (b === id) out.push([a, v]);
  }
  return out;
}
function cleanAdj() {
  const ids = new Set(S.terr.map(t => t.id));
  S.adjAdd = S.adjAdd.filter(([a, b]) => ids.has(a) && ids.has(b) && a !== b);
  S.adjDel = S.adjDel.filter(([a, b]) => ids.has(a) && ids.has(b) && a !== b);
}

// ---------- геометрия ----------
function pip(x, y, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = P(ring[i]),
      [xj, yj] = P(ring[j]);
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function segDist(px, py, a, b) {
  const [ax, ay] = a,
    [bx, by] = b,
    dx = bx - ax,
    dy = by - ay,
    L = dx * dx + dy * dy;
  let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0;
  t = Math.max(0, Math.min(1, t));
  return [Math.hypot(px - ax - t * dx, py - ay - t * dy), t];
}
function label(t) {
  // самая «глубокая» точка внутри территории (как в игре: x, y, радиус)
  const R = t.ring.map(P);
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (const [x, y] of R) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  const dist = (x, y) => {
    let m = 1e9;
    for (let i = 0; i < R.length; i++) m = Math.min(m, segDist(x, y, R[i], R[(i + 1) % R.length])[0]);
    return pip(x, y, t.ring) ? m : -m;
  };
  let best = [(x0 + x1) / 2, (y0 + y1) / 2, -1e9],
    step = Math.max(x1 - x0, y1 - y0) / 16;
  for (let gx = x0; gx <= x1; gx += step)
    for (let gy = y0; gy <= y1; gy += step) {
      const d = dist(gx, gy);
      if (d > best[2]) best = [gx, gy, d];
    }
  for (let k = 0; k < 4; k++) {
    step /= 3;
    const [bx, by] = best;
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++) {
        const d = dist(bx + i * step, by + j * step);
        if (d > best[2]) best = [bx + i * step, by + j * step, d];
      }
  }
  return [Math.round(best[0]), Math.round(best[1]), Math.max(10, Math.round(best[2]))];
}
function pathD(t) {
  return (
    'M' +
    t.ring
      .map(n =>
        P(n)
          .map(v => Math.round(v * 10) / 10)
          .join(',')
      )
      .join(' ') +
    'Z'
  );
}
function ringsWithNode(n) {
  return S.terr.filter(t => t.ring.includes(n));
}
function addNode(x, y) {
  S.nodes.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
  return S.nodes.length - 1;
}
// вставить узел n в ребро a-b у всех территорий, где есть это ребро
function insertOnEdge(a, b, n) {
  for (const t of S.terr) {
    const r = t.ring;
    for (let i = 0; i < r.length; i++) {
      const u = r[i],
        v = r[(i + 1) % r.length];
      if ((u === a && v === b) || (u === b && v === a)) {
        r.splice(i + 1, 0, n);
        break;
      }
    }
  }
}

// ---------- вид ----------
function setVB() {
  svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
  const k = view.w / svg.clientWidth;
  document.documentElement.style.setProperty('--k', k);
  gL.setAttribute('font-size', 13 * k);
  renderNodes();
}
function toMap(e) {
  const pt = svg.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  const q = pt.matrixTransform(svg.getScreenCTM().inverse());
  return [q.x, q.y];
}
function pxK() {
  return view.w / svg.clientWidth;
}
svg.addEventListener(
  'wheel',
  e => {
    e.preventDefault();
    const [mx, my] = toMap(e);
    const f = e.deltaY > 0 ? 1.15 : 1 / 1.15;
    const w = Math.min(VB0.w * 1.3, Math.max(150, view.w * f));
    const h = (w * view.h) / view.w;
    view.x = mx - ((mx - view.x) * w) / view.w;
    view.y = my - ((my - view.y) * h) / view.h;
    view.w = w;
    view.h = h;
    setVB();
  },
  { passive: false }
);
function fitView() {
  const r = svg.clientWidth / svg.clientHeight;
  view = { ...VB0 };
  if (view.w / view.h < r) {
    const w = view.h * r;
    view.x -= (w - view.w) / 2;
    view.w = w;
  } else {
    const h = view.w / r;
    view.y -= (h - view.h) / 2;
    view.h = h;
  }
  setVB();
}

// ---------- наложения ----------
function segX(p, q, r, s) {
  const o = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const d1 = o(r, s, p),
    d2 = o(r, s, q),
    d3 = o(p, q, r),
    d4 = o(p, q, s);
  return (
    ((d1 > 1e-6 && d2 < -1e-6) || (d1 < -1e-6 && d2 > 1e-6)) &&
    ((d3 > 1e-6 && d4 < -1e-6) || (d3 < -1e-6 && d4 > 1e-6))
  );
}
function bbOf(t) {
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (const n of t.ring) {
    const [x, y] = P(n);
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1];
}
function polyOverlap(a, b) {
  const A = a.ring,
    B = b.ring,
    sa = new Set(A),
    sb = new Set(B);
  for (let i = 0; i < A.length; i++) {
    const p = A[i],
      q = A[(i + 1) % A.length];
    for (let j = 0; j < B.length; j++) {
      const r = B[j],
        s = B[(j + 1) % B.length];
      if (p === r || p === s || q === r || q === s) continue;
      if (segX(P(p), P(q), P(r), P(s))) return true;
    }
  }
  const inside = (n, T, ring) => {
    const [x, y] = P(n);
    if (!pip(x, y, ring)) return false;
    for (let i = 0; i < ring.length; i++)
      if (segDist(x, y, P(ring[i]), P(ring[(i + 1) % ring.length]))[0] < 3) return false;
    return true;
  };
  for (const n of A) if (!sb.has(n) && inside(n, b, B)) return true;
  for (const n of B) if (!sa.has(n) && inside(n, a, A)) return true;
  return false;
}
let OVL = { key: null, pairs: [] };
function overlaps() {
  if (OVL.key === PRE) return OVL.pairs;
  const bb = S.terr.map(bbOf),
    out = [];
  for (let i = 0; i < S.terr.length; i++)
    for (let j = i + 1; j < S.terr.length; j++) {
      const a = bb[i],
        b = bb[j];
      if (a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1]) continue;
      if (polyOverlap(S.terr[i], S.terr[j])) out.push([S.terr[i].id, S.terr[j].id]);
    }
  OVL = { key: PRE, pairs: out };
  return out;
}
function overlapsOf(id) {
  return overlaps()
    .filter(p => p.includes(id))
    .map(p => (p[0] === id ? p[1] : p[0]));
}
// ---------- отрисовка ----------
function renderAll() {
  renderTerr();
  renderSea();
  renderAdj();
  renderNodes();
  renderTmp();
  renderSide();
  renderHint();
}
function renderTerr() {
  gT.innerHTML = '';
  gL.innerHTML = '';
  const fc = {};
  FACT.forEach(x => (fc[x.f] = x.c));
  const ov = new Set(overlaps().flat());
  for (const t of S.terr) {
    const p = mk(
      'path',
      {
        d: pathD(t),
        class:
          't' +
          (t.id === selT ? ' sel' : '') +
          (tmp && tmp.a === t.id ? ' pick' : '') +
          (ov.has(t.id) ? ' ovl' : ''),
        'data-id': t.id
      },
      gT
    );
    if (t.home) p.style.fill = hexA(fc[t.home] || '#fff', t.id === selT ? 0.5 : 0.3);
    if (showLabels) {
      const [x, y] = ptOf(t);
      const g = mk('g', { transform: `translate(${x},${y})` }, gL);
      const tx = mk('text', { class: 'lbl' }, g);
      tx.textContent = (t.castle ? '♜ ' : '') + (t.name || '(без названия)');
      if (t.home) {
        const s = mk('text', { class: 'lbl home', dy: '1.2em' }, g);
        s.textContent = 'дом: ' + t.home;
      }
    }
  }
}
function hexA(h, a) {
  const n = parseInt(h.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function renderAdj() {
  gA.innerHTML = '';
  if (mode !== 'adj') return;
  const L = new Map(S.terr.map(t => [t.id, ptOf(t)]));
  for (const [k, v] of adjMap()) {
    const [a, b] = k.split('-').map(Number);
    const p = L.get(a),
      q = L.get(b);
    if (!p || !q) continue;
    mk('line', { x1: p[0], y1: p[1], x2: q[0], y2: q[1], class: 'adj ' + v }, gA);
  }
}
function renderNodes() {
  gN.innerHTML = '';
  if (mode !== 'pts' && mode !== 'cut' && mode !== 'draw' && mode !== 'redraw') return;
  const k = pxK(),
    r = (mode === 'pts' ? 5 : 4) * k;
  const used = new Set();
  S.terr.forEach(t => t.ring.forEach(n => used.add(n)));
  for (const n of used) {
    const [x, y] = P(n);
    if (x < view.x - 50 || x > view.x + view.w + 50 || y < view.y - 50 || y > view.y + view.h + 50) continue;
    mk('circle', { cx: x, cy: y, r, class: 'n', 'data-n': n }, gN);
  }
}
function renderTmp() {
  gX.innerHTML = '';
  const k = pxK();
  renderBar();
  if (mode === 'sel' && selT && T(selT)) {
    const [x, y] = drag && drag.pin ? drag.pin.pos : ptOf(T(selT));
    const g = mk('g', { class: 'pin', transform: `translate(${x},${y}) scale(${k})` }, gX);
    mk('circle', { r: 13 }, g);
    mk('path', { d: 'M-3,7V-8M-3,-8h9l-2,3.5 2,3.5h-9', fill: 'none' }, g);
    mk('title', {}, g).textContent = 'Место для отрядов и замка в игре — можно перетащить';
  }
  if (mode === 'pts' && selN != null && S.terr.some(t => t.ring.includes(selN))) {
    const [x, y] = P(selN);
    mk('circle', { cx: x, cy: y, r: 8 * k, class: 'nsel' }, gX);
    const bx = x + 18 * k,
      by = y - 18 * k;
    const g = mk('g', { class: 'trash', transform: `translate(${bx},${by}) scale(${k})` }, gX);
    mk('circle', { r: 12 }, g);
    mk('path', { d: 'M-5,-3h10M-3.5,-3l.8,8h5.4l.8,-8M-2,-3v-2h4v2', fill: 'none' }, g);
    mk('title', {}, g).textContent = 'Удалить точку';
    g.addEventListener('mousedown', ev => {
      ev.stopPropagation();
      ev.preventDefault();
      const n = selN;
      selN = null;
      delNode(n);
    });
  }
  if (!tmp) return;
  if ((mode === 'cut' || mode === 'draw') && tmp.pts && tmp.pts.length) {
    const pts = tmp.pts.map(q => (typeof q === 'number' ? P(q) : q));
    mk(
      'polyline',
      {
        points: pts.map(p => p.join(',')).join(' ') + (tmp.mouse ? ' ' + tmp.mouse.join(',') : ''),
        class: 'draft'
      },
      gX
    );
    for (const p of pts) mk('circle', { cx: p[0], cy: p[1], r: 6 * k, class: 'dpt' }, gX);
  }
}
function renderBar() {
  const b = $('bar');
  const on = (mode === 'draw' || mode === 'cut') && tmp && tmp.pts && tmp.pts.length;
  if (!on) {
    b.style.display = 'none';
    return;
  }
  const n = tmp.pts.length;
  b.innerHTML =
    (mode === 'draw'
      ? `<button class="main" ${n < 3 ? 'disabled' : ''} onclick="finishDraw()">✓ Готово${n < 3 ? ` (ещё ${3 - n} т.)` : ''}</button>`
      : '<span>Закончите разрез щелчком по границе</span>') +
    `<button onclick="tmp.pts.pop(); if(!tmp.pts.length) tmp=null; renderAll()">↶ Убрать точку</button><button onclick="tmp=null; renderAll()">✕ Отмена</button>`;
  b.style.display = 'flex';
}
function renderHint() {
  const H = {
    sel: 'Нажмите на территорию, чтобы изменить её название, замок, родовую землю и соседей. Флажок на выбранной территории — место для отрядов и замка в игре, его можно перетащить.',
    redraw:
      'Проведите зажатой левой кнопкой новую линию от одной точки границы до другой — старый участок между ними заменится, у соседей тоже. Карту в этом режиме двигайте правой кнопкой.',
    pts: 'Тащите точки границ мышью — граница сдвинется сразу у обеих соседних территорий. Чтобы появилась новая точка, потяните прямо за линию границы в нужном месте (или щёлкните по ней дважды). Чтобы удалить точку, щёлкните по ней и нажмите корзинку рядом.',
    cut:
      tmp && tmp.pts && tmp.pts.length
        ? 'Щёлкайте внутри территории, чтобы провести линию разреза, и закончите щелчком по границе. Esc — отмена, Backspace — убрать последнюю точку.'
        : 'Щёлкните по границе территории (в любом месте), откуда начнётся разрез.',
    merge:
      tmp && tmp.a
        ? `Теперь щёлкните по соседней территории — она присоединится к «${esc(T(tmp.a).name)}». Esc — отмена.`
        : 'Щёлкните по первой территории (её название и свойства сохранятся).',
    draw: 'Ведите мышью с зажатой левой кнопкой — граница нарисуется сама, точки расставятся автоматически (можно и щелчками). У чужой границы точки прилипают к ней. Замкните у первой точки или нажмите «Готово» сверху. Карту в этом режиме двигайте правой кнопкой.',
    adj:
      tmp && tmp.a
        ? `Щёлкните по второй территории, чтобы связать её с «${esc(T(tmp.a).name)}» или разорвать связь. Esc — отмена.`
        : 'Линии показывают соседей: белые — по общей границе, зелёные пунктирные — добавлены вручную, красные — убраны вручную. Щёлкните по двум территориям, чтобы связать или разорвать.',
    sea: seaHint()
  };
  $('hint').innerHTML = H[mode];
  document
    .querySelectorAll('#tools button[data-m]')
    .forEach(b => b.classList.toggle('on', b.dataset.m === mode));
}
function renderSide() {
  const box = $('props');
  $('propsH').textContent = mode === 'sea' ? 'Морские пути' : 'Выбранная территория';
  if (mode === 'sea') {
    seaSide(box);
    return renderChecks();
  }
  const t = selT && T(selT);
  if (!t) {
    box.innerHTML = '<p class="dim">Территория не выбрана. Нажмите на неё на карте (инструмент «Выбор»).</p>';
  } else {
    const nb = neighbors(t.id)
      .map(([id, v]) => ({ id, v, n: T(id) ? T(id).name : '?' }))
      .sort((a, b) => a.n.localeCompare(b.n, 'ru'));
    box.innerHTML = `<label>Название<input id="tname" value="${esc(t.name)}"></label>
    <label class="ck"><input type="checkbox" id="tcastle" ${t.castle ? 'checked' : ''}> Замок</label>
    <label>Родовая земля фракции<select id="thome"><option value="">— нет —</option>${FACT.map(x => `<option${x.f === t.home ? ' selected' : ''}>${esc(x.f)}</option>`).join('')}</select></label>
    <div class="nb"><b>Соседи (${nb.length}):</b> ${nb.map(x => `<span class="tag ${x.v}" title="${x.v === 'add' ? 'добавлено вручную' : 'по общей границе'}">${esc(x.n)}<button onclick="toggleAdj(${t.id},${x.id})" title="Разорвать связь">×</button></span>`).join(' ') || '<span class="dim">нет</span>'}</div>
    <p class="dim">Добавить соседа — инструмент «Соседство».</p>${t.ptc ? `<button onclick="begin(); T(${t.id}).ptc=null; commit('Место для отрядов — снова по центру')">⚑ Вернуть место для отрядов в центр</button>` : ''}${
      overlapsOf(t.id).length
        ? `<p style="color:#ffb08a">Залезает на: ${overlapsOf(t.id)
            .map(i => esc(T(i).name))
            .join(', ')}</p>`
        : ''
    }
    <button class="danger" onclick="delTerr(${t.id})">Удалить территорию</button>`;
    $('tname').oninput = e => {
      begin();
      t.name = e.target.value;
      save();
      renderTerr();
      clearTimeout(window._nt);
      window._nt = setTimeout(() => {
        UNDO.push(PRE);
        REDO = [];
        PRE = snap();
        renderChecks();
      }, 600);
    };
    $('tcastle').onchange = e => {
      begin();
      t.castle = e.target.checked;
      if (!t.castle && t.home) toast('Учтите: родовая земля должна быть замком');
      commit();
    };
    $('thome').onchange = e => {
      begin();
      const f = e.target.value;
      if (f) for (const o of S.terr) if (o.home === f) o.home = '';
      t.home = f;
      if (f && !t.castle) {
        t.castle = true;
        toast('Родовая земля стала замком');
      }
      commit();
    };
  }
  renderChecks();
}
function renderChecks() {
  const W = [];
  const names = {};
  const add = (m, id) => {
    if (!W.some(w => w[0] === m)) W.push([m, id]);
  };
  for (const t of S.terr) {
    const n = (t.name || '').trim();
    if (!n) add('Есть территория без названия', t.id);
    else (names[n] = names[n] || []).push(t);
    if (t.ring.length < 3) add(`«${n}»: слишком мало точек`, t.id);
  }
  for (const [n, L] of Object.entries(names))
    if (L.length > 1) add(`Название «${n}» повторяется ${L.length} раза`, L[1].id);
  for (const x of FACT) {
    const H = S.terr.filter(t => t.home === x.f);
    if (!H.length) add(`У фракции «${x.f}» нет родовой земли`, null);
  }
  for (const t of S.terr) if (t.home && !t.castle) add(`Родовая земля «${t.name}» должна быть замком`, t.id);
  for (const [a, b] of overlaps()) add(`«${T(a).name}» и «${T(b).name}» залезают друг на друга`, a);
  for (const t of S.terr) {
    if (!neighbors(t.id).length) add(`«${t.name || 'без названия'}» ни с кем не граничит`, t.id);
  }
  $('checks').innerHTML = W.length
    ? `<b>Проверка (${W.length}):</b><ul>${W.slice(0, 30)
        .map(
          ([m, id]) =>
            `<li${id ? ` class="go" onclick="goTo(${id})" title="Показать на карте"` : ''}>${esc(m)}</li>`
        )
        .join('')}</ul>`
    : '<b class="ok">Проверка: всё в порядке ✓</b>';
  renderList();
  $('stats').textContent = `Территорий: ${S.terr.length} · замков: ${S.terr.filter(t => t.castle).length}`;
}
let toastT = null;
function toast(m) {
  const e = $('toast');
  e.textContent = m;
  e.style.opacity = 1;
  clearTimeout(toastT);
  toastT = setTimeout(() => (e.style.opacity = 0), 2600);
}

function renderList() {
  const q = ($('q').value || '').trim().toLowerCase();
  const L = S.terr
    .filter(t => !q || (t.name || '').toLowerCase().includes(q))
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ru'));
  $('list').innerHTML =
    L.map(
      t =>
        `<div class="li${t.id === selT ? ' on' : ''}" onclick="goTo(${t.id})">${t.castle ? '♜ ' : ''}${esc(t.name || '(без названия)')}${t.home ? ` <small>· ${esc(t.home)}</small>` : ''}</div>`
    ).join('') || '<div class="dim">Ничего не найдено</div>';
}
function goTo(id) {
  const t = T(id);
  if (!t) return;
  selT = id;
  if (mode !== 'sel' && mode !== 'pts') mode = 'sel';
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (const n of t.ring) {
    const [x, y] = P(n);
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  const r = svg.clientWidth / svg.clientHeight;
  let w = Math.max(500, (x1 - x0) * 2.2),
    h = w / r;
  if (h < (y1 - y0) * 2.2) {
    h = (y1 - y0) * 2.2;
    w = h * r;
  }
  view = { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h };
  setVB();
  renderAll();
}
svg.addEventListener('mousemove', e => {
  const tip = $('tip');
  const show = (txt, cls) => {
    tip.textContent = txt;
    tip.className = cls || '';
    tip.style.display = 'block';
    const W = svg.clientWidth,
      tw = tip.offsetWidth;
    tip.style.left = (e.offsetX + 16 + tw > W - 8 ? e.offsetX - 16 - tw : e.offsetX + 16) + 'px';
    tip.style.top = e.offsetY + 14 + 'px';
  };
  if (drag) {
    tip.style.display = 'none';
    return;
  }
  if (mode === 'pts') {
    if (e.target.closest('.trash')) {
      svg.style.cursor = 'pointer';
      return show('Удалить точку', 'act');
    }
    if (e.target.dataset && e.target.dataset.n != null) {
      svg.style.cursor = 'grab';
      return show('Тащите точку · щелчок — удалить', 'act');
    }
    const [x, y] = toMap(e);
    if (nearestEdge(x, y, 6 * pxK())) {
      svg.style.cursor = 'copy';
      return show('Потяните — здесь появится новая точка', 'act');
    }
    svg.style.cursor = '';
  } else if (mode === 'draw' || mode === 'cut') {
    const [x, y] = toMap(e);
    const k = pxK();
    svg.style.cursor = 'crosshair';
    if (nearestNode(x, y, 10 * k) != null || nearestEdge(x, y, 8 * k))
      return show(
        mode === 'draw'
          ? tmp &&
            tmp.pts &&
            tmp.pts.length >= 3 &&
            (() => {
              const f = tmp.pts[0],
                fp = typeof f === 'number' ? P(f) : f;
              return Math.hypot(fp[0] - x, fp[1] - y) <= 12 * k;
            })()
            ? 'Щёлкните, чтобы замкнуть территорию'
            : 'Точка прилипнет к границе'
          : tmp && tmp.pts && tmp.pts.length
            ? 'Щёлкните, чтобы закончить разрез здесь'
            : 'Щёлкните, чтобы начать разрез здесь',
        'act'
      );
  } else svg.style.cursor = '';
  const p = e.target.closest && e.target.closest('[data-id]');
  if (p) {
    const t = T(+p.dataset.id);
    tip.textContent = t ? t.name || '(без названия)' : '';
    tip.style.left = e.offsetX + 14 + 'px';
    tip.style.top = e.offsetY + 12 + 'px';
    tip.style.display = t ? 'block' : 'none';
  } else tip.style.display = 'none';
});
svg.addEventListener('mouseleave', () => {
  $('tip').style.display = 'none';
});
function help(show) {
  $('help').style.display = show ? 'flex' : 'none';
  if (!show)
    try {
      localStorage.setItem('map_editor_help', '1');
    } catch (e) {}
}
// ---------- действия ----------
function setMode(m) {
  mode = m;
  tmp = null;
  seaPick = null;
  selN = null;
  renderAll();
}
function delTerr(id) {
  const t = T(id);
  if (!confirm(`Удалить территорию «${t.name}»? Отменить можно кнопкой «Отменить».`)) return;
  begin();
  S.terr = S.terr.filter(x => x.id !== id);
  cleanAdj();
  selT = null;
  commit('Территория удалена');
}
function toggleAdj(a, b) {
  begin();
  const k = pairK(a, b),
    cur = adjMap().get(k);
  if (cur === 'auto') {
    S.adjDel.push([a, b]);
  } else if (cur === 'add') {
    S.adjAdd = S.adjAdd.filter(([x, y]) => pairK(x, y) !== k);
  } else if (cur === 'del') {
    S.adjDel = S.adjDel.filter(([x, y]) => pairK(x, y) !== k);
  } else S.adjAdd.push([a, b]);
  const now = adjMap().get(k);
  commit(
    now && now !== 'del'
      ? `«${T(a).name}» и «${T(b).name}» теперь соседи`
      : `Связь «${T(a).name}» — «${T(b).name}» разорвана`
  );
}
function nearestNode(x, y, rad, only) {
  let best = null,
    bd = rad;
  const cand = only ? only : S.terr.flatMap(t => t.ring);
  for (const n of cand) {
    const d = Math.hypot(P(n)[0] - x, P(n)[1] - y);
    if (d < bd) {
      bd = d;
      best = n;
    }
  }
  return best;
}
function nearestEdge(x, y, rad) {
  let best = null,
    bd = rad;
  for (const t of S.terr) {
    const r = t.ring;
    for (let i = 0; i < r.length; i++) {
      const a = r[i],
        b = r[(i + 1) % r.length];
      const [d, u] = segDist(x, y, P(a), P(b));
      if (d < bd && u > 0.02 && u < 0.98) {
        bd = d;
        best = { a, b, u };
      }
    }
  }
  return best;
}
function terrAt(x, y) {
  for (let i = S.terr.length - 1; i >= 0; i--) if (pip(x, y, S.terr[i].ring)) return S.terr[i];
  return null;
}
// --- разрез
function finishCut(endNode) {
  const pts = tmp.pts,
    A = pts[0],
    B = endNode,
    mid = pts.slice(1);
  if (A === B && !mid.length) {
    tmp = null;
    renderTmp();
    return;
  }
  const cand = S.terr.filter(t => t.ring.includes(A) && t.ring.includes(B));
  const probe = mid.length ? mid[0] : [(P(A)[0] + P(B)[0]) / 2, (P(A)[1] + P(B)[1]) / 2];
  const t = cand.find(t => pip(probe[0], probe[1], t.ring));
  if (!t) {
    toast('Разрез должен идти внутри одной территории от границы до границы');
    tmp = null;
    renderAll();
    return;
  }
  begin();
  const ids = mid.map(p => addNode(p[0], p[1]));
  const r = t.ring,
    ia = r.indexOf(A),
    ib = r.indexOf(B);
  if (ia === ib) {
    toast('Начало и конец разреза совпадают');
    tmp = null;
    renderAll();
    return;
  }
  const walk = (i, j) => {
    const o = [];
    for (let k = i; ; k = (k + 1) % r.length) {
      o.push(r[k]);
      if (k === j) break;
    }
    return o;
  };
  const r1 = walk(ia, ib).concat([...ids].reverse()),
    r2 = walk(ib, ia).concat(ids);
  if (r1.length < 3 || r2.length < 3) {
    toast('Получилась слишком маленькая часть');
    tmp = null;
    renderAll();
    return;
  }
  t.ring = r1;
  orient(S, t);
  const nt = { id: UID++, name: t.name + ' (2)', ring: r2, castle: false, home: '' };
  orient(S, nt);
  S.terr.push(nt);
  // ручные связи старой территории копируем и новой
  for (const [a, b] of S.adjAdd.slice())
    if (a === t.id || b === t.id) S.adjAdd.push([nt.id, a === t.id ? b : a]);
  tmp = null;
  selT = nt.id;
  commit(`«${t.name}» разделена. Новая часть — «${nt.name}», переименуйте её справа`);
  mode = 'sel';
  renderAll();
}
// --- объединение
function mergeTerr(a, b) {
  const A = T(a),
    B = T(b);
  const ea = edgesOf(A.ring),
    eb = edgesOf(B.ring);
  const set = new Set(eb.map(([u, v]) => u + '>' + v));
  const shared = ea.filter(([u, v]) => set.has(v + '>' + u));
  if (!shared.length) {
    toast('Эти территории не имеют общей границы');
    return false;
  }
  const sh = new Set(shared.flatMap(([u, v]) => [u + '>' + v, v + '>' + u]));
  const rest = ea.concat(eb).filter(([u, v]) => !sh.has(u + '>' + v));
  const nx = new Map();
  for (const [u, v] of rest) {
    if (nx.has(u)) {
      toast('Не получается объединить: границы касаются в нескольких местах');
      return false;
    }
    nx.set(u, v);
  }
  const loops = [];
  const seen = new Set();
  for (const [u] of rest) {
    if (seen.has(u)) continue;
    const L = [];
    let c = u,
      g = 0;
    while (!seen.has(c) && g++ < 100000) {
      seen.add(c);
      L.push(c);
      c = nx.get(c);
      if (c == null) break;
    }
    loops.push(L);
  }
  if (loops.length !== 1) {
    toast('Не получается объединить: внутри получилась бы дыра или две части');
    return false;
  }
  begin();
  A.ring = loops[0];
  orient(S, A);
  A.castle = A.castle || B.castle;
  if (!A.home) A.home = B.home;
  for (const p of S.adjAdd) for (let i = 0; i < 2; i++) if (p[i] === b) p[i] = a;
  for (const p of S.adjDel) for (let i = 0; i < 2; i++) if (p[i] === b) p[i] = a;
  S.terr = S.terr.filter(t => t.id !== b);
  cleanAdj();
  selT = a;
  commit(`«${B.name}» присоединена к «${A.name}»`);
  return true;
}
// --- рисование
function drawAdd(x, y, snapR) {
  const k = pxK();
  if (tmp.pts.length >= 3) {
    const f = tmp.pts[0],
      fp = typeof f === 'number' ? P(f) : f;
    if (Math.hypot(fp[0] - x, fp[1] - y) <= 18 * k) return finishDraw();
  } // щелчок по первой точке замыкает контур
  let n = nearestNode(x, y, snapR || 10 * k);
  if (n == null) {
    const e = nearestEdge(x, y, snapR || 8 * k);
    if (e) {
      begin();
      n = addNode(x, y);
      insertOnEdge(e.a, e.b, n);
    }
  }
  const pts = tmp.pts;
  if (n != null && pts.length && n === pts[0] && pts.length >= 3) return finishDraw();
  // вдоль существующей границы между двумя узлами
  const prev = pts[pts.length - 1];
  if (n != null && typeof prev === 'number' && prev !== n) {
    let best = null;
    for (const t of S.terr) {
      const r = t.ring,
        i = r.indexOf(prev),
        j = r.indexOf(n);
      if (i < 0 || j < 0) continue;
      const f = [],
        bk = [];
      for (let q = i; q !== j; q = (q + 1) % r.length) f.push(r[q]);
      for (let q = i; q !== j; q = (q - 1 + r.length) % r.length) bk.push(r[q]);
      const path = (f.length <= bk.length ? f : bk).slice(1);
      if (!best || path.length < best.length) best = path;
    }
    if (best && best.length) pts.push(...best);
  }
  pts.push(n != null ? n : [x, y]);
  renderTmp();
}
// упрощение линии от руки: оставляем только точки, где линия заметно поворачивает
function rdp(pts, eps) {
  if (pts.length < 3) return pts;
  let dm = 0,
    id = 0;
  const a = pts[0],
    b = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) {
    const d = segDist(pts[i][0], pts[i][1], a, b)[0];
    if (d > dm) {
      dm = d;
      id = i;
    }
  }
  if (dm > eps) {
    const l = rdp(pts.slice(0, id + 1), eps),
      r = rdp(pts.slice(id), eps);
    return l.slice(0, -1).concat(r);
  }
  return [a, b];
}
function freehandDone(stroke) {
  const k = pxK(),
    R = 12 * k;
  if (!tmp) tmp = { pts: [] };
  const n0 = tmp.pts.length;
  const f0 = n0 ? (typeof tmp.pts[0] === 'number' ? P(tmp.pts[0]) : tmp.pts[0]) : stroke[0],
    last = stroke[stroke.length - 1],
    near = p => Math.hypot(p[0] - f0[0], p[1] - f0[1]) <= 24 * k;
  // делим линию на куски: «вдоль чужой границы» и «свободно»
  const onB = p => nearestNode(p[0], p[1], R) != null || !!nearestEdge(p[0], p[1], R);
  const runs = [];
  for (const p of stroke) {
    const b = onB(p);
    if (!runs.length || runs[runs.length - 1].b !== b) runs.push({ b, pts: [] });
    runs[runs.length - 1].pts.push(p);
  }
  const seq = [];
  for (const r of runs) {
    if (r.b) {
      // вдоль границы: точки цепляются к ней, а между ними линия идёт по самой границе
      let acc = 0;
      seq.push({ p: r.pts[0], snap: true });
      for (let i = 1; i < r.pts.length; i++) {
        acc += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]);
        if (acc >= 40 * k) {
          seq.push({ p: r.pts[i], snap: true });
          acc = 0;
        }
      }
      if (r.pts.length > 1) seq.push({ p: r.pts[r.pts.length - 1], snap: true });
    } else {
      const sp = rdp(r.pts, 5 * k);
      const o = [sp[0]];
      for (const p of sp.slice(1)) {
        const q = o[o.length - 1];
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= 14 * k) o.push(p);
      }
      for (const p of o) seq.push({ p, snap: false });
    }
  }
  const closing = near(last) && n0 + seq.length >= 4;
  let items = seq;
  if (closing) {
    items = seq.slice(n0 ? 0 : 1);
    while (items.length && near(items[items.length - 1].p)) items.pop();
    if (!n0) drawAdd(seq[0].p[0], seq[0].p[1], seq[0].snap ? R : 0);
  }
  for (const it of items) {
    if (mode !== 'draw' || !tmp) return;
    drawAdd(it.p[0], it.p[1], it.snap ? R : 0);
  }
  if (mode === 'draw' && tmp) {
    if (closing && tmp.pts.length >= 3) return finishDraw();
    toast(`Линия: ${tmp.pts.length - n0} точек. Продолжайте или замкните у первой точки`);
    renderAll();
  }
}
// --- склейка точки при отпускании рядом с чужой точкой или границей
function snapTarget(n, x, y) {
  const k = pxK();
  let best = null,
    bd = 10 * k;
  const mine = ringsWithNode(n);
  for (const t of S.terr)
    for (const m of t.ring) {
      if (m === n) continue;
      const d = Math.hypot(P(m)[0] - x, P(m)[1] - y);
      if (d < bd) {
        bd = d;
        best = { node: m };
      }
    }
  if (best) return best;
  let be = null;
  bd = 10 * k;
  for (const t of S.terr) {
    const r = t.ring;
    for (let i = 0; i < r.length; i++) {
      const a = r[i],
        b = r[(i + 1) % r.length];
      if (a === n || b === n) continue;
      const [d, u] = segDist(x, y, P(a), P(b));
      if (d < bd && u > 0.02 && u < 0.98) {
        bd = d;
        const A = P(a),
          B = P(b);
        be = { a, b, pos: [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u] };
      }
    }
  }
  return be;
}
function applySnap(n, tg) {
  if (tg.node != null) {
    const m = tg.node;
    const nr = S.terr.map(t => {
      if (!t.ring.includes(n)) return t.ring;
      const i = t.ring.indexOf(n),
        j = t.ring.indexOf(m),
        L = t.ring.length;
      if (j >= 0 && !(Math.abs(i - j) === 1 || Math.abs(i - j) === L - 1)) return null;
      const r = t.ring.map(x => (x === n ? m : x));
      return r.filter((x, q) => x !== r[(q + 1) % r.length]);
    });
    if (nr.some(r => !r || r.length < 3)) return 'Эти точки склеить нельзя — территория бы сломалась';
    S.terr.forEach((t, i) => (t.ring = nr[i]));
    return 'merged';
  }
  S.nodes[n] = [Math.round(tg.pos[0] * 10) / 10, Math.round(tg.pos[1] * 10) / 10];
  for (const t of S.terr) {
    if (t.ring.includes(n)) continue;
    const r = t.ring;
    for (let i = 0; i < r.length; i++) {
      const u = r[i],
        v = r[(i + 1) % r.length];
      if ((u === tg.a && v === tg.b) || (u === tg.b && v === tg.a)) {
        r.splice(i + 1, 0, n);
        break;
      }
    }
  }
  return 'edge';
}
// --- перерисовать участок существующей границы линией от руки
function redrawDone(stroke) {
  const k = pxK(),
    R = 14 * k;
  begin();
  const save = snap();
  const fail = m => {
    S = JSON.parse(save);
    toast(m);
    renderAll();
  };
  const end = p => {
    let n = nearestNode(p[0], p[1], R);
    if (n == null) {
      const e = nearestEdge(p[0], p[1], R);
      if (e) {
        const A = P(e.a),
          B = P(e.b);
        n = addNode(A[0] + (B[0] - A[0]) * e.u, A[1] + (B[1] - A[1]) * e.u);
        insertOnEdge(e.a, e.b, n);
      }
    }
    return n;
  };
  const A = end(stroke[0]),
    B = end(stroke[stroke.length - 1]);
  if (A == null || B == null)
    return fail('Начните и закончите линию прямо на границе, которую хотите перерисовать');
  if (A === B) return fail('Начало и конец линии совпали');
  const samp = stroke.filter((_, i) => i % 3 === 0);
  let best = null;
  for (const t of S.terr) {
    const r = t.ring,
      i = r.indexOf(A),
      j = r.indexOf(B);
    if (i < 0 || j < 0) continue;
    for (const dir of [1, -1]) {
      const path = [];
      for (let q = i; ; q = (q + dir + r.length) % r.length) {
        path.push(r[q]);
        if (q === j) break;
      }
      let sc = 0;
      for (const p of samp) {
        let m = 1e9;
        for (let z = 0; z < path.length - 1; z++)
          m = Math.min(m, segDist(p[0], p[1], P(path[z]), P(path[z + 1]))[0]);
        sc += m;
      }
      sc /= samp.length;
      if (!best || sc < best.sc) best = { sc, path };
    }
  }
  if (!best) return fail('Начало и конец должны лежать на границе одной территории');
  const old = best.path;
  let pts = rdp(stroke, 5 * k).slice(1, -1);
  const o = [];
  for (const p of pts) {
    const q = o.length ? o[o.length - 1] : P(A);
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= 14 * k) o.push(p);
  }
  const ids = o.map(p => addNode(p[0], p[1]));
  let n = 0;
  const seqAt = (r, start, dir, seq) =>
    seq.every((x, q) => r[(start + dir * q + r.length * seq.length) % r.length] === x);
  for (const t of S.terr) {
    const r = t.ring,
      i = r.indexOf(A);
    if (i < 0) continue;
    for (const dir of [1, -1]) {
      if (!seqAt(r, i, dir, old)) continue;
      const L = r.length,
        keep = []; // соберём кольцо заново: от B по кругу до A, затем новые точки
      const idx = q => (i + dir * q + L * old.length * 2) % L;
      const outside = [];
      for (let q = old.length - 1; q <= L; q++) outside.push(r[idx(q)]); // B ... A (без внутренних старых)
      const nr = outside.concat(ids);
      t.ring = dir === 1 ? nr : nr.reverse();
      orient(S, t);
      n++;
      break;
    }
  }
  if (!n) return fail('Не нашёл этот участок границы');
  if (S.terr.some(t => t.ring.length < 3 || new Set(t.ring).size !== t.ring.length))
    return fail('Так перерисовать нельзя — территория бы сломалась');
  commit(n > 1 ? 'Участок границы перерисован у обеих территорий' : 'Участок границы перерисован');
}
function finishDraw() {
  const pts = tmp.pts;
  if (pts.length < 3) {
    toast('Нужно хотя бы 3 точки');
    return;
  }
  begin();
  const ring = pts.map(q => (typeof q === 'number' ? q : addNode(q[0], q[1])));
  const uniq = ring.filter((n, i) => ring.indexOf(n) === i);
  const nt = { id: UID++, name: 'Новая территория', ring: uniq, castle: false, home: '' };
  orient(S, nt);
  S.terr.push(nt);
  tmp = null;
  selT = nt.id;
  mode = 'sel';
  commit('Новая территория создана — задайте ей название справа');
  const ov = overlapsOf(nt.id);
  if (ov.length)
    setTimeout(
      () =>
        toast(
          `Внимание: новая территория залезает на ${ov.map(i => '«' + T(i).name + '»').join(', ')}. Подправьте границу или перерисуйте участок.`
        ),
      50
    );
}

// ---------- мышь ----------
let drag = null;
svg.addEventListener('contextmenu', e => {
  e.preventDefault();
  if (window._noCtx) return;
  if (mode === 'pts' && e.target.dataset.n != null) {
    delNode(+e.target.dataset.n);
  }
});
function delNode(n) {
  const L = ringsWithNode(n);
  if (L.some(t => t.ring.length <= 3)) return toast('Нельзя: у территории останется меньше 3 точек');
  begin();
  for (const t of L) t.ring = t.ring.filter(x => x !== n);
  commit('Точка удалена');
}
svg.addEventListener('mousedown', e => {
  if (e.button === 1 || e.button === 2) {
    e.preventDefault();
    drag = {
      pan: true,
      sx: e.clientX,
      sy: e.clientY,
      vx: view.x,
      vy: view.y,
      moved: false,
      right: e.button === 2
    };
    return;
  }
  const [x, y] = toMap(e);
  if (mode === 'sel' && e.target.closest && e.target.closest('.pin')) {
    begin();
    drag = { pin: { id: selT, pos: ptOf(T(selT)).slice(0, 2) }, moved: false, sx: e.clientX, sy: e.clientY };
    return;
  }
  if (mode === 'redraw') {
    drag = { free: [[x, y]], redraw: true, sx: e.clientX, sy: e.clientY, moved: false };
    return;
  }
  if (mode === 'pts' && e.target.dataset.n != null) {
    begin();
    drag = { node: +e.target.dataset.n, moved: false, sx: e.clientX, sy: e.clientY };
    return;
  }
  if (mode === 'pts') {
    const ed = nearestEdge(x, y, 6 * pxK());
    if (ed) {
      begin();
      drag = { edge: ed, x, y, moved: false, sx: e.clientX, sy: e.clientY };
      return;
    }
  } // потянул за линию границы — появится новая точка
  if (mode === 'draw') {
    drag = { free: [[x, y]], sx: e.clientX, sy: e.clientY, moved: false };
    return;
  } // рисование от руки
  drag = { pan: true, sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false };
});
window.addEventListener('mousemove', e => {
  if (drag) {
    const dx = e.clientX - drag.sx,
      dy = e.clientY - drag.sy;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    if (drag.free && drag.moved && drag.redraw) {
      const p = toMap(e);
      drag.free.push(p);
      gX.innerHTML = '';
      mk('polyline', { points: drag.free.map(p => p.join(',')).join(' '), class: 'draft' }, gX);
      return;
    }
    if (drag.free && drag.moved) {
      const p = toMap(e),
        q = drag.free[drag.free.length - 1];
      const f0 =
        tmp && tmp.pts && tmp.pts.length
          ? typeof tmp.pts[0] === 'number'
            ? P(tmp.pts[0])
            : tmp.pts[0]
          : drag.free[0];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 2 * pxK()) drag.free.push(p);
      const pts = ((tmp && tmp.pts) || []).map(q => (typeof q === 'number' ? P(q) : q)).concat(drag.free);
      gX.innerHTML = '';
      mk('polyline', { points: pts.map(p => p.join(',')).join(' '), class: 'draft' }, gX);
      const k = pxK();
      const close = drag.free.length > 8 && Math.hypot(p[0] - f0[0], p[1] - f0[1]) <= 24 * k;
      mk('circle', { cx: f0[0], cy: f0[1], r: (close ? 14 : 7) * k, class: close ? 'dclose' : 'dpt' }, gX);
      svg.style.cursor = close ? 'cell' : 'crosshair';
      return;
    }
    if (drag.pin && drag.moved) {
      drag.pin.pos = toMap(e);
      renderTmp();
      return;
    }
    if (drag.pan && drag.moved) {
      const k = pxK();
      view.x = drag.vx - dx * k;
      view.y = drag.vy - dy * k;
      setVB();
    } else if (drag.edge && drag.moved) {
      const n = addNode(drag.x, drag.y);
      insertOnEdge(drag.edge.a, drag.edge.b, n);
      drag.node = n;
      drag.edge = null;
      renderNodes();
    }
    if (drag.node != null && drag.moved) {
      const [x, y] = toMap(e);
      S.nodes[drag.node] = [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
      for (const t of ringsWithNode(drag.node)) {
        const p = gT.querySelector(`[data-id="${t.id}"]`);
        if (p) p.setAttribute('d', pathD(t));
      }
      const c = gN.querySelector(`[data-n="${drag.node}"]`);
      if (c) {
        c.setAttribute('cx', x);
        c.setAttribute('cy', y);
      }
      const tg = snapTarget(drag.node, x, y);
      gX.querySelectorAll('.snapc').forEach(z => z.remove());
      if (tg) {
        const sp = tg.node != null ? P(tg.node) : tg.pos;
        mk('circle', { cx: sp[0], cy: sp[1], r: 11 * pxK(), class: 'snapc' }, gX);
      }
    }
    return;
  }
  if (
    (mode === 'cut' || mode === 'draw') &&
    tmp &&
    tmp.pts &&
    tmp.pts.length &&
    e.target.closest &&
    e.target.closest('svg')
  ) {
    tmp.mouse = toMap(e);
    renderTmp();
  }
});
window.addEventListener('mouseup', e => {
  if (!drag) return;
  const d = drag;
  drag = null;
  if (d.pin) {
    if (d.moved) {
      const t = T(d.pin.id),
        [x, y] = d.pin.pos;
      if (t && pip(x, y, t.ring)) {
        t.ptc = [Math.round(x), Math.round(y)];
        commit('Место для отрядов перенесено');
      } else {
        toast('Место для отрядов должно быть внутри территории');
        renderTmp();
      }
    }
    return;
  }
  if (d.node != null) {
    if (d.moved) {
      selN = d.node;
      const [x, y] = P(d.node),
        tg = snapTarget(d.node, x, y);
      let msg = null;
      if (tg) {
        msg = applySnap(d.node, tg);
        if (msg === 'merged') selN = tg.node;
      }
      commit(
        msg === 'merged'
          ? 'Точка приклеена к соседней точке'
          : msg === 'edge'
            ? 'Точка приклеена к соседней границе'
            : msg || undefined
      );
    } else {
      PRE = snap();
      selN = d.node;
      renderTmp();
    }
    return;
  }
  if (d.edge && !d.moved) {
    PRE = snap(); /* просто щелчок по линии — ниже обычная обработка */
  }
  if (d.free) {
    if (d.moved && d.free.length > 2) {
      if (d.redraw) redrawDone(d.free);
      else freehandDone(d.free);
      return;
    }
    if (d.redraw) return;
  }
  if (d.right && d.moved) {
    window._noCtx = true;
    setTimeout(() => (window._noCtx = false), 50);
  }
  if (d.moved || e.button !== 0) return;
  if (!e.target.closest || !e.target.closest('#map')) return;
  const now = Date.now();
  if (
    mode === 'pts' &&
    now - lastClk.t < 450 &&
    Math.hypot(e.clientX - lastClk.x, e.clientY - lastClk.y) < 8
  ) {
    lastClk = { t: 0, x: 0, y: 0 };
    return addPointAt(e);
  }
  lastClk = { t: now, x: e.clientX, y: e.clientY };
  clickMap(e);
});
let lastClk = { t: 0, x: 0, y: 0 };
function addPointAt(e) {
  if (mode !== 'pts') return;
  const [x, y] = toMap(e);
  const ed = nearestEdge(x, y, 10 * pxK());
  if (!ed) return toast('Чтобы добавить точку, щёлкните дважды прямо по линии границы');
  begin();
  const n = addNode(x, y);
  insertOnEdge(ed.a, ed.b, n);
  commit('Точка добавлена — её можно тащить');
}
function clickMap(e) {
  const [x, y] = toMap(e);
  const k = pxK();
  if (mode === 'sea') return seaClick(x, y);
  if (mode === 'sel' || (mode === 'pts' && !e.target.dataset.n)) {
    const t = terrAt(x, y);
    if (mode === 'pts' && !t) return;
    selT = t ? t.id : null;
    renderTerr();
    renderSide();
    return;
  }
  if (mode === 'merge') {
    const t = terrAt(x, y);
    if (!t) return;
    if (!tmp || !tmp.a) {
      tmp = { a: t.id };
      renderTerr();
      renderHint();
      return;
    }
    if (t.id === tmp.a) {
      tmp = null;
      renderTerr();
      renderHint();
      return;
    }
    if (confirm(`Объединить «${T(tmp.a).name}» и «${t.name}» в одну территорию «${T(tmp.a).name}»?`)) {
      const a = tmp.a;
      tmp = null;
      if (!mergeTerr(a, t.id)) renderAll();
    } else {
      tmp = null;
      renderAll();
    }
    return;
  }
  if (mode === 'adj') {
    const t = terrAt(x, y);
    if (!t) return;
    if (!tmp || !tmp.a) {
      tmp = { a: t.id };
      renderTerr();
      renderHint();
      return;
    }
    if (t.id !== tmp.a) toggleAdj(tmp.a, t.id);
    tmp = null;
    renderAll();
    return;
  }
  if (mode === 'cut') {
    let n = nearestNode(x, y, 10 * k);
    if (n == null) {
      const ed = nearestEdge(x, y, 8 * k);
      if (ed) {
        begin();
        n = addNode(x, y);
        insertOnEdge(ed.a, ed.b, n);
      }
    } // можно начинать и заканчивать в любом месте границы
    if (!tmp || !tmp.pts) {
      if (n == null) return toast('Начните разрез на границе территории');
      tmp = { pts: [n] };
      renderAll();
      return;
    }
    if (n != null) return finishCut(n);
    tmp.pts.push([x, y]);
    renderTmp();
    return;
  }
  if (mode === 'draw') {
    if (!tmp) tmp = { pts: [] };
    drawAdd(x, y);
    renderHint();
    return;
  }
}
window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    e.shiftKey ? redo() : undo();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    redo();
    return;
  }
  if (e.key === 'Escape') {
    if ($('help').style.display === 'flex') return help(false);
    tmp = null;
    renderAll();
  }
  const M = { 1: 'sel', 2: 'pts', 3: 'cut', 4: 'merge', 5: 'draw', 6: 'adj', 7: 'redraw', 8: 'sea' };
  if (M[e.key] && !e.ctrlKey) setMode(M[e.key]);
  if ((e.key === 'Delete' || e.key === 'Backspace') && mode === 'pts' && selN != null) {
    e.preventDefault();
    const n = selN;
    selN = null;
    delNode(n);
    return;
  }
  if (e.key === 'Delete' && mode === 'sel' && selT) delTerr(selT);
  if (e.key.toLowerCase() === 'f' && selT) goTo(selT);
  if (e.key === 'Backspace' && tmp && tmp.pts && tmp.pts.length) {
    e.preventDefault();
    tmp.pts.pop();
    if (!tmp.pts.length && mode === 'cut') tmp = null;
    renderAll();
  }
  if (e.key === 'Enter' && mode === 'draw' && tmp && tmp.pts) finishDraw();
});

// ---------- фон карты ----------
let BG = null; // {data, fit:'meet'|'none', w, h}
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('map_editor', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idbSet(k, v) {
  try {
    const db = await idb();
    await new Promise((res, rej) => {
      const tx = db.transaction('kv', 'readwrite');
      v == null ? tx.objectStore('kv').delete(k) : tx.objectStore('kv').put(v, k);
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
  } catch (e) {
    toast('Не удалось сохранить фон в браузере');
  }
}
async function idbGet(k) {
  try {
    const db = await idb();
    return await new Promise(res => {
      const q = db.transaction('kv').objectStore('kv').get(k);
      q.onsuccess = () => res(q.result);
      q.onerror = () => res(null);
    });
  } catch (e) {
    return null;
  }
}
function applyBG() {
  const im = document.querySelector('#map image');
  if (BG && BG.data) {
    im.setAttribute('href', BG.data);
    im.setAttribute('preserveAspectRatio', BG.fit === 'none' ? 'none' : 'xMidYMid meet');
  } else {
    im.setAttribute('href', 'map.jpg?v=a1d1c87f');
    im.setAttribute('preserveAspectRatio', 'none');
  }
  $('bginfo').innerHTML =
    BG && BG.data
      ? `Своя картинка ${BG.w}×${BG.h}${BG.w < 2560 ? ' <span style="color:#ffb08a">— маловато, лучше от 2560 в ширину</span>' : ''}`
      : 'Стандартная карта Средиземья';
  $('bgfit').value = (BG && BG.fit) || 'meet';
  $('bgfit').disabled = !(BG && BG.data);
}
function loadBG(f) {
  if (!/^image\//.test(f.type)) return alert('Это не картинка. Подойдут JPG, PNG или WEBP.');
  const r = new FileReader();
  r.onload = () => {
    const img = new Image();
    img.onload = () => {
      BG = { data: r.result, fit: 'meet', w: img.naturalWidth, h: img.naturalHeight };
      idbSet('bg', BG);
      applyBG();
      toast('Фон заменён. Чтобы рисовать территории с нуля, нажмите «Рисовать с нуля».');
    };
    img.onerror = () => alert('Не получилось открыть картинку');
    img.src = r.result;
  };
  r.readAsDataURL(f);
}
function setFit(v) {
  if (!BG) return;
  BG.fit = v;
  idbSet('bg', BG);
  applyBG();
}
function resetBG() {
  if (!BG) return;
  if (!confirm('Вернуть стандартную карту Средиземья в качестве фона?')) return;
  BG = null;
  idbSet('bg', null);
  applyBG();
  toast('Вернулся стандартный фон');
}
// ---------- файл ----------
function exportData() {
  // сжатый вид: только используемые узлы, территории с центрами
  const used = [...new Set(S.terr.flatMap(t => t.ring))],
    map = new Map(used.map((n, i) => [n, i]));
  const out = {
    format: 'middle-earth-map',
    v: 1,
    saved: new Date().toISOString(),
    nodes: used.map(n => P(n)),
    territories: S.terr.map(t => ({
      name: t.name.trim(),
      ring: t.ring.map(n => map.get(n)),
      castle: !!t.castle,
      home: t.home || null,
      pt: ptOf(t)
    })),
    adjacency: []
  };
  const idx = new Map(S.terr.map((t, i) => [t.id, i]));
  for (const [k, v] of adjMap()) {
    if (v === 'del') continue;
    const [a, b] = k.split('-').map(Number);
    out.adjacency.push([idx.get(a), idx.get(b)]);
  }
  if (BG && BG.data) out.background = { data: BG.data, fit: BG.fit, w: BG.w, h: BG.h };
  out.manual = {
    add: S.adjAdd.map(([a, b]) => [idx.get(a), idx.get(b)]),
    del: S.adjDel.map(([a, b]) => [idx.get(a), idx.get(b)])
  };
  out.seaRoutes = seaExport();
  return out;
}
function download() {
  const data = exportData();
  const W = document.querySelector('#checks li');
  if (W && !confirm('В проверке есть замечания. Всё равно сохранить файл? (Его можно доделать позже.)'))
    return;
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'karta-' + new Date().toISOString().slice(0, 10) + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Файл сохранён — отправьте его Андрею');
}
function importFile(f) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (d.format !== 'middle-earth-map') throw 0;
      begin();
      S = {
        v: 1,
        nodes: d.nodes,
        terr: d.territories.map(t => ({
          id: UID++,
          name: t.name,
          ring: t.ring,
          castle: t.castle,
          home: t.home || '',
          pt0: t.pt
        })),
        adjAdd: [],
        adjDel: []
      };
      S.terr.forEach(t => (t.sig = sigOf(S, t)));
      const ids = S.terr.map(t => t.id);
      S.adjAdd = ((d.manual && d.manual.add) || []).map(([a, b]) => [ids[a], ids[b]]);
      S.adjDel = ((d.manual && d.manual.del) || []).map(([a, b]) => [ids[a], ids[b]]);
      S.sea = seaImport(d.seaRoutes);
      if (d.background && d.background.data) {
        BG = d.background;
        idbSet('bg', BG);
      }
      applyBG();
      selT = null;
      commit('Файл карты открыт');
    } catch (e) {
      alert('Это не файл редактора карты.');
    }
  };
  r.readAsText(f);
}
function blankMap() {
  if (
    !confirm(
      'Убрать все территории и рисовать карту с нуля? Останется только картинка Средиземья. Вернуть можно кнопкой «Отменить» или «Начать с карты игры».'
    )
  )
    return;
  begin();
  S = { v: 1, nodes: [], terr: [], adjAdd: [], adjDel: [], sea: [] };
  selT = null;
  selN = null;
  mode = 'draw';
  tmp = null;
  commit('Чистая карта — обводите территории инструментом «Нарисовать»');
  fitView();
}
async function openOld() {
  if (
    !confirm(
      'Открыть старую карту игры (88 территорий)? Текущий черновик заменится, вернуть можно кнопкой «Отменить».'
    )
  )
    return;
  try {
    const r = await fetch('tools/map-old/karta-staraya.json');
    if (!r.ok) throw 0;
    const f = new File([await r.text()], 'old.json');
    importFile(f);
  } catch (e) {
    alert('Не получилось загрузить старую карту');
  }
}
function resetMap() {
  if (
    !confirm(
      'Начать заново с карты, которая сейчас в игре? Текущий черновик пропадёт (отменить можно кнопкой «Отменить»).'
    )
  )
    return;
  begin();
  UID = 1;
  S = fromInit();
  selT = null;
  commit('Загружена карта из игры');
}

// ---------- старт ----------
(function () {
  let d = null;
  try {
    d = JSON.parse(localStorage.getItem(LS_KEY));
  } catch (e) {}
  S = d && d.terr ? d : fromInit();
  maxUid();
  seaInit();
  PRE = snap();
  fitView();
  renderAll();
  applyBG();
  idbGet('bg').then(v => {
    if (v && v.data) {
      BG = v;
      applyBG();
    }
  });
  if (d && d.terr) toast('Открыт ваш черновик');
  save();
  let seen = null;
  try {
    seen = localStorage.getItem('map_editor_help');
  } catch (e) {}
  help(!seen);
})();
window.addEventListener('resize', setVB);

function zoomBy(f) {
  const cx = view.x + view.w / 2,
    cy = view.y + view.h / 2;
  view.w *= f;
  view.h *= f;
  view.x = cx - view.w / 2;
  view.y = cy - view.h / 2;
  setVB();
}
