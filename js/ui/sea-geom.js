// Морские пути: общая геометрия и рисование для игры (js/ui/view/sea-routes.js)
// и редактора карты (js/editor/sea-editor.js).
// Путь: { a, b, path: [[x, y], …], ends: [конец у a, конец у b] }.
// Конец пути: { ship: вид корабля или '' (без корабля), near: как далеко от берега по пути
// стоит корабль, side: 0 — сам выбирает сторону линии ближе к открытому морю, 1 или -1 — задано,
// anchor: рисовать ли якорь на этом конце }.

const SEA_SHIPS = {
  ship_numenor: { name: 'Нуменорский', h: 328 },
  ship_elf: { name: 'Эльфийский', h: 328 },
  ship_corsair: { name: 'Корсарский', h: 321 },
  ship_cog: { name: 'Торговый', h: 323 }
}; // h — высота картинки при ширине 480
const SEA_SHIP_W = 250, // ширина корабля на карте
  SEA_ANCHOR = 110, // размер якоря; его центр — на берегу, наполовину на суше
  SEA_NEAR = 230, // сколько от берега по пути до корабля, если не задано
  SEA_GAP = 18; // зазор между кораблём и пунктиром
const SVG_NS = 'http://www.w3.org/2000/svg';

// Новый конец пути с обычными настройками
function seaEnd(ship, anchor) {
  return { ship: ship || '', near: SEA_NEAR, side: 0, anchor: !!anchor };
}

// Точки пути, начиная с конца i (0 — у a, 1 — у b)
function seaPtsFrom(r, i) {
  return i === 0 ? r.path : [...r.path].reverse();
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

// Длина ломаной
function seaLen(pts) {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return s;
}

// Точка на ломаной на расстоянии dist от её начала и направление пути в ней
function seaAt(pts, dist) {
  let left = Math.max(0, dist);
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i],
      [x2, y2] = pts[i + 1],
      len = Math.hypot(x2 - x1, y2 - y1) || 1;
    if (left <= len || i === pts.length - 2) {
      const k = Math.min(1, left / len);
      return { x: x1 + (x2 - x1) * k, y: y1 + (y2 - y1) * k, ux: (x2 - x1) / len, uy: (y2 - y1) / len };
    }
    left -= len;
  }
}

// Насколько далеко по ломаной от её начала лежит ближайшая к (x, y) точка
function seaProject(pts, x, y) {
  let best = Infinity,
    bestAt = 0,
    walked = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i],
      [x2, y2] = pts[i + 1],
      len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const k = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / (len * len)));
    const d = Math.hypot(x1 + (x2 - x1) * k - x, y1 + (y2 - y1) * k - y);
    if (d < best) {
      best = d;
      bestAt = walked + k * len;
    }
    walked += len;
  }
  return bestAt;
}

// Насколько точка далеко от суши (от ближайшей точки подписи территории)
function seaFromLand(land, x, y) {
  return Math.min(...land.map(([px, py]) => Math.hypot(px - x, py - y)));
}

// Где стоит корабль конца i: рядом с линией, а не на ней.
// Картинки смотрят носом влево; если корабль плывёт вправо — отражаем (flip).
function seaShipPlace(r, i, land) {
  const e = r.ends[i];
  if (!e.ship || !SEA_SHIPS[e.ship]) return null;
  const at = seaAt(seaPtsFrom(r, i), e.near),
    w = SEA_SHIP_W,
    h = (SEA_SHIPS[e.ship].h * w) / 480,
    off = h * 0.55 + SEA_GAP;
  const cand = [1, -1].map(k => ({ x: at.x - at.uy * off * k, y: at.y + at.ux * off * k }));
  let p;
  if (e.side) p = cand[e.side === 1 ? 0 : 1];
  else
    p =
      seaFromLand(land, cand[0].x, cand[0].y) >= seaFromLand(land, cand[1].x, cand[1].y) ? cand[0] : cand[1];
  return { kind: e.ship, x: p.x, y: p.y, w, h, flip: at.ux > 0, side: p === cand[0] ? 1 : -1 };
}

function seaEl(tag, attrs, parent) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  parent.appendChild(el);
  return el;
}

// Рисует путь в слой g: пунктир, корабли и якоря. shadow — id фильтра тени или ''.
// У частей есть data-r (номер пути) и data-end (конец) — по ним редактор понимает, что тянут.
function seaDrawRoute(g, r, ri, land, shadow) {
  const fx = shadow ? { filter: `url(#${shadow})` } : {};
  seaEl('path', { d: seaPathD(r.path), class: 'searoute', 'data-r': ri }, g);
  r.ends.forEach((e, i) => {
    const s = seaShipPlace(r, i, land);
    if (!s) return;
    seaEl(
      'image',
      {
        href: `ui/sea/${s.kind}.webp`,
        width: s.w,
        height: s.h,
        x: -s.w / 2,
        y: -s.h / 2,
        transform: `translate(${s.x} ${s.y})${s.flip ? ' scale(-1 1)' : ''}`,
        class: 'seaship',
        'data-r': ri,
        'data-end': i,
        ...fx
      },
      g
    );
  });
  r.ends.forEach((e, i) => {
    if (!e.anchor) return;
    const [ax, ay] = i === 0 ? r.path[0] : r.path[r.path.length - 1];
    seaEl(
      'image',
      {
        href: 'ui/sea/anchor.webp',
        x: ax - SEA_ANCHOR / 2,
        y: ay - SEA_ANCHOR / 2,
        width: SEA_ANCHOR,
        height: SEA_ANCHOR,
        class: 'seaanchor',
        ...fx
      },
      g
    );
  });
}
