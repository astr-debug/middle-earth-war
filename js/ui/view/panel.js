// Панель хода: что делать в каждой фазе
// Панель хода: владычество (найм, стройка, указы)
function panelBuildHtml(pi) {
  let h = '';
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
  return h;
}
// Панель хода: замыслы и Палантир (расстановка приказов)
function panelPlanHtml(pi) {
  let h = '';
  const used = usedOrders(pi);
  {
    const elig = [];
    for (let t = 0; t < N; t++) if (G.owner[t] === pi && (G.units[t].length || hasBuildings(t))) elig.push(t);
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
  return h;
}
// Панель хода: поход (откуда, куда, какие отряды)
function panelAttackHtml(pi) {
  let h = '';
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
            ? `<label class="ck"><input type="checkbox" ${sl.take[i] ? 'checked' : ''} onchange="attackSetTake(${i},this.checked)">${UNIT[u].name}</label>`
            : `<label class="ck" style="opacity:.5"><input type="checkbox" disabled>${UNIT[u].name} — уже ходил в этом раунде</label>`
        )
        .join('') +
      (G.sel.take.every(x => x) && !hasBuildings(sl.from) && homeOwner(sl.from) < 0
        ? `<p><small>Если уйдут все, «${esc(D.names[sl.from])}» станет ничьей.</small></p>`
        : '') +
      `<div class="ob">` +
      btn('В поход', "msg=attackGo()||'';render()", false, 'main') +
      btn('Другая цель', 'attackBack();render()') +
      `</div>`;
  }
  return h;
}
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
    h += `<p class="wait">Ходит ${crest(w)}<b>${esc(P(w).f)}</b>${P(w).name ? ' (' + esc(P(w).name) + ')' : ''}. Ждём…</p>${NET.on && NET.pres && !NET.pres.includes(w) && !isBot(w) ? '<p><small>Игрок не на связи. Если он не вернётся в течение минуты, его ход будет пропущен.</small></p>' : ''}${G.gate ? `<p><small>${esc(G.gate.msg)}</small></p>` : ''}`;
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
    h += panelBuildHtml(pi);
  } else if (G.phase === 'plan' || G.phase === 'palantir') {
    h += panelPlanHtml(pi);
  } else if (G.phase === 'attack' && G.battle) {
    h += battleTab();
  } else if (G.phase === 'attack' && G.sel) {
    h += panelAttackHtml(pi);
  }
  if (!['build', 'plan', 'palantir'].includes(G.phase) && focus != null && !G.battle) h += terrInfo(focus);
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
