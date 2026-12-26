// Интерфейс: карта, панели, бой, меню и отрисовка состояния
// ===== Интерфейс v2 =====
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

let focus = null,
  msg = '';
function mineDec(pi) {
  if (pi == null || !G) return false;
  if (NET.on) return myIndex() === pi;
  if (G.solo) return pi === G.solo.human;
  return !G.gate;
}
let MPK = { key: null, gh: null, ght: null, rsc: [] };
// выбор территории кликом по карте во время боя: отступление, Мальбет, Гробок, запрос поддержки, Гвайхир, Ган-Бури-Ган
function mapPick() {
  const b = G && G.battle;
  if (!b || (!b.ask && b.stage !== 'support')) return null;
  const a = b.ask || {};
  let pi = null,
    kind = null,
    opts = null;
  if (b.stage === 'retreat' && a.kind === 'retreat') {
    pi = bp(a.side);
    kind = 'retreat';
    opts = a.opts;
  } else if (b.stage === 'choice' && ['malbeth', 'grobok', 'supreq'].includes(a.kind)) {
    pi = bp(a.side);
    kind = a.kind;
    opts = a.opts;
  } else if (b.stage === 'post' && a.kind === 'gwaihir') {
    pi = bp(a.side);
    kind = 'gwaihir';
    opts = [];
    for (let t = 0; t < N; t++)
      if (t !== b.to && G.owner[t] === pi && G.units[t].length + G.units[b.to].length <= CAP) opts.push(t);
  } else if (b.stage === 'post' && a.kind === 'ghan') {
    pi = bp(a.side);
    kind = 'ghan';
  } else if (b.stage === 'support' && b.supQ.length) {
    const ow = G.orders[b.supQ[0]] && G.orders[b.supQ[0]].p;
    if (ow != null && !b.supOffer) {
      pi = ow;
      kind = 'support';
      opts = b.supQ.filter(t => G.orders[t] && G.orders[t].p === ow);
    }
  }
  if (!kind || !mineDec(pi)) return null;
  const key = [G.round, b.to, b.stage, a.kind, a.side, G.log.length].join('|');
  if (MPK.key !== key) {
    MPK = { key, gh: null, ght: null, rsc: [], sel: [], fresh: true, t0: Date.now() };
  }
  if (kind === 'ghan') {
    const pairs = [];
    for (let f = 0; f < N; f++)
      if (G.owner[f] === pi && G.units[f].length)
        for (const t of ADJ[f])
          if (G.units[t].length < CAP && (G.owner[t] === pi || (G.owner[t] === -1 && !G.units[t].length)))
            pairs.push([f, t]);
    opts =
      MPK.ght != null
        ? []
        : MPK.gh == null
          ? [...new Set(pairs.map(x => x[0]))]
          : pairs.filter(x => x[0] === MPK.gh).map(x => x[1]);
  }
  return { kind, opts, pi };
}
function supSideOf(pi) {
  const b = G.battle;
  if (pi === b.att) return 'a';
  if (pi === b.def) return 'd';
  return b.supSide && pi in b.supSide ? b.supSide[pi] : undefined;
}
function setSupSide(pi, v) {
  const b = G.battle;
  b.supSide = b.supSide || {};
  b.supSide[pi] = v;
  if (v == null) {
    MPK.sel = [];
    supportDone();
    return;
  }
  MPK.ack = true;
  MPK.t0 = Date.now();
  render();
  pickFocus();
}
function supportDone() {
  const b = G.battle,
    mp = mapPick();
  if (!mp || mp.kind !== 'support') return;
  const side = supSideOf(mp.pi) || null;
  b.supPre = b.supPre || {};
  for (const t of mp.opts) b.supPre[t] = side && MPK.sel.includes(t) ? side : null;
  applySupPre();
  render();
}
function applySupPre() {
  const b = G && G.battle;
  let g = 0;
  while (
    b &&
    G.battle === b &&
    b.stage === 'support' &&
    b.supQ.length &&
    b.supPre &&
    b.supQ[0] in b.supPre &&
    g++ < 20
  )
    supportChoose(b.supPre[b.supQ[0]]);
}
function mapPickHtml(mp) {
  const b = G.battle,
    a = b.ask || {};
  if (mp.kind === 'support') {
    const ss = supSideOf(mp.pi),
      sd =
        mp.pi === b.att
          ? 'Вы нападаете'
          : mp.pi === b.def
            ? 'Вы защищаетесь'
            : `Вы поддерживаете ${P(ss === 'a' ? b.att : b.def).f}`;
    return `<h3>Поддержка</h3><p>Бой за «${esc(D.names[b.to])}». ${sd}. Нажимайте на зелёные территории, чтобы выбрать, какие помогут; повторное нажатие снимает выбор.</p><p>Выбрано: <b>${MPK.sel.length ? MPK.sel.map(t => esc(D.names[t])).join(', ') : 'ни одной'}</b> из ${mp.opts.length}.</p><p><small>Когда закончите, нажмите кнопку «Готово».</small></p>`;
  }
  if (MPK.fresh) {
    MPK.fresh = false;
    const o = mp.opts;
    setTimeout(() => {
      try {
        focusSet(t => o.includes(t) || t === b.to);
      } catch (e) {}
    }, 30);
  }
  const click = '<p><b>Нажмите на подсвеченную территорию на карте.</b></p>';
  if (mp.kind === 'retreat') {
    const units = b.surv.map(u => UNIT[u].name.toLowerCase());
    let h = `<h3>Отступление</h3>`;
    if (a.scatter) {
      const i = MPK.rsc.length;
      h +=
        `<p>Гришнак: каждый отряд можно отправить в свою территорию.</p><p><b>Куда идёт: ${esc(units[i] || '')}</b> (${i + 1} из ${units.length})</p>` +
        (MPK.rsc.length
          ? `<p><small>Уже выбрано: ${MPK.rsc.map((t, j) => esc(units[j]) + ' → ' + esc(D.names[t])).join(', ')}</small></p>` +
            btn('Заново', 'MPK.rsc=[];render()')
          : '');
    } else h += `<p>Выжившие (${esc(units.join(', '))}) должны отступить.</p>`;
    return (
      h +
      click +
      `<p><small>Отступать можно только в соседнюю свою или свободную территорию, где есть место.</small></p>`
    );
  }
  const skip = (l, js) => `<div class="ob">${btn(l, js)}</div>`;
  if (mp.kind === 'malbeth')
    return (
      `<h3>Мальбет</h3><p>Снимите один приказ противника: нажмите на его территорию с приказом.</p>` +
      click +
      skip('Не использовать', 'answer(null);render()')
    );
  if (mp.kind === 'grobok')
    return (
      `<h3>Гробок</h3><p>Можно перенаправить атаку на другую территорию противника без замка и крепости.</p>` +
      click +
      skip('Не перенаправлять', 'answer(null);render()')
    );
  if (mp.kind === 'supreq')
    return (
      `<h3>${esc(effName(a.side))}</h3><p>Запросите поддержку: нажмите на территорию, откуда она придёт.</p>` +
      click +
      skip('Не использовать', 'answer(null);render()')
    );
  if (mp.kind === 'gwaihir')
    return (
      `<h3>Гвайхир</h3><p>Можно перенести войска с оспариваемой территории на любую свою территорию.</p>` +
      (mp.opts.length ? click : '<p>Подходящих территорий нет.</p>') +
      skip('Остаться', 'postAnswer(null);render()')
    );
  if (mp.kind === 'ghan') {
    let h = `<h3>Ган-Бури-Ган</h3>`;
    if (MPK.gh == null)
      h += `<p>Можно один раз передвинуть свои отряды на соседнюю свободную или свою территорию.</p><p><b>Шаг 1: нажмите на свою территорию, откуда идут отряды.</b></p>`;
    else if (MPK.ght == null)
      h +=
        `<p>Откуда: <b>${esc(D.names[MPK.gh])}</b>.</p><p><b>Шаг 2: нажмите, куда они идут.</b></p>` +
        btn('Назад', 'MPK.gh=null;render()');
    else {
      const mx = Math.min(CAP - G.units[MPK.ght].length, G.units[MPK.gh].length),
        L = G.units[MPK.gh],
        f = P(G.owner[MPK.gh]).f;
      if (MPK.ghn == null || MPK.ghn > mx) MPK.ghn = mx;
      h +=
        `<p>${esc(D.names[MPK.gh])} → ${esc(D.names[MPK.ght])}. Нажмите на фигурки — сколько отрядов идёт (поместится ${mx}):</p><div class="uprow">` +
        L.map(
          (u, i) =>
            `<button class="utok${i < MPK.ghn ? ' on' : ''}" ${i >= mx ? 'disabled title="Не поместится"' : ''} onclick="MPK.ghn=${i + 1};render()"><img src="ui/mp/${CK[f]}_${MP[u]}.png" alt=""><span>${esc(UNIT[u].name)}</span></button>`
        ).join('') +
        `</div><div class="ob">` +
        btn(
          `Передвинуть: ${MPK.ghn}`,
          `postAnswer([${MPK.gh},${MPK.ght},MPK.ghn]);MPK.ghn=null;render()`,
          false,
          'main'
        ) +
        btn('Назад', 'MPK.ght=null;MPK.ghn=null;render()') +
        `</div>`;
    }
    return h + skip('Пропустить', 'postAnswer(null);render()');
  }
  return '';
}
const PICKT = {
  support: 'Поддержка',
  retreat: 'Отступление',
  malbeth: 'Мальбет',
  grobok: 'Гробок',
  supreq: 'Запрос поддержки',
  gwaihir: 'Гвайхир',
  ghan: 'Ган-Бури-Ган'
};
function pickText(mp) {
  const b = G.battle,
    a = b.ask || {};
  if (mp.kind === 'support' && mp.pi !== b.att && mp.pi !== b.def)
    return `Бой за «${D.names[b.to]}»: ${P(b.att).f} против ${P(b.def).f}. Рядом ваши территории с приказом поддержки. Кого поддержать?`;
  if (mp.kind === 'support')
    return `Бой за «${D.names[b.to]}»: ${P(b.att).f} против ${P(b.def).f}. Выберите на карте свои территории с приказом поддержки, которые помогут вам. Можно несколько или ни одной.`;
  if (mp.kind === 'retreat') {
    const u = b.surv.map(x => UNIT[x].name.toLowerCase()).join(', ');
    return a.side === 'd'
      ? `Вы проиграли бой за «${D.names[b.to]}». Выберите на карте, куда отступят выжившие: ${u}.`
      : `Келеборн отбрасывает ваши войска. Выберите на карте, куда отступят выжившие: ${u}.`;
  }
  if (mp.kind === 'malbeth')
    return 'Мальбет: выберите на карте территорию противника, с которой снять приказ.';
  if (mp.kind === 'grobok') return 'Гробок: можно выбрать на карте другую территорию противника для атаки.';
  if (mp.kind === 'supreq')
    return `${effName(a.side)}: выберите на карте территорию, откуда придёт поддержка.`;
  if (mp.kind === 'gwaihir') return 'Гвайхир: можно выбрать на карте свою территорию, куда перенести войска.';
  return 'Ган-Бури-Ган: можно передвинуть свои отряды — выберите на карте, откуда и куда.';
}
function pickFocus() {
  try {
    const mp = mapPick(),
      b = G.battle;
    if (mp) focusSet(t => mp.opts.includes(t) || t === b.to);
  } catch (e) {}
}
function renderPick() {
  let el = document.getElementById('pickm'),
    bn = document.getElementById('pickb');
  if (!el) {
    el = document.createElement('div');
    el.id = 'pickm';
    document.body.appendChild(el);
    bn = document.createElement('div');
    bn.id = 'pickb';
    document.body.appendChild(bn);
  }
  const mp = G && mapPick();
  if (!mp) {
    el.style.display = 'none';
    bn.style.display = 'none';
    return;
  }
  if (!MPK.ack) {
    el.innerHTML = `<div class="ab"><div class="ai"><img src="ui/t_ring.png" alt=""></div><div class="ah">${esc(PICKT[mp.kind])}</div><div class="at">${esc(pickText(mp))}</div><div class="ahint">${mp.kind === 'support' ? 'Ваши территории с поддержкой подсвечены <b class="g">зелёным</b>.' : 'Подходящие территории подсвечены <b>голубым</b>.'}</div><div class="af">${mp.kind === 'support' && supSideOf(mp.pi) === undefined ? btn('За ' + esc(P(G.battle.att).f), `setSupSide(${mp.pi},'a')`, false, 'main') + btn('За ' + esc(P(G.battle.def).f), `setSupSide(${mp.pi},'d')`, false, 'main') + btn('Никого', `setSupSide(${mp.pi},null)`) : btn('Выбрать на карте', 'MPK.ack=true;MPK.t0=Date.now();render();pickFocus()', false, 'main')}</div></div>`;
    el.style.display = 'flex';
    bn.style.display = 'none';
    return;
  }
  el.style.display = 'none';
  bn.innerHTML = `<b>${esc(PICKT[mp.kind])}</b> — ${mp.kind === 'support' ? 'нажимайте на <span class="g">зелёные</span> территории, потом кнопку «Готово»' : 'нажмите на <span>голубую</span> территорию на карте'}`;
  bn.style.display = 'block';
}
function mapPickClick(mp, t) {
  const b = G.battle;
  if (mp.kind === 'support') {
    const i = MPK.sel.indexOf(t);
    if (i >= 0) MPK.sel.splice(i, 1);
    else MPK.sel.push(t);
    return;
  }
  if (mp.kind === 'retreat') {
    if (b.ask.scatter) {
      MPK.rsc.push(t);
      if (MPK.rsc.length >= b.surv.length) {
        const v = MPK.rsc;
        MPK.rsc = [];
        retreatAnswer(null, v);
      }
      return;
    }
    return retreatAnswer(t);
  }
  if (mp.kind === 'malbeth' || mp.kind === 'grobok' || mp.kind === 'supreq') return answer(t);
  if (mp.kind === 'gwaihir') return postAnswer(t);
  if (mp.kind === 'ghan') {
    if (MPK.gh == null) {
      MPK.gh = t;
      return;
    }
    const mx = Math.min(CAP - G.units[t].length, G.units[MPK.gh].length);
    if (mx <= 1) return postAnswer([MPK.gh, t, 1]);
    MPK.ght = t;
  }
}
function clickT(t) {
  if (!G) {
    if (MSEL.on) mselToggle(t);
    return;
  }
  if (isOff(t)) return;
  if (G.phase === 'event' && !G.battle) {
    const q = G.evq && G.evq[0];
    if (q && evCanAct(q) && q.t == null && evTargets(q).includes(t)) {
      evPick(t);
      render();
    }
    return;
  }
  {
    const mp = mapPick();
    if (mp) {
      if (!MPK.ack || Date.now() - (MPK.t0 || 0) < 700) return; // защита от случайного двойного клика по «Завершить бой»
      if (!mp.opts.includes(t)) {
        msg = 'Сюда нельзя — выберите подсвеченную территорию';
        renderAlert();
        return;
      }
      mapPickClick(mp, t);
      render();
      return;
    }
  }
  if (G.gate) return;
  msg = '';
  if (G.phase === 'attack' && G.sel && !G.battle) {
    if (G.sel.stage === 'from') attackPickFrom(t);
    else if (G.sel.stage === 'to') {
      if (canReach(G.sel.from, t, G.cur)) {
        const r = attackPickTo(t);
        if (r) {
          msg = r;
          renderAlert();
        }
      } else attackPickFrom(t);
    }
  }
  focus = t;
  render();
}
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
// случайные фракции: заменить «?» на свободные фракции
function resolveRandom(fs, off) {
  const taken = new Set(fs.filter(f => f !== '?'));
  const free = Object.keys(FACTIONS)
    .filter(f => !taken.has(f) && !(off || []).includes(homeT(f)))
    .sort(() => Math.random() - 0.5);
  return fs.map(f => (f === '?' ? free.shift() : f));
}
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
  const v = viewer();
  if (v == null) return false;
  if (p === v) return true;
  return !!teamOf(v) && allied(p, v);
}
function renderAny() {
  render();
}
function renderTracks() {
  const el = document.getElementById('trk');
  if (!el) return;
  el.style.display = 'none';
  return;
  if (!G || !G.arken) {
    el.style.display = 'none';
    return;
  }
  if (!el.dataset.init) {
    el.dataset.init = 1;
    if (innerWidth < 760) el.classList.add('min');
  }
  const cols = [
    ['Аркенстон', G.arken],
    ['Палантир', G.palantir],
    ['Кольцо', G.ring]
  ].map(([n, l]) => [n, l.filter(i => P(i).alive)]);
  const rows = Math.max(...cols.map(c => c[1].length));
  let h =
    '<div class="hd" onclick="this.parentNode.classList.toggle(\'min\')">Треки ▾</div><table><tr><th></th>' +
    cols.map(c => '<th>' + c[0] + '</th>').join('') +
    '</tr>';
  for (let r = 0; r < rows; r++) {
    h +=
      `<tr class="${r === 0 ? 'top' : ''}"><td class="n">${r + 1}</td>` +
      cols
        .map(c => {
          const pi = c[1][r];
          return pi == null ? '<td></td>' : `<td>${crest(pi)}${esc(P(pi).f)}</td>`;
        })
        .join('') +
      '</tr>';
  }
  el.innerHTML = h + '</table>';
  el.style.display = 'block';
}
function fixOldState() {
  if (!G) return;
  if (G.relic != null && !RELICS[G.relic]) G.relic = null;
  if (G.event && !EVMAP[G.event]) G.event = null;
  if (
    G.nextEv &&
    ((G.nextEv.t === 'r' && !RELICS[G.nextEv.i]) || (G.nextEv.t === 'e' && !EVMAP[G.nextEv.id]))
  )
    G.nextEv = null;
}
function render() {
  if (window._SIM) return;
  fixOldState();
  if (G) menuShow(false);
  try {
    renderPause();
  } catch (e) {}
  try {
    evFullCheck();
  } catch (e) {}
  document.body.classList.toggle('nogame', !G);
  applyOff();
  document.body.classList.toggle('msel', !G && MSEL.on);
  renderTracks();
  if (G && NET.on && G.gate && G.gate.pi === myIndex()) {
    G.gate = null;
    focus = null;
  }
  if (G && G.solo && G.gate) {
    G.gate = null;
  }
  if (G) {
    save();
    if (NET.on) {
      const s0 = JSON.stringify(G);
      if (s0 !== NET.last) {
        G.v = (G.v || 0) + 1;
        save();
        netPushState();
      }
    }
  }
  if (G && G.battle && G.battle.supPre) applySupPre();
  if (G && G.battle && G.battle.supOffer) supOfferAsk();
  const MPC = G ? mapPick() : null;
  const MS = !G && MSEL.on ? mselState() : null;
  for (let t = 0; t < N; t++) {
    const o = G ? G.owner[t] : -1,
      p = paths[t];
    p.style.fill = o >= 0 ? hexA(fc(o), LIGHT.includes(fc(o)) ? 0.2 : 0.32) : 'rgba(0,0,0,0.12)';
    p.style.stroke = o >= 0 ? hexA(fc(o), 0.95) : '';
    p.style.strokeWidth = '';
    if (MS) {
      const off = MSEL.off.has(t),
        lk = MS.lock.has(t);
      p.style.fill = off ? 'rgba(5,3,2,.8)' : lk ? 'rgba(255,215,120,.2)' : 'rgba(255,215,120,.08)';
      p.style.stroke = off ? 'rgba(120,90,60,.35)' : lk ? '#ffd77a' : '#e8c36a';
      p.style.strokeWidth = lk ? '3.2' : off ? '' : '2';
    } else if (G && isOff(t)) {
      p.style.fill = 'rgba(5,3,2,.8)';
      p.style.stroke = 'rgba(80,60,40,.4)';
    }
    p.classList.toggle('own', o >= 0);
    p.classList.toggle('sel', focus === t);
    p.classList.toggle('rt', !!(G && MPC && MPC.kind !== 'support' && MPC.opts.includes(t)));
    p.classList.toggle(
      'sp',
      !!(G && MPC && MPC.kind === 'support' && MPC.opts.includes(t) && !MPK.sel.includes(t))
    );
    p.classList.toggle('spon', !!(G && MPC && MPC.kind === 'support' && MPK.sel.includes(t)));
    let hl = false;
    if (G && G.phase === 'attack' && G.sel && !G.battle && !G.gate) {
      if (
        G.sel.stage === 'to' &&
        canReach(G.sel.from, t, G.cur) &&
        !(G.owner[t] >= 0 && G.owner[t] !== G.cur && allied(G.cur, G.owner[t]))
      )
        hl = true;
      if (G.sel.stage === 'from') {
        const oo = G.orders[t];
        if (oo && oo.p === G.cur && ORD[oo.k].t === 'A') hl = true;
      }
    }
    if (G && G.battle && (t === G.battle.to || t === G.battle.from)) hl = true;
    p.classList.toggle('hl', hl);
  }
  gU.innerHTML = '';
  if (MS)
    for (const [f, t] of MS.homes) {
      const [x, y, r] = D.pt[t];
      const k = Math.max(0.55, Math.min(1.1, r / 70));
      img({
        href: crestF(f),
        x: x - 26 * k,
        y: y - 26 * k,
        width: 52 * k,
        height: 52 * k,
        filter: 'url(#sh)'
      });
    }
  if (G)
    for (let t = 0; t < N; t++) {
      const [x, y, r] = D.pt[t];
      const k = Math.max(0.55, Math.min(1.1, r / 70));
      const o = G.owner[t];
      const icons =
        (CASTLE.has(t) ? '♜' : '') +
        (G.bld[t].fort ? '🏰' : '') +
        (G.bld[t].mine ? '⛏' : '') +
        (G.bld[t].barracks ? '⛺' : '');
      const us = G.units[t];
      if (us.length) {
        const H = 70 * k;
        const ws = us.map(u => MPW[u] * H);
        const tot = ws.reduce((a, b) => a + b, 0) + (us.length - 1) * 4 * k;
        let cx = x - tot / 2;
        img({
          href: 'ui/crest_' + CK[P(o).f] + '.png',
          x: x - 27 * k,
          y: y - H / 2 - 58 * k,
          width: 54 * k,
          height: 54 * k,
          filter: 'url(#sh)'
        });
        us.forEach((u, i) => {
          img({
            href: `ui/mp/${CK[P(o).f]}_${MP[u]}.png`,
            x: cx,
            y: y - H / 2,
            width: ws[i],
            height: H,
            filter: 'url(#sh)'
          });
          cx += ws[i] + 4 * k;
        });
        if (icons)
          el('text', { x: x + 40 * k, y: y - H / 2 - 14 * k, class: 'tw', 'font-size': 34 * k }, icons);
      } else {
        if (o >= 0)
          img({
            href: 'ui/crest_' + CK[P(o).f] + '.png',
            x: x - 22 * k,
            y: y - 22 * k,
            width: 44 * k,
            height: 44 * k,
            opacity: 0.9,
            filter: 'url(#sh)'
          });
        if (icons) el('text', { x, y: y - 28 * k, class: 'tw', 'font-size': 38 * k }, icons);
      }
      const bb = G.battle;
      const od =
        G.orders[t] ||
        (bb && bb.ok && G.phase === 'attack' && t === bb.from && ORD[bb.ok] ? { p: bb.att, k: bb.ok } : null);
      if (od) {
        const hidden = G.phase === 'plan' && (!seeAlly(od.p) || (!NET.on && G.gate));
        const sz = 62 * k,
          oy = y + (us.length ? 40 * k : 26 * k);
        img({
          href: hidden ? 'ui/ord_back.png' : 'ui/ord_' + od.k + '.png',
          x: x - sz / 2,
          y: oy,
          width: sz,
          height: sz,
          filter: 'url(#sh)'
        });
      }
    }
  if (G && G.battle && G.phase === 'attack')
    try {
      drawAttack();
    } catch (e) {}
  if (!G) {
    topb.style.display = '';
    topb.innerHTML = '<b>Битва за Средиземье</b>';
    renderBattle();
    renderHud();
    gateEl.style.display = 'none';
    renderMsel();
    if (MSEL.on) {
      menuShow(false);
      return;
    }
    if (NET.on) {
      menuShow(true, true);
      renderLobby();
    } else renderSetup();
    return;
  }
  const ph = {
    build: 'Владычество',
    plan: 'Замыслы',
    palantir: 'Палантир',
    attack: 'Приказы',
    over: 'Игра окончена'
  }[G.phase];
  topb.innerHTML = `<b>Раунд ${G.round}</b> · ${ph}${G.cur != null && G.phase !== 'over' ? ` · ход: ${crest(G.cur)}${esc(P(G.cur).f)}` : ''}`;
  if (NET.on) {
    const me = myIndex();
    topb.innerHTML += me != null ? ` · вы: ${crest(me)}${esc(P(me).f)}` : ' · зритель';
  }
  topb.style.display = 'none';
  if (G.gate && !NET.on) {
    gateEl.style.display = 'flex';
    gateEl.innerHTML = `<div class="gbox"><div class="ringbg"><img loading="lazy" src="${crestF(P(G.gate.pi).f)}" alt=""></div><h2>Передайте устройство: ${esc(P(G.gate.pi).f)}</h2><p>${esc(G.gate.msg)}</p><button class="main" onclick="G.gate=null;focus=null;render()">Я — ${esc(P(G.gate.pi).f)}, показать</button></div>`;
  } else gateEl.style.display = 'none';
  renderPanel();
  renderBattle();
  renderResult();
  renderOver();
  renderAlert();
  renderPick();
  renderTut();
  if (!G.gate && !G.battle) turnBanner();
  try {
    autoFocus();
  } catch (e) {}
  try {
    botHook();
  } catch (e) {
    console.error(e);
  }
}
function playersBox() {
  return (
    `<div class="pl"><div class="pr hd"><span></span><span>Фракция</span><span><img class="cnic" src="ui/coin.png" alt="монет"></span><span>Терр.</span><span title="Аркенстон / Палантир / Кольцо">А/П/К</span></div>` +
    G.arken
      .map(pi => {
        const p = P(pi);
        return `<div class="pr ${p.alive ? '' : 'dead'}">${crest(pi)}<b>${esc(p.f)}${teamOf(pi) ? ` <small>(К${teamOf(pi)})</small>` : ''}${p.name ? ` <small>${esc(p.name)}</small>` : ''}</b><span>${seeAlly(pi) ? p.coins : '?'}</span><span>${terrCount(pi)}</span><span>${G.arken.indexOf(pi) + 1}/${G.palantir.indexOf(pi) + 1}/${G.ring.indexOf(pi) + 1}</span></div>`;
      })
      .join('') +
    `</div>`
  );
}
function terrInfo(t) {
  return '';
  const o = G.owner[t],
    b = G.bld[t];
  const bl = [
    CASTLE.has(t) ? 'замок' : '',
    b.fort ? 'крепость' : '',
    b.mine ? 'рудник' : '',
    b.barracks ? 'казарма' : ''
  ]
    .filter(Boolean)
    .join(', ');
  return `<div class="ti"><b>${esc(D.names[t])}</b>${bl ? ' · ' + bl : ''}<br>${o >= 0 ? esc(P(o).f) : 'ничья'} · ${G.units[t].length ? G.units[t].map(u => UNIT[u].name).join(', ') : 'нет войск'}<br><small>Соседи: ${[...ADJ[t]].map(n => esc(D.names[n])).join(', ')}</small></div>`;
}
function otok(k, js, dis, cls) {
  if (G && G.phase === 'plan' && evOrdBanned(k)) dis = true;
  return `<button ${dis ? 'disabled' : ''} class="otok ${cls || ''}" onclick="${js}"><img src="ui/ord_${k}.png" alt=""><span>${ORD[k].label}</span></button>`;
}
function btn(label, js, dis, cls) {
  return `<button ${dis ? 'disabled' : ''} class="${cls || ''}" onclick="${js}">${label}</button>`;
}
function act(t, w) {
  msg = doAct('buy', [t, w]) || '';
  render();
}
function actor() {
  return G ? (NET.on ? myIndex() : G.cur) : null;
}
function simPhase() {
  return G && G.online && G.phase === 'plan';
}
function doUndo() {
  const r = doAct('undo', []);
  if (r && r !== 'Нечего отменять') msg = r;
  render();
}
addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'я' || e.code === 'KeyZ') && G && !G.battle) {
    e.preventDefault();
    doUndo();
  }
});
function renderPanel() {
  ET = null;
  CAN = new Set();
  ET_READY = false;
  let h = '';
  const pi = simPhase() ? myIndex() : G.cur;
  let waiting =
    NET.on &&
    G.phase !== 'over' &&
    (G.gate ? G.gate.pi !== myIndex() : pi !== myIndex()) &&
    !(G.battle && G.battle.stage === 'reveal' && myIndex() === G.battle.def);
  if (simPhase()) waiting = pi == null || !P(pi).alive || !!(G.ready && G.ready[pi]);
  if (G.solo && botBusy()) waiting = true;
  if (NET.on)
    h += `<div class="net">Комната <b>${NET.room}</b> · ${esc(NET.status)} <button onclick="netResync()" style="padding:2px 6px;font-size:11px">Синхронизировать</button></div>`;
  const mi = NET.on ? myIndex() : null;
  if (NET.on && G.phase !== 'over' && mi == null) {
    const free = G.players.map((p, i) => i).filter(i => P(i).alive && !(NET.pres || []).includes(i));
    h += `<h3>Вы в комнате как зритель</h3><p><small>Если это вы и вы играли с другого устройства — выберите свою фракцию, чтобы продолжить игру отсюда.</small></p><div class="ob">${free.map(i => btn(crest(i) + esc(P(i).f) + (P(i).name ? ' (' + esc(P(i).name) + ')' : ''), `uiAsk('Продолжить игру за ${esc(P(i).f)} с этого устройства?',()=>claimPlayer(${i}))`)).join('') || '<small>Все игроки сейчас на связи.</small>'}</div>`;
  } else if (NET.on && G.phase !== 'over' && mi != null && !P(mi).alive) {
    h += `<h3>Вы выбыли</h3><p><small>Вы остаётесь в комнате как наблюдатель и видите всю партию до конца.</small></p>`;
    if (G.battle) h += battleTab();
  } else if (G.phase === 'over') {
    h += `<h3>Победа: ${G.winTeam ? esc(teamName(G.winTeam)) : esc(P(G.winner).f)}</h3>`;
  } else if (waiting && simPhase()) {
    const left = alivePlayers().filter(q => !G.ready[q]);
    h += `<h3>${G.phase === 'plan' ? 'Замыслы' : 'Владычество'}</h3><p class="wait">Вы закончили. Ждём остальных: ${left.map(q => crest(q) + '<b>' + esc(P(q).f) + '</b>').join(', ') || '—'}</p><p><small>Все игроки делают эту фазу одновременно. Как только все нажмут «Готово», игра пойдёт дальше.</small></p>`;
  } else if (waiting) {
    const w = G.solo && botBusy() ? decider() : G.gate ? G.gate.pi : pi;
    h += `<p class="wait">Ходит ${crest(w)}<b>${esc(P(w).f)}</b>${P(w).name ? ' (' + esc(P(w).name) + ')' : ''}. Ждём…</p>${NET.pres && !NET.pres.includes(w) ? '<p><small>Игрок не на связи. Если он не вернётся в течение минуты, его ход будет пропущен.</small></p>' : ''}${G.gate ? `<p><small>${esc(G.gate.msg)}</small></p>` : ''}`;
    if (G.battle) h += battleTab();
  } else if (G.phase === 'event' && !G.battle && G.evq && G.evq.length && evCanAct(G.evq[0])) {
    h += evPanelHtml();
  } else if (mapPick()) {
    const mp = mapPick();
    h += mapPickHtml(mp);
    if (mp.kind === 'support' && MPK.ack) {
      ET = { label: 'Готово', js: 'supportDone()' };
      ET_READY = true;
    }
  } else if (G.gate) {
    h += `<p>Ожидание: ${esc(P(G.gate.pi).f)}</p>`;
  } else if (G.phase === 'build') {
    h += `<h3>Владычество<span class="mob"> · ${P(pi).coins} <img class="cnic" src="ui/coin.png" alt=""> · ${decreeLimit(pi) - decUsed(pi)}/${decreeLimit(pi)} <img class="cnic dci" src="ui/decree.svg" alt=""></span></h3>`;
    {
      const out = decreeLimit(pi) - decUsed(pi) <= 0 || P(pi).coins <= 0;
      for (let t = 0; t < N; t++) if (G.owner[t] === pi && canRecruitAt(t)) CAN.add(t);
      h += steps(
        [
          'Нажмите на свою территорию (мигают замки, крепости и казармы — там можно нанимать)',
          'Покупайте войска, улучшения и постройки. Монеты, указы и лимиты видны на панели',
          'Когда закончите, нажмите кнопку «Готово»'
        ],
        out ? 2 : focus != null && G.owner[focus] === pi ? 1 : 0
      );
      ET_READY = out;
    }
    if (focus != null && G.owner[focus] === pi) {
      const t = focus,
        rec = canRecruitAt(t),
        w = hasWalls(t),
        b = G.bld[t];
      const grp = (name, inner) =>
        inner ? `<div class="bg"><span class="bgl">${name}</span><div class="ob">${inner}</div></div>` : '';
      h +=
        terrInfo(t) +
        `<div class="bgs">` +
        grp(
          'Войска',
          btn('Пехота — 1<img class="cnic" src="ui/coin.png" alt="монет">', `act(${t},'п')`, !rec) +
            btn('Осадное орудие — 1<img class="cnic" src="ui/coin.png" alt="монет">', `act(${t},'о')`, !rec) +
            (G.units[t].length
              ? [...new Set(G.units[t])]
                  .map(x => btn('Распустить: ' + UNIT[x].name.toLowerCase(), `act(${t},'disband_${x}')`))
                  .join('')
              : '')
        ) +
        grp(
          'Улучшения',
          btn(
            'Пехота → кавалерия — 1<img class="cnic" src="ui/coin.png" alt="монет">',
            `act(${t},'up_к')`,
            !rec
          ) +
            btn(
              'Кавалерия → стражи — 1<img class="cnic" src="ui/coin.png" alt="монет">',
              `act(${t},'up_э')`,
              !rec
            )
        ) +
        grp(
          'Постройки',
          btn(
            'Рудник — 1<img class="cnic" src="ui/coin.png" alt="монет">',
            `act(${t},'mine')`,
            w || b.mine || bldCount(pi, 'mine') >= BLD_LIM.mine
          ) +
            btn(
              'Казарма — 1<img class="cnic" src="ui/coin.png" alt="монет">',
              `act(${t},'barracks')`,
              w || b.barracks || bldCount(pi, 'barracks') >= BLD_LIM.barracks
            ) +
            btn(
              'Крепость — 3<img class="cnic" src="ui/coin.png" alt="монет">',
              `act(${t},'fort')`,
              CASTLE.has(t) || b.fort || hasFort(pi)
            ) +
            (b.fort
              ? btn('Разрушить крепость', `uiAsk('Разрушить крепость?',()=>act(${t},'destroyFort'))`)
              : '') +
            (b.mine ? btn('Снести рудник', `uiAsk('Снести рудник?',()=>act(${t},'destroyMine'))`) : '') +
            (b.barracks
              ? btn('Снести казарму', `uiAsk('Снести казарму?',()=>act(${t},'destroyBarracks'))`)
              : '')
        ) +
        `</div>`;
      if (!rec)
        h += `<p><small>Нанимать и улучшать войска можно в замке, крепости или там, где есть казарма.</small></p>`;
    } else if (focus != null) h += terrInfo(focus);
    h += `<p class="inc">Доход в начале раунда: <b>${income(pi)}</b> <img class="cnic" src="ui/coin.png" alt="монет"> · лимиты войск и построек — на панели</p>`;
    ET = {
      label: 'Готово',
      js: G.online ? "msg=doAct('builddone',[])||'';focus=null;render()" : 'buildDone();focus=null;render()'
    };
  } else if (G.phase === 'plan' || G.phase === 'palantir') {
    const used = usedOrders(pi);
    {
      const elig = [];
      for (let t = 0; t < N; t++)
        if (G.owner[t] === pi && (G.units[t].length || hasBuildings(t))) elig.push(t);
      const free = Object.keys(ORD).filter(k => !used.has(k)).length,
        left = elig.filter(t => !G.orders[t]);
      const fOwn = focus != null && G.owner[focus] === pi && elig.includes(focus);
      if (G.phase === 'plan') {
        const done = !left.length || !free;
        const a = done ? 2 : fOwn && !G.orders[focus] ? 1 : 0;
        left.forEach(t => CAN.add(t));
        h +=
          `<h3>Замыслы</h3>` +
          steps(
            [
              'Нажмите на свою мигающую территорию на карте или в списке ниже',
              'Выберите для неё приказ. Каждый приказ можно поставить только один раз',
              'Когда приказы расставлены, нажмите кнопку «Готово»'
            ],
            a
          );
        ET_READY = done;
      } else {
        elig.filter(t => G.orders[t]).forEach(t => CAN.add(t));
        h +=
          `<h3>Палантир</h3>` +
          steps(
            [
              'Все приказы раскрыты. Если хотите, нажмите на свою территорию с приказом',
              'Выберите новый приказ — замена сразу завершит ход',
              'Или нажмите «Не менять» справа вверху'
            ],
            fOwn ? 1 : 0
          );
      }
    }
    if (focus != null && G.owner[focus] === pi && (G.units[focus].length || hasBuildings(focus))) {
      const cur = G.orders[focus];
      h +=
        `<div class="ti"><b>${esc(D.names[focus])}</b></div><div class="ob otoks">` +
        Object.keys(ORD)
          .map(k =>
            otok(
              k,
              G.phase === 'palantir'
                ? `setOrder(${focus},'${k}');palantirDone();render()`
                : `msg=doAct('order',[${focus},'${k}'])||'';render()`,
              (used.has(k) && !(cur && cur.k === k)) ||
                (ORD[k].t !== 'D' && !G.units[focus].length) ||
                (G.phase === 'palantir' && !cur),
              cur && cur.k === k ? 'on' : ''
            )
          )
          .join('') +
        (G.phase === 'plan'
          ? `<button class="otok rm" onclick="msg=doAct('order',[${focus},null])||'';render()"><b>✕</b><span>Убрать</span></button>`
          : '') +
        `</div>`;
    } else if (focus != null) h += terrInfo(focus);
    if (G.phase === 'plan') {
      const mine = [];
      for (let t = 0; t < N; t++)
        if (G.owner[t] === pi && (G.units[t].length || hasBuildings(t)))
          mine.push(
            `<span class="${G.orders[t] ? 'ok' : 'no'}" onclick="focus=${t};render()">${esc(D.names[t])}${G.orders[t] ? ' · ' + ORD[G.orders[t].k].label : ''}</span>`
          );
      h += `<div class="ml">${mine.join('')}</div>`;
      ET = {
        label: 'Готово',
        js: G.online ? "msg=doAct('plandone',[])||'';focus=null;render()" : 'planDone();focus=null;render()'
      };
    } else ET = { label: 'Не менять', js: 'palantirDone();focus=null;render()' };
  } else if (G.phase === 'attack' && G.battle) {
    h += battleTab();
  } else if (G.phase === 'attack' && G.sel) {
    const sl = G.sel;
    h += '<h3>Приказы</h3>';
    const atk = [];
    for (let t = 0; t < N; t++) {
      if (atkOrd(t, pi)) atk.push(t);
    }
    h +=
      steps(
        [
          'Нажмите мигающую территорию с приказом атаки (на карте или кнопкой)',
          'Нажмите соседнюю территорию — куда идти',
          'Отметьте отряды и нажмите «В поход»'
        ],
        sl.stage === 'from' ? 0 : sl.stage === 'to' ? 1 : 2
      ) +
      `<div class="ob">` +
      atk
        .map(t =>
          btn(
            esc(D.names[t]) + ' · ' + ORD[G.orders[t].k].label + (movable(t) ? '' : ' (нет свободных войск)'),
            `attackPickFrom(${t});focus=${t};render()`,
            false,
            sl.from === t ? 'on' : ''
          )
        )
        .join('') +
      `</div>`;
    if (sl.stage === 'to')
      h +=
        `<p>Атака из «${esc(D.names[sl.from])}» (${ORD[sl.k].label}).</p>` +
        btn(
          ORD[sl.k].t === 'D' ? 'Оставить для обороны (Трандуил)' : 'Снять приказ без атаки',
          'attackCancelOrder();render()'
        );
    if (sl.stage === 'units') {
      const o = G.owner[sl.to];
      h +=
        `<p><b>${esc(D.names[sl.from])} → ${esc(D.names[sl.to])}</b>${o >= 0 && o !== pi ? ` (${esc(P(o).f)})` : ''}</p><p>Какие отряды идут:</p>` +
        G.units[sl.from]
          .map((u, i) =>
            i < movable(sl.from)
              ? `<label class="ck"><input type="checkbox" ${sl.take[i] ? 'checked' : ''} onchange="G.sel.take[${i}]=this.checked">${UNIT[u].name}</label>`
              : `<label class="ck" style="opacity:.5"><input type="checkbox" disabled>${UNIT[u].name} — уже ходил в этом раунде</label>`
          )
          .join('') +
        (G.sel.take.every(x => x) && !hasBuildings(sl.from) && homeOwner(sl.from) < 0
          ? `<p><small>Если уйдут все, «${esc(D.names[sl.from])}» станет ничьей.</small></p>`
          : '') +
        `<div class="ob">` +
        btn('В поход', "msg=attackGo()||'';render()", false, 'main') +
        btn('Другая цель', "G.sel.stage='to';render()") +
        `</div>`;
    }
  }
  if (!['build', 'plan', 'palantir'].includes(G.phase) && focus != null && !G.battle) h += terrInfo(focus);
  if (G.phase !== 'over' && !waiting && !G.gate) h = h;
  panel.innerHTML = h;
  renderHud();
  fitTray();
  markCan();
}
let ET = null,
  psTab = null,
  CAN = new Set(),
  ET_READY = false;
