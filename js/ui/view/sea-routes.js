// Морские пути на карте: пунктир от острова к гавани, якорь у гавани и корабли на пути.
// Рисуются в отдельный слой под отрядами и перерисовываются, только когда меняется,
// какие пути видны (выключенная на карте партии территория прячет свой путь).

const SEA_SHIP_W = 250, // ширина корабля на карте
  SEA_ANCHOR = 110; // размер якоря
const SEA_SHIP_H = { ship_elf: 328, ship_numenor: 328, ship_corsair: 321, ship_cog: 323 }; // высота картинки при ширине 480

let seaKey = null;

function seaLayer() {
  let g = document.getElementById('sea');
  if (!g) {
    g = document.createElementNS(NS, 'g');
    g.id = 'sea';
    g.setAttribute('pointer-events', 'none');
    gU.parentNode.insertBefore(g, gU);
  }
  return g;
}

// Территория участвует в партии (или в выбираемой карте)
function seaOn(t) {
  if (G) return !isOff(t);
  if (MSEL.on) return !MSEL.off.has(t);
  return true;
}

// Плавная линия через точки: середины отрезков соединяются дугами
function seaPathD(pts) {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i],
      [nx, ny] = pts[i + 1];
    d += ` Q${x} ${y} ${(x + nx) / 2} ${(y + ny) / 2}`;
  }
  const [lx, ly] = pts[pts.length - 1];
  return d + ` L${lx} ${ly}`;
}

// Точка на ломаной на доле f её длины и направление движения в ней
function seaAlong(pts, f) {
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  let left = seg.reduce((a, b) => a + b, 0) * f;
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i] || i === seg.length - 1) {
      const k = Math.min(1, left / seg[i]),
        [x1, y1] = pts[i],
        [x2, y2] = pts[i + 1];
      return { x: x1 + (x2 - x1) * k, y: y1 + (y2 - y1) * k, dx: x2 - x1 };
    }
    left -= seg[i];
  }
}

// Корабль: картинки смотрят носом влево; если путь идёт вправо — отражаем
function seaShip(g, kind, at) {
  const w = SEA_SHIP_W,
    h = (SEA_SHIP_H[kind] * w) / 480,
    flip = at.dx > 0;
  const im = document.createElementNS(NS, 'image');
  im.setAttribute('href', `ui/sea/${kind}.webp`);
  im.setAttribute('width', w);
  im.setAttribute('height', h);
  im.setAttribute('x', -w / 2);
  im.setAttribute('y', -h * 0.8);
  im.setAttribute('transform', `translate(${at.x} ${at.y})${flip ? ' scale(-1 1)' : ''}`);
  im.setAttribute('filter', 'url(#sh)');
  g.appendChild(im);
}

function seaDrawRoute(g, r) {
  const line = document.createElementNS(NS, 'path');
  line.setAttribute('d', seaPathD(r.path));
  line.setAttribute('class', 'searoute');
  g.appendChild(line);
  seaShip(g, 'ship_numenor', seaAlong(r.path, 0.22)); // корабль острова — у острова, идёт к материку
  const back = seaAlong([...r.path].reverse(), 0.3); // корабль гавани — у материка, идёт к острову
  seaShip(g, r.ship, back);
  const [ax, ay] = r.path[r.path.length - 1];
  const a = document.createElementNS(NS, 'image');
  a.setAttribute('href', 'ui/sea/anchor.webp');
  a.setAttribute('x', ax - SEA_ANCHOR / 2);
  a.setAttribute('y', ay - SEA_ANCHOR / 2);
  a.setAttribute('width', SEA_ANCHOR);
  a.setAttribute('height', SEA_ANCHOR);
  a.setAttribute('filter', 'url(#sh)');
  g.appendChild(a);
}

function renderSeaRoutes() {
  const shown = SEA_ROUTES.filter(r => seaOn(T(r.a)) && seaOn(T(r.b)));
  const key = shown.map(r => r.b).join('|');
  if (key === seaKey) return;
  seaKey = key;
  const g = seaLayer();
  g.innerHTML = '';
  shown.forEach(r => seaDrawRoute(g, r));
}
