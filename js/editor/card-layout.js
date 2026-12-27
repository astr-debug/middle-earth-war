// Вид карты героя: портрет, рамка, цифра силы, текст
// ===== вид карты: портрет, рамка с вырезкой, цифра силы, текст — всё можно двигать =====
HED.L = null;
HED.fimg = {};
HED.icons = {};
async function hedLayout() {
  if (HED.L) return;
  HED.L = await (await fetch('ui/hed/layout.json?t=' + Date.now(), { cache: 'no-store' })).json();
}
function cdef(f, i) {
  const L = HED.L,
    F = L.fac[f],
    b = HED.base[f][i],
    c = L.card[f + '|' + b[0]] || {};
  const W = F.win || [F.W * 0.12, F.H * 0.06, F.W * 0.88, F.H * 0.6];
  return {
    px: c.x ?? W[0],
    py: c.y ?? W[1],
    pw: c.w ?? W[2] - W[0],
    ph: c.h ?? W[3] - W[1],
    ps: c.ps ?? 1,
    dx: c.dx ?? F.dig[0],
    dy: c.dy ?? F.dig[1],
    ds: c.ds ?? 73,
    tx: c.tx ?? F.box[4],
    ty: c.ty ?? F.box[5],
    ns: c.ns ?? 37,
    ts: c.ts ?? 16.5,
    tw: c.tw ?? 326,
    is: c.isz ?? 1,
    gap: c.gap ?? 8,
    dw: c.dw ?? 300,
    fl: c.fl ?? 0,
    ig: c.ig ?? 20,
    nx: c.nx ?? 0,
    ny: c.ny ?? 0,
    vx: c.vx ?? 0,
    vy: c.vy ?? 0,
    bx: c.bx ?? 0,
    by: c.by ?? 0,
    mask: c.mask ? c.mask + '?v=' + (L.ver || 0) : null
  };
}
function cget(f, i) {
  const e = (HED.edits[f] || {})[i] || {};
  return Object.assign(cdef(f, i), e.card || {});
}
function cput(f, i, obj, save = true) {
  HED.edits[f] = HED.edits[f] || {};
  const e = (HED.edits[f][i] = HED.edits[f][i] || {});
  const d = cdef(f, i),
    cur = Object.assign({}, e.card || {}, obj);
  for (const k in cur) if (cur[k] === d[k] || cur[k] == null) delete cur[k];
  if (Object.keys(cur).length) e.card = cur;
  else delete e.card;
  if (save) hedSave();
}
function cportrait(f, i) {
  const c = hedCur(f, i);
  if (c.img) return c.img;
  const p = (HED.L.card[f + '|' + HED.base[f][i][0]] || {}).p;
  return p ? 'ui/hed/p/' + p + '.webp' + HV() : '';
}
function HV() {
  return '?v=' + ((HED.L && HED.L.ver) || 1);
}
function cicons(sw, sh, k) {
  let h = '';
  if (sw === 2)
    h += `<img src="ui/hed/swords2.png" style="width:${102 * k}px;height:${102 * k}px;object-fit:contain">`;
  else
    for (let j = 0; j < sw; j++)
      h += `<img src="ui/hed/sword.png" style="width:${136 * k}px;height:${70 * k}px;object-fit:contain">`;
  for (let j = 0; j < sh; j++)
    h += `<img src="ui/hed/shield.png" style="width:${84 * k}px;height:${108 * k}px;object-fit:contain">`;
  return h;
}
function cstage(f, i, scale, big) {
  const F = HED.L.fac[f],
    c = cget(f, i),
    h = hedCur(f, i);
  const pw = c.pw * c.ps,
    ph = c.ph * c.ps,
    cx = c.px + c.pw / 2,
    cy = c.py + c.ph / 2;
  const T = (x, y) => (x || y ? `transform:translate(${x}px,${y}px);` : '');
  const body =
    h.text && String(h.text).trim()
      ? `<p class="bd" style="width:${c.tw}px;font-size:${c.ts}px;${T(c.bx, c.by)}">${hedEsc(h.text)}</p>`
      : `<div class="ic bd" style="--ig:${c.ig}px;${T(c.bx, c.by)}">${cicons(+h.sw || 0, +h.sh || 0, F.W / 525)}</div>`;
  const mk = c.mask
    ? `-webkit-mask-image:url(${c.mask});mask-image:url(${c.mask});-webkit-mask-size:100% 100%;mask-size:100% 100%;`
    : '';
  return `<div class="cst${F.sk ? ' sk' : ''}" style="width:${F.W}px;height:${F.H}px;transform:scale(${scale})" data-f="${hedEsc(f)}" data-i="${i}">
   <img class="cp" src="${cportrait(f, i)}" style="left:${cx - pw / 2}px;top:${cy - ph / 2}px;width:${pw}px;height:auto;${c.fl ? 'transform:scaleX(-1);' : ''}" alt="">
   ${big ? `<canvas class="cf" width="${F.W * (F.src === 'canvas' ? 2 : 1)}" height="${F.H * (F.src === 'canvas' ? 2 : 1)}" style="width:${F.W}px;height:${F.H}px"></canvas>` : `<img class="cf" src="ui/hed/f_${F.code}.webp${HV()}" style="width:${F.W}px;height:${F.H}px;${mk}" alt="">`}
   <div class="cd" style="left:${c.dx}px;top:${c.dy}px;font-size:${c.ds}px">${+h.str || 0}</div><div class="xh" style="left:${c.dx}px;top:${c.dy}px"></div>
   <div class="ct" style="left:${c.tx}px;top:${c.ty}px;width:440px;gap:${c.gap}px"><h1 class="nm" style="font-size:${c.ns}px;${T(c.nx, c.ny)}">${hedEsc(h.name)}</h1>
    <svg class="dv" viewBox="0 0 400 16" preserveAspectRatio="none" style="${T(c.vx, c.vy)}display:block;width:${c.dw}px;height:${F.sk ? 12 : 13.5}px;flex:0 0 auto"><g fill="#D9B800"><rect x="0" y="7" width="178" height="2"/><rect x="222" y="7" width="178" height="2"/><path d="M200 0 L208 8 L200 16 L192 8z"/></g></svg>${body}</div>
   ${big ? '<div class="brush"></div><div class="cg"></div>' : ''}</div>`;
}
function cthumb(f, i, w) {
  const F = HED.L.fac[f],
    k = w / F.W;
  return `<div class="thumb" style="width:${w}px;height:${F.H * k}px" onclick="cedOpen('${f}',${i})" title="Открыть карту: двигать портрет, цифру, текст, вырезку рамки">${cstage(f, i, k, false)}</div>`;
}

