// Фаза «Событие»: панель и карта на весь экран
// ===== фаза «Событие»: панель =====
function evCanAct(q) {
  if (!q) return false;
  if (NET.on) return q.pi === myIndex();
  if (G.solo) return q.pi === G.solo.human;
  return !G.gate || G.gate.pi === q.pi;
}
function elrondSees() {
  const v = viewer();
  return v != null && G && G.nextEv && P(v) && P(v).alive && handHas(v, 'seesNextEvent');
}
function evShow() {
  const e = G.event ? EVMAP[G.event] : null,
    r = G.relic != null ? RELICS[G.relic] : null;
  msg =
    (r ? 'Событие: ' + r.txt : G.event ? '' : 'Событий ещё не было.') +
    (G.event && !r ? 'Событие: ' + EVMAP[G.event].txt : '') +
    (elrondSees() ? '\nЭлронд (на руке): следующее событие — ' + evNextTxt(G.nextEv) : '');
  renderAlert();
}
function evPanelHtml() {
  const q = G.evq[0],
    p = P(q.pi),
    e = EVMAP[G.event];
  let h = `<h3>Событие</h3><p><b>${esc(e.txt)}</b></p><h4>${esc(EVQ_MSG[q.kind](q))}</h4>`;
  if (q.kind === 'arrange') {
    const a = G[q.k],
      n = aliveN();
    EVAR = EVAR && EVAR.k === q.k ? EVAR : { k: q.k, list: [] };
    const others = a.slice(0, n).filter(x => !EVAR.list.includes(x));
    h +=
      `<p>Нажимайте фракции по порядку сверху вниз, свою тоже.</p><p>Порядок: ${EVAR.list.map(x => crest(x) + esc(P(x).f)).join(' → ') || '—'}</p><div class="ob">` +
      others.map(x => btn(esc(P(x).f), `EVAR.list.push(${x});render()`)).join('') +
      `</div>`;
    if (!others.length) {
      ET = { label: 'Готово', js: 'evArrange(EVAR.list);EVAR=null;render()' };
      ET_READY = true;
    }
    h += `<div class="ob">` + btn('Сначала', 'EVAR.list=[];render()') + `</div>`;
    return h;
  }
  if (q.kind === 'ret1') {
    const H = HEROES[p.f];
    cardFac = p.f;
    h +=
      `<div class="cards">` +
      byStr(p.f, p.discard)
        .filter(i => q.str == null || H[i][1] === q.str)
        .map(i => cardHtml(H[i], `evPick(${i});render()`))
        .join('') +
      `</div>`;
    if (q.str == null) ET = { label: 'Не возвращать', js: 'evPick(null);render()' };
    return h;
  }
  if (q.t != null) {
    const u = G.units[q.t];
    h +=
      `<p>Какой отряд распустить в «${esc(D.names[q.t])}»?</p><div class="ob">` +
      u.map((x, i) => btn(esc(UNIT[x].name), `evPickUnit(${i});render()`)).join('') +
      `</div>`;
    return h;
  }
  const T = evTargets(q);
  T.forEach(t => CAN.add(t));
  if (q.kind === 'tax1' && p.coins > 0)
    h +=
      `<div class="ob">` +
      btn('Отдать 1 монету', "evPick('coin');render()", false, 'main') +
      `</div><p>или выберите территорию, где распустить отряд:</p>`;
  h +=
    `<p><small>Нажмите подсвеченную территорию на карте или кнопку:</small></p><div class="ob">` +
    T.map(t => btn(esc(D.names[t]), `evPick(${t});render()`)).join('') +
    `</div>`;
  if (q.kind === 'add' || q.kind === 'bplus' || q.kind === 'upg')
    ET = { label: 'Пропустить', js: 'evSkip();render()' };
  return h;
}
let EVAR = null;

function evCardHtml(kind, big) {
  const nx = kind === 'next';
  const rel = nx ? G.nextEv.t === 'r' : kind === 'rel';
  const tx = nx ? evNextTxt(G.nextEv) : rel ? RELICS[G.relic].txt : EVMAP[G.event].txt;
  return `<div class="${big ? 'evbig' : 'l2c'} evx ${rel ? 'rel' : 'evt'}" ${big ? '' : `onclick="l2Zoom('ev:${kind}')"`} title="${esc(tx)}"><b>${nx ? 'Следующее' : 'Событие'}</b><p><span>${esc(tx)}</span></p></div>`;
}
let EV_SEEN = null;
try {
  EV_SEEN = sessionStorage.getItem('evseen');
} catch (e) {}
function evFullCheck() {
  // в режиме наблюдателя (играют только боты) карта события не всплывает — партия идёт сама
  if (!G || !G.evN || (G.relic == null && !G.event) || G.phase === 'over' || (G.solo && G.solo.watch)) {
    evFullHide();
    return;
  }
  // показываем один раз — когда карта выпала (номер вытянутой карты в этой партии);
  // смена раунда, пока карта ещё лежит, — не повод показывать её снова
  const key = (G.gid || 'local') + ':' + G.evN;
  if (key === EV_SEEN) return;
  if (roundSplashBusy()) return; // сначала номер раунда, карта события — после него
  let el = document.getElementById('evfull');
  if (el && el.dataset.k === key) return;
  if (!el) {
    el = document.createElement('div');
    el.id = 'evfull';
    document.body.appendChild(el);
  }
  el.dataset.k = key;
  const rel = G.relic != null;
  const tx = rel ? RELICS[G.relic].txt : EVMAP[G.event].txt;
  el.innerHTML = `<h2>${rel ? 'Событие: трек ' + esc(TRK_NM[RELICS[G.relic].k] || '') : 'Событие раунда'}</h2><div class="evwrap">${evCardHtml(rel ? 'rel' : 'ev', true)}</div><div class="evtx">${esc(tx)}</div><button onclick="evFullHide(true)">Понятно</button>`;
  try {
    fitEvx();
  } catch (e) {}
}
function evFullHide(seen) {
  const el = document.getElementById('evfull');
  if (!el) return;
  if (seen) {
    EV_SEEN = el.dataset.k;
    try {
      sessionStorage.setItem('evseen', EV_SEEN);
    } catch (e) {}
  }
  el.remove();
}
function fitEvx() {
  document.querySelectorAll('.evx p').forEach(p => {
    const sp = p.firstElementChild;
    if (!sp) return;
    let s = 7.4;
    p.style.fontSize = s + 'cqw';
    while (sp.offsetHeight > p.clientHeight && s > 2.5) {
      s -= 0.3;
      p.style.fontSize = s + 'cqw';
    }
  });
}
