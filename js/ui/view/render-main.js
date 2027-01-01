// Главная отрисовка: карта, игроки, кнопки
// Заливка территорий цветом владельца, подсветка выбора
function paintTerritories(MPC, MS) {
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
}
// Гербы родовых земель на карте при выборе территорий партии
function drawLobbyHomes(MS) {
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
}
// Отряды, постройки и приказы на карте
function drawUnitsAndOrders() {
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
      const hidden = G.phase === 'plan' && ((!seeAlly(od.p) && !palSees(viewer())) || (!NET.on && G.gate));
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
}
// Экран без партии: меню, лобби или выбор карты партии
function renderMenuScreen() {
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
function render() {
  if (window._SIM) return;
  if (!NET.on) {
    fixOldState();
    if (G) rescueOffUnits();
  }
  if (G) applyOff(); // партия могла прийти с сервера или из сохранения — соседство по её карте
  if (G) menuShow(false);
  try {
    renderPause();
  } catch (e) {}
  try {
    renderRoundSplash(); // раньше карты события: сначала номер раунда
    evFullCheck();
  } catch (e) {}
  document.body.classList.toggle('nogame', !G);
  applyOff();
  document.body.classList.toggle('msel', !G && MSEL.on);
  renderTracks();
  if (!NET.on) clearSoloGate();
  // партию на этом устройстве сохраняем только в своей игре: сетевую хранит сервер
  if (G && !NET.on) save();
  if (G && G.battle && G.battle.supOffer) supOfferAsk();
  const MPC = G ? mapPick() : null;
  const MS = !G && MSEL.on ? mselState() : null;
  paintTerritories(MPC, MS);
  renderSeaRoutes();
  renderTutor();
  gU.innerHTML = '';
  if (MS) drawLobbyHomes(MS);
  if (G) drawUnitsAndOrders();
  if (G && G.battle && G.phase === 'attack')
    try {
      drawAttack();
    } catch (e) {}
  if (!G) return renderMenuScreen();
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
// Сведения о территории показывает нижняя панель (renderTerrCard), в панели хода их нет
function terrInfo() {
  return '';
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
