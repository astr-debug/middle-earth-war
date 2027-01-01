// Морские пути на карте игры: пунктир, якоря и корабли (рисование — js/ui/sea-geom.js).
// Рисуются в отдельный слой под отрядами и перерисовываются, только когда меняется,
// какие пути видны (выключенная на карте партии территория прячет свой путь).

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
  if (t < 0) return false;
  if (G) return !isOff(t);
  if (MSEL.on) return !MSEL.off.has(t);
  return true;
}

function renderSeaRoutes() {
  const shown = SEA_ROUTES.filter(r => seaOn(T(r.a)) && seaOn(T(r.b)));
  const key = shown.map(r => r.a + '>' + r.b).join('|');
  if (key === seaKey) return;
  seaKey = key;
  const g = seaLayer();
  g.innerHTML = '';
  shown.forEach((r, i) => seaDrawRoute(g, r, i, D.pt, 'sh'));
}