// --- окно редактора карты ---
const CED = {
  f: null,
  i: 0,
  t: 'move',
  br: 24,
  drag: null,
  frame: null,
  base: null,
  mask: null,
  sc: 1,
  sel: null
};
function cedLoadImg(src) {
  return new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = no;
    im.src = src;
  });
}
async function cedOpen(f, i) {
  await hedLayout();
  CED.f = f;
  CED.i = i;
  document.getElementById('cedov').classList.add('on');
  cedTool(CED.t);
  await cedBuild();
}
function cedClose() {
  document.getElementById('cedov').classList.remove('on');
  hedRender();
}
function cedStep(d) {
  const n = HED.base[CED.f].length;
  CED.i = (CED.i + d + n) % n;
  cedBuild();
}
async function cedBuild() {
  const f = CED.f,
    i = CED.i,
    F = HED.L.fac[f],
    c = cget(f, i),
    h = hedCur(f, i);
  document.getElementById('cedT').textContent = h.name;
  document.getElementById('cedF').textContent = f + ' · карта ' + (i + 1) + ' из ' + HED.base[f].length;
  const W = document.getElementById('cedW');
  const sc = Math.min((W.clientWidth - 20) / F.W, (W.clientHeight - 20) / F.H, 1.6);
  CED.sc = sc;
  const box = document.getElementById('cedBox');
  box.style.width = F.W * sc + 'px';
  box.style.height = F.H * sc + 'px';
  box.innerHTML = cstage(f, i, sc, true);
  const st = box.firstElementChild;
  CED.st = st;
  CED.frame = await cedLoadImg('ui/hed/f_' + F.code + '.webp' + HV());
  // исходная альфа рамки
  const R = (CED.R = F.src === 'canvas' ? 2 : 1),
    MW = F.W * R,
    MH = F.H * R;
  const b = document.createElement('canvas');
  b.width = MW;
  b.height = MH;
  {
    const bx = b.getContext('2d');
    bx.drawImage(CED.frame, 0, 0, MW, MH);
    bx.globalCompositeOperation = 'source-in';
    bx.fillStyle = '#fff';
    bx.fillRect(0, 0, MW, MH);
  }
  CED.base = b;
  const m = document.createElement('canvas');
  m.width = MW;
  m.height = MH;
  const mx = m.getContext('2d');
  if (c.mask) {
    mx.drawImage(await cedLoadImg(c.mask), 0, 0, MW, MH);
  } else mx.drawImage(b, 0, 0);
  CED.mask = m;
  cedFrame();
  cedSliders();
  cedBind(st);
}
function cedFrame() {
  const cv = CED.st.querySelector('canvas.cf'),
    x = cv.getContext('2d');
  x.globalCompositeOperation = 'source-over';
  x.clearRect(0, 0, cv.width, cv.height);
  x.drawImage(CED.frame, 0, 0, cv.width, cv.height);
  x.globalCompositeOperation = 'destination-in';
  x.drawImage(CED.mask, 0, 0, cv.width, cv.height);
  x.globalCompositeOperation = 'source-over';
}
function cedSliders() {
  const c = cget(CED.f, CED.i);
  const S = (id, v, t) => {
    const e = document.getElementById(id);
    e.value = v;
    e.nextElementSibling.textContent = t;
  };
  S('cedPS', Math.round(c.ps * 100), Math.round(c.ps * 100) + '%');
  document.getElementById('cedNS').value = PX2PT(c.ns);
  document.getElementById('cedTS').value = PX2PT(c.ts);
  S('cedTW', c.tw, c.tw);
  S('cedIG', c.ig, c.ig);
}
const PT = 180 / 525;
function PX2PT(px) {
  return Math.round(px * PT * 10) / 10;
}
function cedPtSet(k, v, live) {
  const n = parseFloat(String(v).replace(',', '.'));
  if (!(n > 0)) {
    if (!live) cedSliders();
    return;
  }
  cput(CED.f, CED.i, { [k]: Math.round((n / PT) * 100) / 100 });
  cedRefresh();
  if (!live) cedSliders();
}
function cedSizeAll() {
  const c = cget(CED.f, CED.i);
  HED.base[CED.f].forEach((_, j) => cput(CED.f, j, { ns: c.ns, ts: c.ts }, false));
  hedSave();
  hedToast(
    'Имя ' + PX2PT(c.ns) + ' пт и текст ' + PX2PT(c.ts) + ' пт — на всех картах фракции «' + CED.f + '»'
  );
}
function cedSet(k, v) {
  cput(CED.f, CED.i, { [k]: v });
  cedRefresh();
  cedSliders();
}
function cedRefresh() {
  // перерисовать слои без пересоздания рамки
  const f = CED.f,
    i = CED.i,
    F = HED.L.fac[f];
  const tmp = document.createElement('div');
  tmp.innerHTML = cstage(f, i, CED.sc, true);
  const n = tmp.firstElementChild;
  for (const sel of ['.cp', '.cd', '.xh', '.ct']) CED.st.querySelector(sel).replaceWith(n.querySelector(sel));
  if (CED.sel) cedMark(CED.sel);
}
function cedTool(t) {
  CED.t = t;
  if (t !== 'move' && CED.st) cedMark(null);
  document.querySelectorAll('#cedTools button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  document.getElementById('cedBr').style.display = t === 'move' ? 'none' : 'flex';
  document.getElementById('cedHint').textContent =
    t === 'move'
      ? 'Тяните портрет, цифру силы, имя, линию под ним или текст свойства — каждый двигается отдельно. Shift + перетаскивание по тексту — двигать весь блок сразу. У центра блока элемент сам «прилипает» (синяя линия). Колесо мыши над портретом — масштаб. Стрелки — сдвиг выбранного на 1 px (с Shift — на 10).'
      : t === 'erase'
        ? 'Закрашивайте места, где рамку нужно убрать — там будет виден портрет (например, чтобы герой «выходил» за рамку).'
        : 'Закрашивайте места, где нужно вернуть рамку обратно.';
}
document.addEventListener('click', e => {
  const b = e.target.closest('#cedTools button');
  if (b) cedTool(b.dataset.t);
});
function cedPt(e) {
  const r = CED.st.getBoundingClientRect();
  return { x: (e.clientX - r.left) / CED.sc, y: (e.clientY - r.top) / CED.sc };
}
function cedHit(p, shift) {
  const c = cget(CED.f, CED.i);
  if (Math.hypot(p.x - c.dx, p.y - c.dy) < c.ds * 0.6) return 'dig';
  const s0 = CED.st.getBoundingClientRect(),
    box = el => {
      const r = el.getBoundingClientRect();
      return {
        l: (r.left - s0.left) / CED.sc,
        t: (r.top - s0.top) / CED.sc,
        r: (r.right - s0.left) / CED.sc,
        b: (r.bottom - s0.top) / CED.sc
      };
    };
  for (const [w, sel] of [
    ['nm', '.nm'],
    ['dv', '.dv'],
    ['bd', '.bd']
  ]) {
    const e = CED.st.querySelector(sel);
    if (!e) continue;
    const b = box(e);
    if (p.x > b.l - 6 && p.x < b.r + 6 && p.y > b.t - 5 && p.y < b.b + 5) return shift ? 'txt' : w;
  }
  return 'por';
}
function cedMark(w) {
  CED.sel = w;
  CED.st.querySelectorAll('.sel').forEach(e => e.classList.remove('sel'));
  const m = { dig: '.cd', txt: '.ct', por: '.cp', nm: '.nm', dv: '.dv', bd: '.bd' }[w];
  if (m) CED.st.querySelector(m).classList.add('sel');
  CED.st.classList.toggle('showx', w === 'dig');
}
function cedPaint(p0) {
  const x = CED.mask.getContext('2d'),
    R = CED.R || 1,
    r = (CED.br / 2) * R,
    p = { x: p0.x * R, y: p0.y * R };
  if (CED.t === 'erase') {
    x.save();
    x.globalCompositeOperation = 'destination-out';
    const g = x.createRadialGradient(p.x, p.y, r * 0.6, p.x, p.y, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.beginPath();
    x.arc(p.x, p.y, r, 0, 7);
    x.fill();
    x.restore();
  } else {
    x.save();
    x.beginPath();
    x.arc(p.x, p.y, r, 0, 7);
    x.clip();
    x.drawImage(CED.base, 0, 0);
    x.restore();
  }
  cedFrame();
}
function cedLine(a, b) {
  const d = Math.hypot(b.x - a.x, b.y - a.y),
    n = Math.max(1, Math.ceil(d / (CED.br / 5)));
  for (let k = 1; k <= n; k++) cedPaint({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
}
function cedSaveMask() {
  cput(CED.f, CED.i, { mask: CED.mask.toDataURL('image/png') });
}
function cedBind(st) {
  const br = st.querySelector('.brush');
  st.onpointerdown = e => {
    e.preventDefault();
    st.setPointerCapture(e.pointerId);
    const p = cedPt(e);
    if (CED.t === 'move') {
      const w = cedHit(p, e.shiftKey);
      cedMark(w);
      CED.drag = { w, p0: p, c0: cget(CED.f, CED.i) };
    } else {
      CED.drag = { paint: true, last: p };
      cedPaint(p);
    }
  };
  st.onpointermove = e => {
    const p = cedPt(e);
    if (CED.t !== 'move') {
      br.style.display = 'block';
      br.style.left = p.x + 'px';
      br.style.top = p.y + 'px';
      br.style.width = br.style.height = CED.br + 'px';
    }
    const d = CED.drag;
    if (!d) return;
    if (d.paint) {
      cedLine(d.last, p);
      d.last = p;
      return;
    }
    const dx = p.x - d.p0.x,
      dy = p.y - d.p0.y,
      c = d.c0;
    if (d.w === 'dig')
      cput(CED.f, CED.i, { dx: Math.round((c.dx + dx) * 2) / 2, dy: Math.round((c.dy + dy) * 2) / 2 }, false);
    else if (d.w === 'txt') {
      let nx = Math.round(c.tx + dx);
      const mid = HED.L.fac[CED.f].W / 2;
      const sn = Math.abs(nx - mid) < 5;
      if (sn) nx = mid;
      cput(CED.f, CED.i, { tx: nx, ty: Math.round(c.ty + dy) }, false);
      cedGuide(sn ? mid : null);
    } else if (d.w === 'nm' || d.w === 'dv' || d.w === 'bd') {
      const K = { nm: ['nx', 'ny'], dv: ['vx', 'vy'], bd: ['bx', 'by'] }[d.w];
      let x = Math.round(c[K[0]] + dx);
      const sn = Math.abs(x) < 5;
      if (sn) x = 0;
      cput(CED.f, CED.i, { [K[0]]: x, [K[1]]: Math.round(c[K[1]] + dy) }, false);
      cedGuide(sn ? c.tx : null);
    } else cput(CED.f, CED.i, { px: Math.round(c.px + dx), py: Math.round(c.py + dy) }, false);
    cedRefresh();
  };
  st.onpointerup = st.onpointercancel = e => {
    const d = CED.drag;
    CED.drag = null;
    cedGuide(null);
    if (!d) return;
    if (d.paint) cedSaveMask();
    else hedSave();
  };
  st.onpointerleave = () => {
    br.style.display = 'none';
  };
  st.onwheel = e => {
    if (CED.t !== 'move') return;
    e.preventDefault();
    const c = cget(CED.f, CED.i);
    cput(CED.f, CED.i, {
      ps: Math.max(0.4, Math.min(3, Math.round(c.ps * (e.deltaY < 0 ? 1.03 : 1 / 1.03) * 1000) / 1000))
    });
    cedRefresh();
    cedSliders();
  };
}
document.addEventListener('keydown', e => {
  if (
    !document.getElementById('cedov').classList.contains('on') ||
    !CED.sel ||
    /INPUT|TEXTAREA/.test(document.activeElement.tagName)
  )
    return;
  const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!k) {
    if (e.key === 'Escape') cedClose();
    return;
  }
  e.preventDefault();
  const s = e.shiftKey ? 10 : CED.sel === 'dig' ? 0.5 : 1,
    c = cget(CED.f, CED.i);
  const K = { nm: ['nx', 'ny'], dv: ['vx', 'vy'], bd: ['bx', 'by'] }[CED.sel];
  if (K) cput(CED.f, CED.i, { [K[0]]: c[K[0]] + k[0] * s, [K[1]]: c[K[1]] + k[1] * s });
  else if (CED.sel === 'dig') cput(CED.f, CED.i, { dx: c.dx + k[0] * s, dy: c.dy + k[1] * s });
  else if (CED.sel === 'txt') cput(CED.f, CED.i, { tx: c.tx + k[0] * s, ty: c.ty + k[1] * s });
  else cput(CED.f, CED.i, { px: c.px + k[0] * s, py: c.py + k[1] * s });
  cedRefresh();
});
function cedGuide(x) {
  const g = CED.st && CED.st.querySelector('.cg');
  if (!g) return;
  if (x == null) {
    g.style.display = 'none';
    return;
  }
  g.style.display = 'block';
  g.style.left = x + 'px';
}
function cedCenter(all) {
  const c = cget(CED.f, CED.i),
    o = {};
  if (all) {
    o.nx = 0;
    o.vx = 0;
    o.bx = 0;
  } else if (CED.sel === 'nm') o.nx = 0;
  else if (CED.sel === 'dv') o.vx = 0;
  else if (CED.sel === 'bd') o.bx = 0;
  else if (CED.sel === 'txt') o.tx = HED.L.fac[CED.f].W / 2;
  else {
    hedToast('Сначала выберите имя, линию, текст или весь блок (Shift + клик)');
    return;
  }
  cput(CED.f, CED.i, o);
  cedRefresh();
}
function cedResetPos() {
  const c = cget(CED.f, CED.i);
  cput(CED.f, CED.i, Object.assign(cdef(CED.f, CED.i), { mask: c.mask }));
  cedRefresh();
  cedSliders();
}
function cedResetMask() {
  cput(CED.f, CED.i, { mask: null });
  const x = CED.mask.getContext('2d');
  x.clearRect(0, 0, CED.mask.width, CED.mask.height);
  x.drawImage(CED.base, 0, 0);
  cedFrame();
}
function cedMaskAll() {
  if (!confirm('Поставить такую же вырезку рамки на все карты фракции «' + CED.f + '»?')) return;
  const m = cget(CED.f, CED.i).mask;
  HED.base[CED.f].forEach((_, j) => cput(CED.f, j, { mask: m }, false));
  hedSave();
  hedToast('Вырезка применена ко всей фракции');
}
function cedDigAll() {
  const c = cget(CED.f, CED.i);
  HED.base[CED.f].forEach((_, j) => cput(CED.f, j, { dx: c.dx, dy: c.dy }, false));
  hedSave();
  hedToast('Центр цифры применён ко всей фракции');
}
function cedNewImg(file) {
  cImg(CED.f, CED.i, file, () => {
    cedRefresh();
    cedSliders();
  });
}
function cImg(f, i, file, cb) {
  const rd = new FileReader();
  rd.onload = () => {
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1400 / Math.max(im.width, im.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(im.width * k);
      cv.height = Math.round(im.height * k);
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      hedSet(f, i, 'img', cv.toDataURL('image/jpeg', 0.88));
      const d0 = cdef(f, i),
        s = Math.max(d0.pw / cv.width, d0.ph / cv.height),
        pw = cv.width * s,
        ph = cv.height * s;
      cput(f, i, {
        px: Math.round(d0.px + d0.pw / 2 - pw / 2),
        py: Math.round(d0.py),
        pw: Math.round(pw),
        ph: Math.round(ph),
        ps: 1
      });
      cb && cb();
    };
    im.src = rd.result;
  };
  rd.readAsDataURL(file);
}
window.addEventListener('resize', () => {
  if (document.getElementById('cedov').classList.contains('on')) cedBuild();
});
