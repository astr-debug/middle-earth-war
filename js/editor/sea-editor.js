// Редактор морских путей (инструмент «Морские пути» в редакторе карты).
// Пути хранятся в черновике карты: S.sea = [{ a, b (id территорий), path, ends }] —
// поэтому «Отменить/Вернуть», черновик в браузере и файл карты работают как для границ.
// В игру пути попадают из файла карты через tools/import_map.py (data/sea-routes.js).
// Рисование и геометрия — общие с игрой: js/ui/sea-geom.js.

let seaSel = null; // номер выбранного пути
let seaPt = null; // выбранная точка выбранного пути
let seaPick = null; // новый путь: { a } — ждём вторую территорию; {} — ждём первую
let seaDrag = null; // что тянут: { r, pt } — точку, { r, end } — корабль

// ---------- данные ----------

// Пути из игры (по названиям) → пути черновика (по id территорий)
function seaFromGame() {
  const byName = new Map(S.terr.map(t => [t.name.trim(), t.id]));
  return SEA_ROUTES.filter(r => byName.has(r.a) && byName.has(r.b)).map(r => ({
    a: byName.get(r.a),
    b: byName.get(r.b),
    path: r.path.map(p => [...p]),
    ends: r.ends.map(e => ({ ...e }))
  }));
}

// У черновика без морских путей (старый черновик, новая карта из игры) — пути из игры
function seaEnsure() {
  if (!Array.isArray(S.sea)) S.sea = seaFromGame();
}

// Пути, у которых обе территории ещё есть
function seaRoutes() {
  seaEnsure();
  return S.sea.filter(r => T(r.a) && T(r.b));
}

// Для файла карты: территории по названиям
function seaExport() {
  return seaRoutes().map(r => ({
    a: T(r.a).name.trim(),
    b: T(r.b).name.trim(),
    path: r.path.map(([x, y]) => [Math.round(x), Math.round(y)]),
    ends: r.ends.map(e => ({ ...e, near: Math.round(e.near) }))
  }));
}

// Из файла карты: названия → id; в старом файле путей нет — берём из игры
function seaImport(list) {
  if (!Array.isArray(list)) return seaFromGame();
  const byName = new Map(S.terr.map(t => [t.name.trim(), t.id]));
  return list
    .filter(r => byName.has(r.a) && byName.has(r.b))
    .map(r => ({ ...r, a: byName.get(r.a), b: byName.get(r.b) }));
}

// Точки подписей территорий — по ним корабль выбирает сторону «к открытому морю»
function seaLand() {
  return S.terr.map(t => ptOf(t));
}

// ---------- отрисовка ----------

function renderSea() {
  const g = document.getElementById('gS');
  if (!g) return;
  g.innerHTML = '';
  g.classList.toggle('on', mode === 'sea');
  seaEnsure();
  const land = seaLand();
  S.sea.forEach((r, i) => {
    if (!T(r.a) || !T(r.b)) return;
    const part = mk('g', { class: 'seaone' + (i === seaSel && mode === 'sea' ? ' sel' : '') }, g);
    mk('path', { d: seaPathD(r.path), class: 'seahit', 'data-r': i }, part); // широкая невидимая линия — за неё хватать
    seaDrawRoute(part, r, i, land, '');
  });
  if (mode === 'sea' && seaSel != null && S.sea[seaSel]) seaHandles(g, seaSel);
}

// Точки выбранного пути — их можно тащить
function seaHandles(g, ri) {
  const k = pxK();
  S.sea[ri].path.forEach(([x, y], i) => {
    mk(
      'circle',
      {
        cx: x,
        cy: y,
        r: (i === seaPt ? 9 : 7) * k,
        class: 'seapt' + (i === seaPt ? ' sel' : ''),
        'data-r': ri,
        'data-pt': i
      },
      g
    );
  });
}

function seaName(r) {
  return `${esc(T(r.a).name)} — ${esc(T(r.b).name)}`;
}