function markCan() {
  for (let t = 0; t < N; t++) paths[t].classList.toggle('can', CAN.has(t) && focus !== t);
}
function phaseChips() {
  const L = [
    ['plan', 'Замыслы'],
    ['palantir', 'Палантир'],
    ['attack', 'Приказы'],
    ['build', 'Владычество'],
    ['event', 'Событие']
  ];
  return (
    `<div class="chips"><span class="rnd">Раунд ${G.round}</span>` +
    L.map(([k, n], i) => `<span class="chip${G.phase === k ? ' on' : ''}">${n}</span>`).join(
      '<span class="arr">›</span>'
    ) +
    `</div>`
  );
}
function steps(list, act) {
  return (
    `<ol class="steps">` +
    list
      .map(
        (t, i) =>
          `<li class="${i < act ? 'done' : i === act ? 'now' : ''}"><span class="sn">${i < act ? '✓' : i + 1}</span><span>${t}</span></li>`
      )
      .join('') +
    `</ol>`
  );
}
function fitTray() {
  const R = document.documentElement;
  R.style.removeProperty('--th');
  if (!G) return;
  requestAnimationFrame(() => {
    const have = panel.offsetHeight;
    panel.style.height = 'auto';
    const need = Math.max(panel.offsetHeight, panel.scrollHeight) + 2;
    panel.style.height = '';
    if (need <= have && panel.scrollWidth <= panel.clientWidth + 2) return;
    const mob = innerWidth <= 760,
      max = mob ? Math.max(innerHeight * 0.55, innerHeight - 200) : Math.max(innerHeight * 0.38, 280);
    R.style.setProperty('--th', Math.min(need, max) + 'px');
  });
}
addEventListener('resize', () => {
  if (G) fitTray();
});
const rbtn = (k, t, js) =>
  `<span class="rbt" data-tip="${t}" onclick="${js}"><img src="ui/b_${k}.png" alt="${t}"><img class="h" src="ui/b_${k}_h.png" alt=""><em>${t}</em></span>`;
function askSurrender() {
  const pi = NET.on ? myIndex() : G.solo ? G.solo.human : G.cur;
  if (pi == null || !P(pi).alive) {
    alert('Сейчас некому сдаваться');
    return;
  }
  uiAsk(
    `${P(pi).f}: сдаться? Все ваши войска и постройки исчезнут, земли станут ничьими, вы выбываете из игры.`,
    () => {
      msg = surrender(pi) || '';
      focus = null;
      render();
    }
  );
}
function lowFx(on) {
  document.body.classList.toggle('lowfx', on);
  try {
    localStorage.setItem('ring_lowfx2', on ? '1' : '0');
  } catch (e) {}
}
try {
  if (localStorage.getItem('ring_lowfx2') === '1') document.body.classList.add('lowfx');
} catch (e) {}
function byStr(f, L) {
  const H = HEROES[f];
  return [...L].sort((a, b) => H[b][1] - H[a][1] || a - b);
}
// выбор отрядов фигурками (Карш, Гульматар, Гольфимбул, Алатар, Салеме, потери после боя) с пересчётом силы
let UP = null;
function upCfg(kind) {
  const b = G.battle,
    a = b.ask || {};
  const s = kind === 'kill' ? b.res.L : a.side,
    o = OTH(s),
    me = bp(s),
    coins = P(me).coins;
  const C = { s, o, rows: [], preview: true };
  if (kind === 'saruman') {
    C.rows = [{ k: 'en', max: 1, dis: u => (u === 'о' ? 'Осадные орудия Саруман не переманивает' : '') }];
    C.ok = () => UP.en.length === 1;
    C.go = 'answer(UP.en[0])';
    C.lab = 'Переманить';
    C.keepEn = true;
    const L = sideUnits(o),
      mine = sideUnits(s);
    if (UP.en.length) {
      const u = L[UP.en[0]],
        perm = mine.length < CAP && count(me, u) < UNIT[u].lim;
      const why =
        count(me, u) >= UNIT[u].lim
          ? `лимит: ${UNIT[u].name.toLowerCase()} у вас уже ${count(me, u)} из ${UNIT[u].lim}`
          : `на территории нет места (максимум ${CAP} отряда)`;
      C.extra = perm
        ? 'Отряд перейдёт к вам насовсем.'
        : `${why[0].toUpperCase() + why.slice(1)} — отряд сражается за вас только в этом бою, потом вернётся к владельцу.`;
    }
    C.tmp = () => {
      const v = b.sarUnit;
      if (UP.en.length) {
        const u = L[UP.en[0]];
        b.sarUnit = { side: s, idx: UP.en[0], str: UNIT[u].str };
      }
      return () => {
        b.sarUnit = v;
      };
    };
  }
  if (kind === 'karsh') {
    C.rows = [{ k: 'en', max: 1, dis: u => (u === 'о' ? 'Осадные орудия Карш не уничтожает' : '') }];
    C.ok = () => UP.en.length === 1;
    C.go = 'answer(UP.en[0])';
    C.lab = 'Уничтожить';
  }
  if (kind === 'gulmatar') {
    C.rows = [
      {
        k: 'own',
        max: 3,
        title: `Ваши отряды — выбрано ${UP.own.length} из ${Math.min(3, sideUnits(s).length)}`
      },
      { k: 'en', max: 3, title: `Отряды противника — выберите ${UP.own.length}` }
    ];
    C.ok = () => UP.own.length > 0 && UP.own.length === UP.en.length;
    C.go = 'answer({own:UP.own.slice(),en:UP.en.slice()})';
    C.lab = 'Пожертвовать и уничтожить';
    C.hint = UP.own.length !== UP.en.length ? 'Число своих и вражеских отрядов должно совпадать.' : '';
  }
  if (kind === 'golf') {
    C.rows = [{ k: 'own', max: 1 }];
    C.ok = () => UP.own.length === 1;
    C.go = 'answer(UP.own[0])';
    C.lab = 'Пожертвовать';
    C.tmp = () => {
      const g = b.golf[s];
      b.golf[s] = UP.own.length ? true : g;
      return () => {
        b.golf[s] = g;
      };
    };
  }
  if (kind === 'alatar') {
    C.rows = [{ k: 'own', max: 99 }];
    C.ok = () => UP.own.length > 0;
    C.go = 'answer(UP.own.slice())';
    C.lab = 'Уничтожить выбранных';
    const L = sideUnits(s);
    C.extra = `Получите монет: <b>+${UP.own.reduce((x, i) => x + UNIT[L[i]].str, 0)}</b> <img class="cnic" src="ui/coin.png" alt="">`;
  }
  if (kind === 'saleme') {
    C.rows = [
      {
        k: 'en',
        max: 1,
        dis: u =>
          u === 'о'
            ? 'Осадное орудие выбрать нельзя'
            : UNIT[u].str > coins
              ? `Не хватает монет (есть ${coins})`
              : ''
      }
    ];
    C.ok = () => UP.en.length === 1;
    C.go = 'answer(UP.en[0])';
    C.lab = 'Заплатить и забрать силу';
    const L = sideUnits(o);
    C.extra = UP.en.length
      ? `Стоимость: <b>${UNIT[L[UP.en[0]]].str}</b> <img class="cnic" src="ui/coin.png" alt=""> из ${coins}`
      : `Ваши монеты: ${coins}`;
    C.tmp = () => {
      const v = b.salemeUnit;
      if (UP.en.length) b.salemeUnit = { side: s, idx: UP.en[0], str: UNIT[L[UP.en[0]]].str };
      return () => {
        b.salemeUnit = v;
      };
    };
    C.keepEn = true;
  }
  if (kind === 'kill') {
    const n = b.ask.n;
    C.rows = [{ k: 'own', max: n, title: `Ваши отряды — выбрано ${UP.own.length} из ${n}` }];
    C.ok = () => UP.own.length === n;
    C.go = 'killAnswer(UP.own.slice())';
    C.lab = 'Уничтожить';
    C.preview = false;
    C.noskip = true;
  }
  return C;
}
function upToggle(k, i) {
  const C = upCfg(UP.kind),
    r = C.rows.find(x => x.k === k),
    L = UP[k],
    j = L.indexOf(i);
  if (j >= 0) L.splice(j, 1);
  else if (r.max === 1) {
    L.length = 0;
    L.push(i);
  } else if (L.length < r.max) L.push(i);
  render();
}
function unitPickHtml(kind) {
  const b = G.battle;
  const key = kind + '|' + G.log.length + '|' + b.to + '|' + b.stage;
  if (!UP || UP.key !== key) UP = { key, kind, own: [], en: [] };
  const C = upCfg(kind),
    s = C.s,
    o = C.o,
    A = sideUnits(s),
    B = sideUnits(o),
    fa = P(bp(s)).f,
    fb = P(bp(o)).f;
  const tok = (k, f, u, i, why) => {
    const on = UP[k].includes(i);
    return `<button class="utok${on ? ' on' : ''}" ${why ? `disabled title="${esc(why)}"` : ''} onclick="upToggle('${k}',${i})"><img src="ui/mp/${CK[f]}_${MP[u]}.png" alt=""><span>${esc(UNIT[u].name)}</span><small>${why ? esc(why) : 'сила ' + UNIT[u].str}</small></button>`;
  };
  let h = '';
  for (const r of C.rows) {
    const own = r.k === 'own',
      L = own ? A : B,
      f = own ? fa : fb;
    h += `<p class="uph">${r.title || (own ? 'Ваши отряды' : 'Отряды противника')} (${esc(f)}):</p><div class="uprow">${L.map((u, i) => tok(r.k, f, u, i, r.dis ? r.dis(u) : '')).join('')}</div>`;
  }
  if (C.preview) {
    const r0 = calcCore();
    const sA = A.slice(),
      sB = B.slice();
    const undo = C.tmp ? C.tmp() : null;
    setSideUnits(
      s,
      A.filter((_, i) => !UP.own.includes(i))
    );
    if (!C.keepEn)
      setSideUnits(
        o,
        B.filter((_, i) => !UP.en.includes(i))
      );
    let r1;
    try {
      r1 = calcCore();
    } finally {
      setSideUnits(s, sA);
      setSideUnits(o, sB);
      if (undo) undo();
    }
    const chg = (x, y) => (x === y ? `<b>${x}</b>` : `<s>${x}</s> → <b>${y}</b>`);
    h += `<p class="upr">Сила: вы ${chg(r0[s].total, r1[s].total)} · противник ${chg(r0[o].total, r1[o].total)}</p>`;
  }
  if (C.extra) h += `<p class="upr">${C.extra}</p>`;
  h += `<div class="ob">${btn(C.lab, C.go + ';UP=null;render()', !C.ok(), 'main')}${C.noskip ? '' : btn('Не использовать', 'answer(null);UP=null;render()')}</div>`;
  if (C.hint) h += `<p class="dim"><small>${C.hint}</small></p>`;
  return h;
}
function myHandHtml() {
  const pi = viewer();
  if (pi == null || !P(pi) || (G.gate && !NET.on)) return '';
  const p = P(pi),
    H = HEROES[p.f];
  return (
    `<h4 class="hh">Ваши герои · ${esc(p.f)}</h4><p class="hs">На руке (${p.hand.length})</p><div class="cards mini">${
      byStr(p.f, p.hand)
        .map(i => cardHtml(H[i], null, p.f))
        .join('') || '<small>—</small>'
    }</div>` +
    `<p class="hs">В сбросе (${p.discard.length})</p><div class="cards mini dis">${
      byStr(p.f, p.discard)
        .map(i => cardHtml(H[i], null, p.f))
        .join('') || '<small>пусто</small>'
    }</div><p><small>Когда рука пустеет, весь сброс возвращается в руку. Другие игроки ваших карт не видят.</small></p>`
  );
}
function psBody() {
  if (psTab === 'players') return myHandHtml() + '<h4 class="hh">Все игроки</h4>' + playersBox();
  if (psTab === 'tracks') {
    const cols = [
      ['Аркенстон', G.arken],
      ['Палантир', G.palantir],
      ['Кольцо', G.ring]
    ];
    const rows = Math.max(...cols.map(c => c[1].length));
    let h = '<table class="tt"><tr><th></th>' + cols.map(c => '<th>' + c[0] + '</th>').join('') + '</tr>';
    for (let r = 0; r < rows; r++)
      h +=
        `<tr class="${r === 0 ? 'top' : ''}"><td class="n">${r + 1}</td>` +
        cols
          .map(c => {
            const pi = c[1][r];
            return pi == null
              ? '<td></td>'
              : `<td class="${P(pi).alive ? '' : 'gone'}">${crest(pi)}${esc(P(pi).f)}</td>`;
          })
          .join('') +
        '</tr>';
    return h + '</table>';
  }
  if (psTab === 'set')
    return `<div class="setv">${G && G.phase !== 'over' && !G.paused && pauseMe() != null ? btn('⏸ Пауза', 'uiPause()', false, 'main') : ''}${musHtml()}${btn('Правила', "psTab='rules';renderHud()")}${btn('Игроки', "psTab='players';renderHud()")}${btn('Журнал', "psTab='log';renderHud()")}${G && (!NET.on || NET.host) ? `<label class="tmset">Время на ход: <select onchange="setTurnSec(this.value)">${TURN_OPTS.map(([v, l]) => `<option value="${v}"${v === turnSec() ? ' selected' : ''}>${l}</option>`).join('')}</select></label>` : G ? `<p class="tmset">Время на ход: ${(TURN_OPTS.find(o => o[0] === turnSec()) || [0, turnSec() + ' сек'])[1]} (меняет хозяин комнаты)</p>` : ''}${btn('Сохранить партию в файл', 'saveFile()')}${btn('Сдаться', 'askSurrender()')}${btn('Новая игра', "uiAsk(NET.on?'Выйти из комнаты? Игра у остальных продолжится.':'Начать новую игру? Текущая будет удалена.',resetGame)")}</div>`;
  if (psTab === 'log')
    return `<p style="text-align:center">${btn(LOGFULL ? 'Обычный журнал' : 'Подробный журнал (все действия)', 'LOGFULL=!LOGFULL;renderHud()')} ${btn('Скачать подробный журнал', 'dlogDownload()')}</p><div class="log">${(LOGFULL ? DLOG : G.log).slice().reverse().map(esc).join('<br>')}</div>`;
  if (psTab === 'rules')
    return `<p style="text-align:center">${btn('Как играть — коротко', 'psTab=null;window._tut=true;renderHud();renderTut()', false, 'main')} ${G ? btn('Сохранить партию в файл', 'saveFile()') : ''}</p><p style="text-align:center"><label class="ck"><input type="checkbox" ${document.body.classList.contains('lowfx') ? 'checked' : ''} onchange="lowFx(this.checked)">Без эффектов (туман, искры, анимации) — для слабых компьютеров</label><br><label class="ck"><input type="checkbox" ${
      (() => {
        try {
          return localStorage.getItem('ring_tuton') === '1';
        } catch (e) {
          return false;
        }
      })()
        ? 'checked'
        : ''
    } onchange="try{localStorage.setItem('ring_tuton',this.checked?'1':'0');localStorage.removeItem('ring_tut')}catch(e){};if(this.checked){psTab=null;window._tut=true;renderHud();renderTut()}">Обучение для новичков (подсказки в начале игры)</label>${G && G.solo ? `<br><label class="ck"><input type="checkbox" ${skipBotBattles() ? '' : 'checked'} onchange="try{localStorage.setItem('ring_skipbb',this.checked?'0':'1')}catch(e){};render()">Показывать бои между ботами</label>` : ''}</p><p style="text-align:center">${btn('Открыть книгу правил', 'openBook()', false, 'main')}</p>`;
  return '';
}
function renderHud() {
  const ps = document.getElementById('ps'),
    et = document.getElementById('et'),
    pal = document.getElementById('pal');
  const rb = document.getElementById('rb');
  if (!G) {
    ps.style.display = et.style.display = pal.style.display = rb.style.display = 'none';
    return;
  }
  rb.style.display = '';
  ps.style.display = pal.style.display = '';
  const ph = {
    build: 'Владычество',
    plan: 'Замыслы',
    palantir: 'Палантир',
    attack: 'Приказы',
    over: 'Игра окончена'
  }[G.phase];
  const tab = (k, l) =>
    `<span class="tab ${psTab === k ? 'on' : ''}" onclick="psTab=psTab==='${k}'?null:'${k}';renderHud()">${l}</span>`;
  ps.style.display = 'none';
  let pw = document.getElementById('pw');
  if (!pw) {
    pw = document.createElement('div');
    pw.id = 'pw';
    pw.onclick = e => {
      if (e.target === pw) {
        psTab = null;
        renderHud();
      }
    };
    document.body.appendChild(pw);
  }
  const ttl = { players: 'Игроки', log: 'Журнал', rules: 'Правила', set: 'Настройки' }[psTab];
  if (psTab && ttl) {
    pw.style.display = 'flex';
    pw.innerHTML = `<div class="pwb"><h3>${ttl}</h3><div class="pwc">${psBody()}</div><div class="pwf">${psTab === 'log' ? btn('Скопировать', 'copyLog(this)') + ' ' : ''}${btn('Закрыть', 'psTab=null;renderHud()')}</div></div>`;
  } else pw.style.display = 'none';
  renderTrackStrip();
  renderTerrCard();
  const me = NET.on ? myIndex() : G.solo ? G.solo.human : G.cur,
    cur = G.cur;
  const simG = simPhase();
  const rdy = simG ? alivePlayers().filter(q => G.ready[q]).length : 0;
  {
    const L = [
        ['plan', 'Замыслы'],
        ['palantir', 'Палантир'],
        ['attack', 'Приказы'],
        ['build', 'Владычество']
      ],
      ci = L.findIndex(x => x[0] === G.phase);
    let wi, wn, ws;
    if (simG) {
      wi = me != null ? crestF(P(me).f) : 'ui/t_ring.png';
      wn = 'Ходят все';
      ws = `готовы ${rdy} из ${alivePlayers().length}`;
    } else if (cur != null && G.phase !== 'over') {
      wi = crestF(P(cur).f);
      wn = P(cur).f;
      ws = me === cur && (!G.solo || !isBot(cur)) ? 'ваш ход' : 'ходит';
    } else {
      wi = 'ui/t_ring.png';
      wn = ph;
      ws = '';
    }
    const stp = L.map(
      ([k, n], i) =>
        `<span class="tst${i === ci ? ' on' : i < ci ? ' done' : ''}"><i>${i < ci ? '✓' : i + 1}</i><em>${n}</em></span>`
    ).join('<span class="tsa">›</span>');
    let ch = '';
    if (me != null && P(me)) {
      const tot = ['п', 'к', 'э', 'о'].reduce((s2, u) => s2 + count(me, u), 0),
        lim = ['п', 'к', 'э', 'о'].reduce((s2, u) => s2 + UNIT[u].lim, 0);
      ch += `<span class="tch" data-tip="Монеты"><img src="ui/coin.png" alt="">${P(me).coins}</span>`;
      if (G.phase === 'build' && G.cur === me)
        ch += `<span class="tch" data-tip="Указы: осталось из лимита на это владычество"><img src="ui/decree.svg" alt="">${decreeLimit(me) - decUsed(me)}<small>/${decreeLimit(me)}</small></span>`;
      else
        ch += `<span class="tch" data-tip="Лимит указов во владычество (первому на треке Аркенстона +1)"><img src="ui/decree.svg" alt="">Указы <b>${decreeLimit(me)}</b></span>`;
      ch += `<span class="tch wide" data-tip="Пехота ${count(me, 'п')}/${UNIT['п'].lim}, кавалерия ${count(me, 'к')}/${UNIT['к'].lim}, стражи ${count(me, 'э')}/${UNIT['э'].lim}, осадные ${count(me, 'о')}/${UNIT['о'].lim}">Войска <b>${tot}</b><small>/${lim}</small></span>`;
      ch += `<span class="tch wide${bldCount(me, 'mine') >= BLD_LIM.mine ? ' full' : ''}">Рудники <b>${bldCount(me, 'mine')}</b><small>/${BLD_LIM.mine}</small></span><span class="tch wide${bldCount(me, 'barracks') >= BLD_LIM.barracks ? ' full' : ''}">Казармы <b>${bldCount(me, 'barracks')}</b><small>/${BLD_LIM.barracks}</small></span>`;
    }
    pal.className = 'tbar';
    pal.innerHTML = `<div class="tbw"><img src="${wi}" alt=""><div><b>${esc(wn)}</b><small>Раунд ${G.round}${ws ? ' · ' + ws : ''}</small></div></div><div class="tbs">${stp}</div><div class="tbr">${ch}</div>`;
  }
  document.getElementById('rb').innerHTML =
    rbtn('key', 'Правила', "psTab=psTab==='rules'?null:'rules';renderHud()") +
    rbtn('flag', 'Журнал', "psTab=psTab==='log'?null:'log';renderHud()") +
    rbtn('wflag', 'Сдаться', 'askSurrender()') +
    rbtn('players', 'Игроки', "psTab=psTab==='players'?null:'players';renderHud()") +
    rbtn(
      'new',
      'Новая игра',
      "uiAsk(NET.on?'Выйти из комнаты? Игра у остальных продолжится.':'Начать новую игру? Текущая будет удалена.',resetGame)"
    );
  const un = canUndo(actor());
  if (ET) {
    et.style.display = '';
    et.innerHTML = `${un ? '<button class="undo" onclick="doUndo()" title="Отменить последнее действие · Ctrl+Z">↶ Отменить</button>' : ''}<button class="${ET_READY ? 'ready' : ''}" onclick="${ET.js}">${ET.label}</button>`;
  } else et.style.display = 'none';
}
function renderTerrCard() {
  let el = document.getElementById('tcard');
  if (!el) {
    el = document.createElement('div');
    el.id = 'tcard';
    document.getElementById('mapw').appendChild(el);
  }
  const t = focus;
  if (!G || t == null || t < 0 || isOff(t) || G.phase === 'over') {
    el.style.display = 'none';
    return;
  }
  const o = G.owner[t],
    b = G.bld[t] || {},
    f = o >= 0 ? P(o).f : null,
    u = G.units[t];
  const bl = [
    CASTLE.has(t) ? 'замок' : '',
    b.fort ? 'крепость' : '',
    b.mine ? 'рудник' : '',
    b.barracks ? 'казарма' : '',
    homeOwner(t) === o && o >= 0 ? 'столица' : ''
  ]
    .filter(Boolean)
    .join(', ');
  const figs =
    u.length && f
      ? u
          .map(
            x =>
              `<div><img src="ui/mp/${CK[f]}_${MP[x]}.png" alt=""><small>${UNIT[x].name.toLowerCase()}</small></div>`
          )
          .join('')
      : '<small class="none">нет войск</small>';
  el.innerHTML = `<h4>${esc(D.names[t])}</h4><div class="own">${f ? `<img src="${crestF(f)}" alt="">${esc(f)}` : 'ничья земля'}${bl ? ' · ' + bl : ''}</div><div class="figs">${figs}</div>${u.length ? `<div class="kv"><span>Сила войск</span><b>${strength(u, false)}</b></div>` : ''}`;
  el.style.display = '';
}
function renderTrackStrip() {
  const el = document.getElementById('trk');
  if (!el) return;
  if (!G || !G.arken) {
    el.style.display = 'none';
    return;
  }
  const cols = [
    ['ark', 'Аркенстон', G.arken],
    ['pal', 'Палантир', G.palantir],
    ['ring', 'Кольцо', G.ring]
  ];
  const rows = Math.max(...cols.map(c => c[2].length));
  let h =
    '<div class="ts">' +
    cols
      .map(
        c =>
          `<div class="tc"><div class="th ${c[0]}" title="${c[1]}"></div>` +
          c[2]
            .map(
              (pi, r) =>
                `<div class="tcell${r === 0 ? ' first' : ''}${P(pi).alive ? '' : ' gone'}" title="${r + 1}. ${esc(P(pi).f)}${P(pi).alive ? '' : ' — выбыла'}"><img loading="lazy" src="${crestF(P(pi).f)}" alt=""><i>${r + 1}</i></div>`
            )
            .join('') +
          '</div>'
      )
      .join('') +
    '</div>';
  el.innerHTML = h;
  el.style.display = '';
  el.className = 'strip';
}
let cardFac = null;
function cardHtml(c, click, f) {
  f = f || cardFac;
  const im = f && CARDIMG[f + '|' + c[0]];
  if (im)
    return `<div class="card full" ${click ? `onclick="${click}"` : ''}><img src="ui/cards/${im}.webp?v=${CARDV}" alt="${esc(c[0])}"><span class="zm" onclick="event.stopPropagation();zoomCard('${im}',null,true)" title="Крупно">🔍</span></div>`;
  return `<div class="card" ${click ? `onclick="${click}"` : ''}><b>${esc(c[0])} · ${c[1]}</b><div class="ic">${'🗡'.repeat(c[2])}${'🛡'.repeat(c[3])}</div><small>${esc(c[4])}</small></div>`;
}
let battleMin = false;
function seenB(id) {
  try {
    return localStorage.getItem('ring_seenb') === id;
  } catch (e) {
    return false;
  }
}
function closeResult() {
  const lb = G && G.lastBattle;
  if (lb)
    try {
      localStorage.setItem('ring_seenb', lb.id);
    } catch (e) {}
  window._seenb = lb && lb.id;
  render();
}
window.alert = t => {
  msg = String(t);
  renderAlert();
};
let askQ = null;
function uiAsk(text, fn) {
  askQ = { text, fn };
  renderAlert();
}
function askAns(y) {
  const q = askQ;
  askQ = null;
  renderAlert();
  if (y && q) q.fn();
  else if (!y && q && q.no) q.no();
}
function supOfferAns(y) {
  const b = G && G.battle,
    o = b && b.supOffer;
  if (!o) return;
  b.supOffer = null;
  supportChoose(y ? o.side : null);
  render();
}
function supOfferAsk() {
  const b = G && G.battle,
    o = b && b.supOffer;
  if (!o || askQ || !mineDec(bp(o.side))) return;
  const vsW = o.side === 'a' && hasWalls(b.to),
    od = G.orders[o.t];
  const pw = strength(G.units[o.t], vsW) + (od ? ORD[od.k].b : 0);
  askQ = {
    text: `${P(o.from).f} (бот) предлагает поддержку в бою за «${D.names[b.to]}» из «${D.names[o.t]}»: +${pw} к вашей силе. Принять?`,
    fn: () => supOfferAns(true),
    no: () => supOfferAns(false),
    yes: 'Принять',
    noL: 'Отказаться',
    keep: true
  };
}
let lastTurnKey = null;
function turnBanner() {
  if (!G || G.phase === 'over' || (G.cur == null && !simPhase())) return;
  if (G.solo && isBot(G.cur)) return;
  const key = G.round + '|' + G.phase + '|' + (simPhase() ? 'all' : G.cur);
  if (key === lastTurnKey) return;
  const first = lastTurnKey === null;
  lastTurnKey = key;
  if (first && !G.log) return;
  let el = document.getElementById('tban');
  if (!el) {
    el = document.createElement('div');
    el.id = 'tban';
    document.body.appendChild(el);
  }
  const ph =
    { build: 'Владычество', plan: 'Замыслы', palantir: 'Палантир', attack: 'Приказы' }[G.phase] || '';
  const all = simPhase(),
    me = actor();
  el.innerHTML = `<div class="tbr"><div class="tbs"></div><div class="tbg"></div><img src="${all ? (me != null ? crestF(P(me).f) : 'ui/t_ring.png') : crestF(P(G.cur).f)}" alt=""></div><div class="tbt"><small>Раунд ${G.round} · ${ph}</small><b>${all ? 'Ходят все одновременно' : 'Ходит ' + esc(P(G.cur).f)}</b></div>`;
  el.classList.remove('go');
  void el.offsetWidth;
  el.classList.add('go');
}
(function atmos() {
  const w = document.getElementById('mapw');
  if (!w) return;
  const f = document.createElement('div');
  f.className = 'fog';
  w.appendChild(f);
  const c = document.createElement('canvas');
  c.className = 'embers';
  w.appendChild(c);
  const x = c.getContext('2d');
  let P2 = [];
  function rs() {
    c.width = w.clientWidth;
    c.height = w.clientHeight;
  }
  rs();
  addEventListener('resize', rs);
  const n = innerWidth < 760 ? 18 : 42;
  for (let i = 0; i < n; i++)
    P2.push({
      x: Math.random(),
      y: Math.random(),
      r: 0.6 + Math.random() * 1.8,
      v: 0.00015 + Math.random() * 0.0005,
      d: Math.random() * 6.28,
      a: 0.25 + Math.random() * 0.6
    });
  (function tick() {
    if (document.body.classList.contains('lowfx')) {
      x.clearRect(0, 0, c.width, c.height);
      setTimeout(() => requestAnimationFrame(tick), 500);
      return;
    }
    if (c.width !== w.clientWidth || c.height !== w.clientHeight) rs();
    x.clearRect(0, 0, c.width, c.height);
    for (const p of P2) {
      p.y -= p.v;
      p.d += 0.01;
      p.x += Math.sin(p.d) * 0.0003;
      if (p.y < -0.02) {
        p.y = 1.02;
        p.x = Math.random();
      }
      const g = x.createRadialGradient(
        p.x * c.width,
        p.y * c.height,
        0,
        p.x * c.width,
        p.y * c.height,
        p.r * 4
      );
      g.addColorStop(0, `rgba(255,210,120,${p.a})`);
      g.addColorStop(1, 'rgba(255,150,40,0)');
      x.fillStyle = g;
      x.beginPath();
      x.arc(p.x * c.width, p.y * c.height, p.r * 4, 0, 6.28);
      x.fill();
    }
    requestAnimationFrame(tick);
  })();
})();
function renderTut() {
  let el = document.getElementById('tut');
  if (!el) {
    el = document.createElement('div');
    el.id = 'tut';
    document.body.appendChild(el);
  }
  let seen = true;
  try {
    seen = localStorage.getItem('ring_tuton') !== '1' || localStorage.getItem('ring_tut') === '1';
  } catch (e) {} // обучение по умолчанию выключено
  if (!G || (G.gate && !NET.on) || (seen && !window._tut)) {
    el.style.display = 'none';
    return;
  }
  const card = (n, t, x) => `<div class="tc2"><div class="tn">${n}</div><b>${t}</b><p>${x}</p></div>`;
  el.innerHTML = `<div class="tb"><h3>Как играть</h3><div class="tgrid">
   ${card(1, 'Цель', 'Захватите Средиземье: уничтожьте все чужие фракции.')}
   ${card(2, 'Раунд из 4 фаз', '<b>Замыслы</b> — тайно ставите приказы на свои земли. <b>Палантир</b> — первый на треке может заменить один приказ. <b>Приказы</b> — выполняете атаки. <b>Владычество</b> — получаете монеты, нанимаете и строите.')}
   ${card(3, 'Что делать сейчас', 'В нижней панели всегда написано по шагам, что нажать. Мигающие территории на карте — те, с которыми можно действовать. Кнопка <b>«Готово»</b> справа вверху заканчивает ваш ход.')}
   ${card(4, 'Бой', 'Выберите карту героя. Сила = войска + приказ + поддержка + герой (+3 замку или крепости при обороне). Проигравший теряет столько отрядов, сколько у победителя мечей минус щиты проигравшего.')}
   ${card(5, 'Где что', 'Слева — треки (порядок ходов, кто сильнее в бою, кто первый на Палантире). Палантир внизу слева — кто ходит, монеты, указы. Круглые кнопки: правила, журнал, сдаться, игроки, новая игра.')}
   ${card(6, 'Управление картой', 'Колесо мыши — приблизить и отдалить, зажатая левая кнопка — двигать карту. На телефоне — двумя пальцами.')}
  </div><div class="tf">${btn('Понятно, играем!', "try{localStorage.setItem('ring_tut','1')}catch(e){};window._tut=false;renderTut()", false, 'main')}</div></div>`;
  el.style.display = 'flex';
}
function renderAlert() {
  let el = document.getElementById('alrt');
  if (!el) {
    el = document.createElement('div');
    el.id = 'alrt';
    el.onclick = e => {
      if (e.target === el) {
        msg = '';
        renderAlert();
      }
    };
    document.body.appendChild(el);
  }
  {
    const pw = document.getElementById('pw');
    el.classList.toggle('ovr', !!(pw && pw.style.display === 'flex'));
  }
  if (askQ) {
    el.innerHTML = `<div class="ab"><div class="ai"><img src="ui/t_ring.png" alt=""></div><div class="at">${esc(askQ.text)}</div><div class="af">${btn(askQ.yes || 'Да', 'askAns(true)', false, 'main')}${btn(askQ.noL || 'Отмена', 'askAns(false)')}</div></div>`;
    el.style.display = 'flex';
    return;
  }
  if (!msg) {
    el.style.display = 'none';
    return;
  }
  el.innerHTML = `<div class="ab"><div class="ai"><img src="ui/t_ring.png" alt=""></div><div class="at">${esc(msg)}</div><div class="af">${btn('Понятно', "msg='';renderAlert()", false, 'main')}</div></div>`;
  el.style.display = 'flex';
}
function renderOver() {
  let el = document.getElementById('gover');
  if (!el) {
    el = document.createElement('div');
    el.id = 'gover';
    document.body.appendChild(el);
  }
  const show = !(
    !G ||
    G.phase !== 'over' ||
    G.winner == null ||
    window._overSeen === G.round + '-' + G.winner
  );
  document.body.classList.toggle('govr', show);
  if (!G || G.phase !== 'over' || G.winner == null || window._overSeen === G.round + '-' + G.winner) {
    el.style.display = 'none';
    return;
  }
  const me = NET.on ? myIndex() : G.solo ? G.solo.human : null,
    w = G.winner,
    lose = me != null && !allied(me, w);
  el.innerHTML = `<div class="gob ${lose ? 'lose' : 'win'}"><div class="gr"><img loading="lazy" src="${crestF(P(w).f)}" alt=""></div><div class="gt">${lose ? 'Поражение' : 'Победа'}</div><div class="gs">${
    G.winTeam
      ? esc(teamName(G.winTeam)) +
        ': ' +
        G.players
          .map((p, i) => i)
          .filter(i => teamOf(i) === G.winTeam)
          .map(i => esc(P(i).f))
          .join(', ')
      : esc(P(w).f)
  } захватывает Средиземье</div><div class="ob">${btn('Посмотреть карту', "window._overSeen=G.round+'-'+G.winner;render()")}${btn('Новая игра', "uiAsk('Начать новую игру?',resetGame)", false, 'main')}</div></div>`;
  el.style.display = 'flex';
}
function renderResult() {
  let el = document.getElementById('bres');
  if (!el) {
    el = document.createElement('div');
    el.id = 'bres';
    document.body.appendChild(el);
  }
  el.style.display = 'none';
  return; // окно итога боя убрано по просьбе владельца: всё видно в окне боя
  if (window._skipB && G && G.lastBattle && G.lastBattle.id !== window._skipFrom) {
    window._seenb = G.lastBattle.id;
    window._skipB = false;
  }
  const lb = G && G.lastBattle;
  if (!lb || window._seenb === lb.id || seenB(lb.id) || (G.battle && G.phase === 'attack')) {
    el.style.display = 'none';
    return;
  }
  const me = NET.on ? myIndex() : null,
    mine = me != null && (me === lb.att || me === lb.def),
    iWon = mine && (lb.W === 'a') === (me === lb.att);
  const row = (pi, side) => {
    const won = lb.W === side;
    return `<div class="crow${won ? ' w' : ''}"><span class="c0">${won ? '<img class="sw" src="ui/win_sword.png" alt="">' : ''}${crest(pi)}<b>${esc(P(pi).f)}</b></span><span>${won ? 'Победа' : 'Поражение'}</span><span>${side === 'a' ? lb.ta : lb.td}</span><span>${side === 'a' ? lb.lossA : lb.lossD}</span><span>${esc(side === 'a' ? lb.cardA : lb.cardD) || '—'}</span></div>`;
  };
  const big = mine
    ? `<div class="vbig ${iWon ? 'win' : 'lose'}"><div class="vr"></div><span>${iWon ? 'Победа' : 'Поражение'}</span></div>`
    : '';
  el.innerHTML = `${big}<div class="cr"><h3>Бой за «${esc(D.names[lb.to])}»</h3>${mine ? '' : `<p class="cw">Победитель: ${crest(lb.W === 'a' ? lb.att : lb.def)}<b>${esc(P(lb.W === 'a' ? lb.att : lb.def).f)}</b></p>`}
   <div class="chd"><span>Фракция</span><span>Итог</span><span>Сила</span><span>Потери</span><span>Герой</span></div>${row(lb.att, 'a')}${row(lb.def, 'd')}
   <div class="cft"><button onclick="closeResult()">Продолжить</button></div></div>`;
  el.style.display = 'flex';
}
document.addEventListener('mouseover', e => {
  const z = document.getElementById('czoom');
  if (z && z.className === 'on' && !(e.target.closest && e.target.closest('.card.full'))) z.className = '';
});
function zoomCard(im, ev, force) {
  let z = document.getElementById('czoom');
  if (!z) {
    z = document.createElement('div');
    z.id = 'czoom';
    z.onclick = () => {
      z.className = '';
    };
    document.body.appendChild(z);
  }
  if (!im) {
    if (z.className !== 'fix') z.className = '';
    return;
  }
  if (!force && (innerWidth < 900 || matchMedia('(hover:none)').matches)) return;
  z.innerHTML = `<img src="ui/cards/${im}.webp?v=${CARDV}" alt="">`;
  z.className = force ? 'fix' : 'on';
}
function battleTab() {
  const b = G.battle;
  return (
    `<div class="ti"><b>Бой за «${esc(D.names[b.to])}»</b><br>${crest(b.att)}${esc(P(b.att).f)} против ${crest(b.def)}${esc(P(b.def).f)}</div>` +
    btn('Открыть окно боя', 'battleMin=false;render()', false, 'main')
  );
}
function renderBattle() {
  const bEl = document.getElementById('battle');
  if (!bEl) return;
  {
    const z = document.getElementById('czoom');
    if (z && z.className === 'on') z.className = '';
  }
  if (!G || !G.battle || G.phase !== 'attack' || (G.gate && !NET.on) || mapPick()) {
    bEl.style.display = 'none';
    return;
  }
  const b = G.battle,
    pi = G.cur;
  const waiting =
    (NET.on &&
      (G.gate ? G.gate.pi !== myIndex() : pi !== myIndex()) &&
      !(b.stage === 'reveal' && myIndex() === b.def)) ||
    (G.solo && botBusy());
  let inner;
  if (waiting) {
    const w = G.solo && botBusy() ? decider() : G.gate ? G.gate.pi : pi;
    inner =
      battleHead() +
      `<p style="text-align:center" class="wait">Решает ${crest(w)}<b>${esc(P(w).f)}</b>. Ждём…</p>` +
      (b.stage === 'reveal' ? battlePanel(true, true) : '');
  } else inner = battlePanel(false, true);
  const bid = b.to + '-' + b.att + '-' + G.round;
  const fresh = window._bid !== bid;
  window._bid = bid;
  bEl.className = (battleMin ? 'min' : '') + (fresh ? ' enter' : '');
  bEl.style.display = 'flex';
  {
    const tb = document.getElementById('tban');
    if (tb && !battleMin) tb.classList.remove('go');
  }
  bEl.innerHTML = `<button class="tab" onclick="battleMin=false;render()">⚔ Бой за «${esc(D.names[b.to])}»</button><div class="bx">${btn('Свернуть', 'battleMin=true;render();try{focusSet(t=>t===G.battle.to||t===G.battle.from)}catch(e){}', false, 'x')}<div class="bxb">${inner}</div><div class="bxf"></div></div>`;
  const ft = bEl.querySelector('.bxf'),
    bb = bEl.querySelector('.bxb');
  bb.querySelectorAll('button.main').forEach(b => {
    const ob = b.closest('.ob');
    if (ob && ob.parentNode === bb) ft.appendChild(ob);
  });
  [...bb.children].filter(e => e.tagName === 'BUTTON').forEach(b => ft.appendChild(b));
  if (!ft.children.length) ft.innerHTML = '<span class="ftx">Бой</span>';
}
let BV2 = true;
function predictWin(r) {
  const b = G.battle;
  let tieA = ringRank(b.att) < ringRank(b.def);
  if (hasFx('a', 'winsTies')) tieA = true;
  if (hasFx('d', 'winsTies')) tieA = false;
  return r.a.total > r.d.total || (r.a.total === r.d.total && tieA) ? 'a' : 'd';
}
function sideV2(pi, role, sd, r, win) {
  const x = r[sd],
    c = cardOf(sd),
    f = G.battle.card[sd] && G.battle.card[sd].f;
  const it = [];
  const add = (l, v, plus) => {
    if (v) it.push(`<span><i>${l}</i><b>${plus && v > 0 ? '+' : ''}${v}</b></span>`);
  };
  add('Войска', x.units);
  add('Приказ', x.order, 1);
  if (sd === 'd') add('Замок', x.walls, 1);
  add('Поддержка', x.support, 1);
  add(c ? esc(c[0]) : 'Герой', x.card, 1);
  add('Свойства', x.extra, 1);
  add('Кольцо', x.ring, 1);
  return `<div class="side2${win === sd ? ' win' : ''}"><div class="s2h">${crest(pi)}<div><b>${esc(P(pi).f)}</b><small>${role}${win === sd ? ' · побеждает' : ''}</small></div><div class="n">${x.total}</div></div>
  <div class="s2b">${((G.battle.prev || {})[sd] || []).map(p => `<div class="s2c pv"><small>${esc(p.lbl)}</small>${cardHtml(HEROES[p.f][p.i], null, p.f)}<span class="pva">→</span></div>`).join('')}${c ? `<div class="s2c">${(G.battle.prev || {})[sd] && G.battle.prev[sd].length ? '<small>В бою</small>' : ''}${cardHtml(c, null, f)}</div>` : ''}<div class="s2l">${it.join('')}<div class="s2ss"><span>🗡 ${x.sw}</span><span>🛡 ${x.sh}</span></div></div></div></div>`;
}
function revealV2(r) {
  const b = G.battle,
    W = predictWin(r),
    L = W === 'a' ? 'd' : 'a',
    wp = bp(W),
    lp = bp(L);
  let loss = Math.max(0, r[W].sw - r[L].sh);
  if (hasFx(L, 'noLosses') || G.battle.radaA) loss = 0;
  loss = Math.min(loss, sideUnits(L).length);
  const tie = r.a.total === r.d.total;
  const why = tie
    ? hasFx(W, 'winsTies')
      ? 'Равенство сил — Арагорн побеждает при равенстве.'
      : `Равенство сил — побеждает тот, кто выше на треке Кольца: ${esc(P(wp).f)}.`
    : `${esc(P(wp).f)} сильнее на ${Math.abs(r.a.total - r.d.total)}.`;
  const lossT = loss
    ? `Потери: ${esc(P(lp).f)} — ${loss} отр. (мечи победителя ${r[W].sw} − щиты ${r[L].sh}).`
    : `Потерь нет (мечи победителя ${r[W].sw}, щиты ${r[L].sh}).`;
  return `<div class="vs2">${sideV2(b.att, 'нападает', 'a', r, W)}<div class="ring"><span>${tie ? '=' : 'VS'}</span></div>${sideV2(b.def, 'обороняется', 'd', r, W)}</div>
  <div class="verdict"><b>Побеждает ${esc(P(wp).f)} · ${r.a.total} : ${r.d.total}</b><span>${why} ${lossT}</span></div>`;
}
function battleHead() {
  const b = G.battle,
    r = b.stage === 'reveal' ? battleCalc() : null;
  if (BV2 && r) return `<h3>Бой за «${esc(D.names[b.to])}»</h3>`;
  const win = r ? (r.a.total > r.d.total ? 'a' : r.a.total < r.d.total ? 'd' : '') : '';
  const side = (pi, role, tot, sd) =>
    `<div class="side${win === sd ? ' win' : ''}">${crest(pi)}<b>${esc(P(pi).f)}</b><small>${role}</small>${r ? `<div class="n">${tot}</div>` : ''}</div>`;
  return `<h3>Бой за «${esc(D.names[b.to])}»</h3><div class="vs">${side(b.att, 'нападает', r && r.a.total, 'a')}<div class="ring"><span>${r && !win ? '=' : 'VS'}</span></div>${side(b.def, 'обороняется', r && r.d.total, 'd')}</div>`;
}
function battlePanel(ro, noHead) {
  const b = G.battle,
    me = NET.on ? myIndex() : G.cur;
  const head = noHead && !ro ? battleHead() : '';
  if (b.stage === 'support' && b.supOffer) {
    const o = b.supOffer;
    return (
      head +
      `<p>${esc(P(o.from).f)} (бот) предлагает вам поддержку из «${esc(D.names[o.t])}».</p><div class="ob">` +
      btn('Принять', 'supOfferAns(true)', false, 'main') +
      btn('Отказаться', 'supOfferAns(false)') +
      `</div>`
    );
  }
  if (b.stage === 'support') {
    const n = b.supQ[0];
    return (
      head +
      `<p>Поддержка из «${esc(D.names[n])}»:</p><div class="ob">` +
      (supOK(G.orders[n] && G.orders[n].p, 'a')
        ? btn('За ' + esc(P(b.att).f), "supportChoose('a');render()")
        : '') +
      (supOK(G.orders[n] && G.orders[n].p, 'd')
        ? btn('За ' + esc(P(b.def).f), "supportChoose('d');render()")
        : '') +
      btn('Никого', 'supportChoose(null);render()') +
      `</div>`
    );
  }
  if (b.stage === 'cardA' || b.stage === 'cardD' || b.stage === 'repick') {
    const pi = b.stage === 'cardA' ? b.att : b.stage === 'cardD' ? b.def : bp(b.repickSide);
    const p = P(pi),
      H = HEROES[p.f];
    cardFac = p.f;
    return (
      head +
      `<h4>${esc(p.f)}: выберите героя</h4><div class="cards">` +
      byStr(p.f, p.hand)
        .map(i =>
          evCardBanned(pi, i)
            ? `<div style="opacity:.35;pointer-events:none">${cardHtml(H[i], '')}</div>`
            : cardHtml(H[i], `pickCard(${i});render()`)
        )
        .join('') +
      `</div>${G.event && EVMAP[G.event].cban != null ? `<p><small>Событие: карты силы ${EVMAP[G.event].cban} сейчас нельзя использовать.</small></p>` : ''}<p><small>Сброс: ${
        byStr(p.f, p.discard)
          .map(i => esc(H[i][0]))
          .join(', ') || '—'
      }</small></p>`
    );
  }
  if (b.stage === 'choice') {
    const a = b.ask,
      pi = bp(a.side),
      p = P(pi),
      H = HEROES[p.f],
      o = OTH(a.side);
    cardFac = p.f;
    let h = head + `<h4>${esc(a.msg)}</h4>`;
    const skip = btn('Не использовать', 'answer(null);render()');
    if (a.kind === 'erestor')
      h +=
        `<div class="cards">` +
        byStr(p.f, p.hand)
          .map(i => cardHtml(H[i], `answer(${i});render()`))
          .join('') +
        `</div>` +
        btn('Оставить Эрестора', 'answer(null);render()');
    if (a.kind === 'undulus')
      h +=
        `<div class="cards">` +
        byStr(p.f, p.discard)
          .map(i => cardHtml(H[i], `answer(${i});render()`))
          .join('') +
        `</div>` +
        skip;
    if (a.kind === 't3')
      h +=
        `<div class="cards">` +
        a.opts.map(i => cardHtml(H[i], `answer(${i});render()`)).join('') +
        `</div>` +
        skip;
    if (a.kind === 'celeb')
      h +=
        `<div class="ob">` +
        a.opts
          .map((o, i) => btn(`${UNIT[o[0]].name} → ${UNIT[o[1]].name}`, `answer(${i});render()`))
          .join('') +
        `</div>` +
        skip;
    if (a.kind === 'ori')
      h +=
        `<div class="cards">` +
        byStr(p.f, p.discard)
          .map(i => cardHtml(H[i], `answer(${i});render()`))
          .join('') +
        `</div>` +
        skip;
    if (a.kind === 'defuse') {
      const od = G.orders[b.to];
      h +=
        `<div class="ob otoks" style="justify-content:center">` +
        (od ? otok(od.k, 'answer(true);render()', false, 'on') : '') +
        `</div><div class="ob" style="justify-content:center">` +
        btn('Задействовать', 'answer(true);render()', false, 'main') +
        btn('Сохранить приказ', 'answer(false);render()') +
        `</div>`;
    }
    if (a.kind === 'thranduil') {
      const used = usedOrders(pi);
      h +=
        `<div class="ob otoks">` +
        Object.keys(ORD)
          .filter(k => !used.has(k))
          .map(k => otok(k, `answer('${k}');render()`))
          .join('') +
        skip +
        `</div>`;
    }
    if (a.kind === 'malbeth' || a.kind === 'grobok')
      h +=
        `<div class="ob">` +
        a.opts
          .map(t =>
            btn(
              esc(D.names[t]) + (a.kind === 'malbeth' ? ' · ' + ORD[G.orders[t].k].label : ''),
              `answer(${t});render()`
            )
          )
          .join('') +
        skip +
        `</div>`;
    if (a.kind === 'bilbo') h += trackPickHtml(bp(a.side), 'answer');
    if (a.kind === 'supreq')
      h +=
        `<div class="ob">` +
        a.opts
          .map(t => btn(esc(D.names[t]) + ' (' + esc(P(G.owner[t]).f) + ')', `answer(${t});render()`))
          .join('') +
        skip +
        `</div>`;
    if (a.kind === 'consent')
      h +=
        `<div class="ob">` +
        btn('Да, поддержать', 'answer(true);render()', false, 'main') +
        btn('Нет', 'answer(false);render()') +
        `</div>`;
    if (['karsh', 'gulmatar', 'golf', 'alatar', 'saleme', 'saruman'].includes(a.kind))
      h += unitPickHtml(a.kind);
    if (a.kind === 'coins') h += coinPickHtml(a);
    return h;
  }
  if (b.stage === 'kill') {
    return head + `<h4>Выберите ${b.ask.n} своих отряд(а), которые погибнут</h4>` + unitPickHtml('kill');
  }
  if (b.stage === 'retreat') {
    const a = b.ask;
    if (a.scatter)
      return (
        head +
        `<h4>Гришнак: каждый отряд может отступить отдельно</h4>` +
        b.surv
          .map(
            (u, i) =>
              `<p>${UNIT[u].name}: <select class="rv">${a.opts.map(t => `<option value="${t}">${esc(D.names[t])}</option>`).join('')}</select></p>`
          )
          .join('') +
        btn(
          'Отступить',
          "retreatAnswer(null,[...document.querySelectorAll('.rv')].map(x=>+x.value));render()",
          false,
          'main'
        )
      );
    return (
      head +
      `<h4>Куда отступают выжившие?</h4><div class="ob">` +
      a.opts
        .map(t =>
          btn(esc(D.names[t]) + (G.owner[t] === -1 ? ' (свободная)' : ''), `retreatAnswer(${t});render()`)
        )
        .join('') +
      `</div>`
    );
  }
  if (b.stage === 'post') {
    const a = b.ask,
      pi = bp(a.side);
    let h = head;
    if (a.kind === 'gwaihir') {
      const opts = [];
      for (let t = 0; t < N; t++)
        if (t !== b.to && G.owner[t] === pi && G.units[t].length + G.units[b.to].length <= CAP) opts.push(t);
      h +=
        `<h4>Гвайхир: перенести войска на свою территорию?</h4><div class="ob">` +
        opts.map(t => btn(esc(D.names[t]), `postAnswer(${t});render()`)).join('') +
        btn('Остаться', 'postAnswer(null);render()') +
        `</div>`;
    }
    if (a.kind === 'ghan') {
      const opts = [];
      for (let f = 0; f < N; f++)
        if (G.owner[f] === pi && G.units[f].length)
          for (const t of ADJ[f])
            if (G.units[t].length < CAP && (G.owner[t] === pi || (G.owner[t] === -1 && !G.units[t].length)))
              opts.push([f, t]);
      h +=
        `<h4>Ган-Бури-Ган: передвинуть свои отряды на соседнюю территорию?</h4><select id="ghv">${opts.map(([f, t], i) => `<option value="${i}">${esc(D.names[f])} (${G.units[f].length}) → ${esc(D.names[t])}</option>`).join('')}</select> <select id="ghn">${[1, 2, 4].map(n => `<option value="${n}"${n === 4 ? ' selected' : ''}>${n === 4 ? 'все, сколько поместится' : n + ' отр.'}</option>`).join('')}</select>` +
        btn(
          'Передвинуть',
          `const o=${JSON.stringify(opts)}[+document.getElementById('ghv').value]; const n=+document.getElementById('ghn').value; postAnswer([o[0],o[1],n===4?0:n]);render()`,
          false,
          'main'
        ) +
        btn('Пропустить', 'postAnswer(null);render()');
    }
    if (a.kind === 'elrond') {
      const nx = EVMAP[elrondPeek()];
      h +=
        `<h4>Элронд: следующее событие — «${esc(nx.txt)}»</h4><div class="ob">` +
        btn('Оставить', 'postAnswer(false);render()') +
        btn('Убрать вниз колоды', 'postAnswer(true);render()') +
        `</div>`;
    }
    if (a.kind === 'bilbo') {
      h +=
        `<h4>Бильбо: продвиньтесь на 1 деление вверх по любому треку</h4>` +
        trackPickHtml(bp(a.side), 'postAnswer');
    }
    if (a.kind === 'pengolod') {
      h +=
        `<h4>Пенголод: опустите ${esc(P(bp(OTH(a.side))).f)} на 1 деление вниз — выберите трек</h4>` +
        trackPickHtml(bp(OTH(a.side)), 'postAnswer', true);
    }
    return h;
  }
  // reveal
  const r = battleCalc(),
    fA = P(b.att).f,
    fD = P(b.def).f;
  const row = (l, a, d) => `<tr><td>${l}</td><td>${a}</td><td>${d}</td></tr>`;
  const rt = G.ring.find(i => P(i).alive);
  const canRing =
    !G.ringUsed && !b.ring && (rt === b.att || rt === b.def) && (G.solo ? !isBot(rt) : !NET.on || me === rt);
  if (BV2)
    return (
      head +
      revealV2(r) +
      (canRing
        ? `<div class="ringbtn"><button onclick="G.battle.ring='${rt === b.att ? 'a' : 'd'}';render()"><img src="ui/t_ring.png" alt="">Использовать Кольцо <small>+1, ${esc(P(rt).f)}</small></button></div>`
        : '') +
      `${r.fx.length ? `<div class="fxl"><b>Сработали свойства:</b>${r.fx.map(x => `<div>✦ ${esc(x)}</div>`).join('')}</div>` : ''}${b.notes.length ? `<p class="bnotes">${b.notes.map(esc).join(' ')}</p>` : ''}
    <div class="ob">${NET.on && me !== b.att ? '<small>Бой завершает атакующий</small>' : G.solo && isBot(b.att) && isBot(b.def) ? btn('Дальше', 'battleResolve();render()', false, 'main') : btn('Завершить бой', 'battleResolve();render()', false, 'main')}</div>`
    );
  return (
    head +
    (canRing
      ? `<div class="ringbtn"><button onclick="G.battle.ring='${rt === b.att ? 'a' : 'd'}';render()"><img src="ui/t_ring.png" alt="">Использовать Кольцо <small>+1, ${esc(P(rt).f)}</small></button></div>`
      : '') +
    `<table class="bt"><tr><th></th><th style="color:${fc(b.att)}">${esc(fA)}</th><th style="color:${fc(b.def)}">${esc(fD)}</th></tr>
  ${row('Войска', r.a.units, r.d.units)}${row('Приказ', r.a.order, r.d.order)}${row(G.units[b.to].length ? 'Замок / крепость' : 'Пустая территория', '', r.d.walls)}${row('Поддержка', r.a.support, r.d.support)}${row('Герой', r.a.card, r.d.card)}${r.a.extra || r.d.extra ? row('Свойства героев', r.a.extra, r.d.extra) : ''}${row('Кольцо', r.a.ring, r.d.ring)}
  <tr class="tot"><td>Итого</td><td>${r.a.total}</td><td>${r.d.total}</td></tr>${row('Мечи 🗡', r.a.sw, r.d.sw)}${row('Щиты 🛡', r.a.sh, r.d.sh)}</table>
  <div class="cards two">${cardOf('a') ? cardHtml(cardOf('a'), null, P(b.att).f) : ''}${cardOf('d') ? cardHtml(cardOf('d'), null, P(b.def).f) : ''}</div>
  ${r.fx.length ? `<div class="fxl"><b>Сработали свойства:</b>${r.fx.map(x => `<div>✦ ${esc(x)}</div>`).join('')}</div>` : ''}
  ${b.notes.length ? `<p><small>${b.notes.map(esc).join('<br>')}</small></p>` : ''}
  <p><small>Мечи не добавляют силу: проигравший теряет столько отрядов, сколько у победителя мечей минус его щиты, и сам выбирает, какие. При равенстве сил побеждает тот, кто выше на треке Кольца.</small></p>
  <div class="ob">${NET.on && me !== b.att ? '<small>Бой завершает атакующий</small>' : G.solo && isBot(b.att) && isBot(b.def) ? btn('Дальше', 'battleResolve();render()', false, 'main') : btn('Завершить бой', 'battleResolve();render()', false, 'main')}</div>`
  );
}