function seaShipSelect(ri, i) {
  const cur = S.sea[ri].ends[i].ship;
  const opts = [['', 'Без корабля'], ...Object.entries(SEA_SHIPS).map(([k, v]) => [k, v.name])];
  return `<select onchange="seaSetEnd(${ri},${i},'ship',this.value)">${opts
    .map(([k, n]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${n}</option>`)
    .join('')}</select>`;
}

// Настройки одного конца пути
function seaEndHtml(ri, i) {
  const r = S.sea[ri],
    e = r.ends[i],
    t = T(i === 0 ? r.a : r.b);
  return `<div class="seaend"><b>У «${esc(t.name)}»</b>
    <label>Корабль${seaShipSelect(ri, i)}</label>
    ${e.ship ? `<button onclick="seaFlip(${ri},${i})">⇅ Корабль на другую сторону линии</button>` : ''}
    <label class="ck"><input type="checkbox" ${e.anchor ? 'checked' : ''} onchange="seaSetEnd(${ri},${i},'anchor',this.checked)"> ⚓ Якорь на этом конце</label></div>`;
}

// Боковая панель в режиме «Морские пути» (вместо свойств территории)
function seaSide(box) {
  const list = S.sea
    .map((r, i) =>
      T(r.a) && T(r.b)
        ? `<button class="sealist${i === seaSel ? ' on' : ''}" onclick="seaSelect(${i})">${seaName(r)}</button>`
        : ''
    )
    .join('');
  const r = seaSel != null && S.sea[seaSel];
  box.innerHTML = `<button class="main" onclick="seaStartNew()">＋ Новый морской путь</button>
    <div class="sealists">${list || '<p class="dim">Морских путей нет.</p>'}</div>
    ${
      r
        ? `<h3 class="seah">${seaName(r)}</h3>${seaEndHtml(seaSel, 0)}${seaEndHtml(seaSel, 1)}
      ${seaPt != null && r.path.length > 2 ? `<button onclick="seaDelPt()">Убрать выбранную точку</button>` : ''}
      <button class="danger" onclick="seaDelete(${seaSel})">Удалить путь</button>`
        : ''
    }
    <p class="dim">Пройти морем можно, только если территории — соседи. Новый путь сам делает их соседями; удаление пути соседство не убирает (инструмент «Соседство»).</p>`;
}

// ---------- действия ----------

function seaSelect(i) {
  seaSel = i;
  seaPt = null;
  renderAll();
}

function seaSetEnd(ri, i, key, val) {
  begin();
  S.sea[ri].ends[i][key] = val;
  commit();
}

// Корабль — на другую сторону линии от той, где он сейчас
function seaFlip(ri, i) {
  const s = seaShipPlace(S.sea[ri], i, seaLand());
  seaSetEnd(ri, i, 'side', s ? -s.side : 1);
}

function seaDelete(ri) {
  if (!confirm(`Удалить морской путь «${T(S.sea[ri].a).name} — ${T(S.sea[ri].b).name}»?`)) return;
  begin();
  S.sea.splice(ri, 1);
  seaSel = null;
  seaPt = null;
  commit('Морской путь удалён');
}

function seaDelPt() {
  const r = S.sea[seaSel];
  if (!r || seaPt == null) return;
  if (r.path.length <= 2) return toast('У пути должно остаться хотя бы две точки');
  begin();
  r.path.splice(seaPt, 1);
  seaPt = null;
  commit('Точка пути убрана');
}

function seaStartNew() {
  seaPick = {};
  seaSel = null;
  seaPt = null;
  renderAll();
}

// Новый путь между территориями a и b: прямая с точкой посередине, якорь у b
function seaCreate(a, b) {
  const p = ptOf(T(a)).slice(0, 2),
    q = ptOf(T(b)).slice(0, 2);
  begin();
  S.sea.push({
    a,
    b,
    path: [p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], q],
    ends: [seaEnd('ship_cog', false), seaEnd('ship_cog', true)]
  });
  const cur = adjMap().get(pairK(a, b));
  if (!cur || cur === 'del') {
    if (cur === 'del') S.adjDel = S.adjDel.filter(([x, y]) => pairK(x, y) !== pairK(a, b));
    else S.adjAdd.push([a, b]);
  }
  seaSel = S.sea.length - 1;
  seaPick = null;
  commit('Путь проложен — тяните точки в море, концы — к берегу');
}

// Щелчок по карте в режиме «Морские пути»
function seaClick(x, y) {
  if (!seaPick) {
    seaSel = null;
    seaPt = null;
    return renderAll();
  }
  const t = terrAt(x, y);
  if (!t) return;
  if (!seaPick.a) {
    seaPick = { a: t.id };
    return renderAll();
  }
  if (t.id === seaPick.a) {
    seaPick = null;
    return renderAll();
  }
  seaCreate(seaPick.a, t.id);
}

function seaHint() {
  if (seaPick && seaPick.a)
    return `Щёлкните по второй территории — путь пойдёт от «${esc(T(seaPick.a).name)}» к ней. Esc — отмена.`;
  if (seaPick) return 'Щёлкните по территории, откуда пойдёт морской путь. Esc — отмена.';
  return 'Щёлкните по пути, чтобы выбрать его. Точки пути тащите мышью, концы ставьте на берег. Двойной щелчок по линии — новая точка, правый щелчок по точке — убрать. Корабль можно тащить вдоль пути; вид корабля, сторону линии и якоря — справа.';
}

// Новая точка на пути ri рядом с (x, y) — в самый близкий отрезок
function seaAddPt(ri, x, y) {
  const P = S.sea[ri].path;
  let best = 0,
    bd = Infinity;
  for (let i = 0; i < P.length - 1; i++) {
    const d = segDist(x, y, P[i], P[i + 1])[0];
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  begin();
  P.splice(best + 1, 0, [Math.round(x), Math.round(y)]);
  seaSel = ri;
  seaPt = best + 1;
  commit('Точка добавлена — её можно тащить');
}

// ---------- мышь ----------

function seaDown(e) {
  if (mode !== 'sea' || e.button !== 0) return;
  const el = e.target;
  const ri = el.dataset && el.dataset.r != null ? +el.dataset.r : null;
  if (ri == null) return; // пусто — карта двигается как обычно
  e.stopImmediatePropagation();
  e.preventDefault();
  if (seaSel !== ri) seaPt = null;
  seaSel = ri;
  begin();
  if (el.dataset.pt != null) seaDrag = { r: ri, pt: +el.dataset.pt, moved: false };
  else if (el.dataset.end != null) seaDrag = { r: ri, end: +el.dataset.end, moved: false };
  else seaDrag = { r: ri, moved: false };
  if (seaDrag.pt != null) seaPt = seaDrag.pt;
  renderAll();
}

function seaMove(e) {
  if (!seaDrag) return;
  const [x, y] = toMap(e),
    r = S.sea[seaDrag.r];
  if (seaDrag.pt != null) r.path[seaDrag.pt] = [Math.round(x), Math.round(y)];
  else if (seaDrag.end != null)
    r.ends[seaDrag.end].near = Math.max(0, seaProject(seaPtsFrom(r, seaDrag.end), x, y));
  else return;
  seaDrag.moved = true;
  renderSea();
}

function seaUp() {
  if (!seaDrag) return;
  const d = seaDrag;
  seaDrag = null;
  if (d.moved) commit();
  else PRE = snap();
}

function seaDbl(e) {
  if (mode !== 'sea' || !e.target.dataset || e.target.dataset.r == null || e.target.dataset.pt != null)
    return;
  const [x, y] = toMap(e);
  seaAddPt(+e.target.dataset.r, x, y);
}

function seaCtx(e) {
  if (mode !== 'sea' || !e.target.dataset || e.target.dataset.pt == null) return;
  seaSel = +e.target.dataset.r;
  seaPt = +e.target.dataset.pt;
  seaDelPt();
}

function seaKeys(e) {
  if (mode !== 'sea' || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.key === 'Escape' && seaPick) {
    seaPick = null;
    renderAll();
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && seaPt != null) {
    e.preventDefault();
    seaDelPt();
  }
}

function seaInit() {
  const map = document.getElementById('map');
  map.addEventListener('mousedown', seaDown, true); // раньше обработчика карты
  map.addEventListener('dblclick', seaDbl);
  map.addEventListener('contextmenu', seaCtx);
  addEventListener('mousemove', seaMove);
  addEventListener('mouseup', seaUp);
  addEventListener('keydown', seaKeys);
}
