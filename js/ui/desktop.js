// Экран для компьютера (схема владельца 19.12)
// ===================== Новый экран для компьютера (схема владельца 19.12) =====================
let L2Z = null,
  L2CHAT_TO = -1,
  L2CHAT_SEEN = {}; // сколько личных сообщений от каждой фракции уже прочитано
function l2On() {
  return innerWidth >= 900 || (innerWidth >= 560 && innerWidth > innerHeight);
}
function isPhonePortrait() {
  return matchMedia('(pointer:coarse)').matches && innerWidth < innerHeight && innerWidth < 700;
}
function rotCheck() {
  let r = document.getElementById('rotov');
  if (!r) {
    r = document.createElement('div');
    r.id = 'rotov';
    r.innerHTML =
      '<div><div style="font-size:54px">⟳</div><b>Поверните телефон горизонтально</b><p>Игра на телефоне открывается только в горизонтальном положении</p></div>';
    document.body.appendChild(r);
  }
  r.style.display = isPhonePortrait() ? 'flex' : 'none';
  try {
    if (isPhonePortrait() && screen.orientation && screen.orientation.lock)
      screen.orientation.lock('landscape').catch(() => {});
  } catch (e) {}
}
addEventListener('resize', rotCheck);
addEventListener('orientationchange', () =>
  setTimeout(() => {
    rotCheck();
    try {
      render();
    } catch (e) {}
  }, 200)
);
setTimeout(rotCheck, 0);
function l2Box(id) {
  let e = document.getElementById(id);
  if (!e) {
    e = document.createElement('div');
    e.id = id;
    e.className = 'l2';
    document.body.appendChild(e);
  }
  return e;
}
function l2Me() {
  return NET.on ? myIndex() : G && G.solo ? G.solo.human : G && G.cur;
}
function l2Card(f, i, cls) {
  const c = HEROES[f][i],
    im = CARDIMG[f + '|' + c[0]];
  return im
    ? `<img class="l2c ${cls || ''}" src="ui/cards/${im}.webp?v=${CARDV}" alt="${esc(c[0])}" title="${esc(c[0])}" onclick="l2Zoom('${im}')">`
    : `<div class="l2c l2e">${esc(c[0])}</div>`;
}
function l2Zoom(im) {
  L2Z = L2Z === im ? null : im;
  renderL2();
}
function renderL2() {
  _renderL2();
  try {
    fitEvx();
  } catch (e) {}
}
// Зоны 1–4: рука, колоды, текущее событие, сброс
function l2HandHtml(me, pm, showHand) {
  const hand = showHand
    ? byStr(pm.f, pm.hand)
        .map(i => l2Card(pm.f, i))
        .join('')
    : '';
  const dis = showHand
    ? byStr(pm.f, pm.discard)
        .map(i => l2Card(pm.f, i, 'gone'))
        .join('')
    : '';
  const nd = showHand ? Math.max(0, 6 - pm.discard.length) : 6;
  l2Box('l2top').innerHTML =
    `<div class="l2p hand"><h5>Карты на руке${showHand ? ` (${pm.hand.length})` : ''}</h5><div class="l2row">${hand || '<i class="l2n">—</i>'}</div></div>` +
    `<div class="l2p ev"><h5>Колоды</h5><div class="l2row"><img class="l2c" src="ui/relic_back.webp" alt="Колода событий" title="Колода событий" onclick="evShow()">${elrondSees() ? evCardHtml('next') : ''}</div></div>` +
    `<div class="l2p ev"><h5>Текущее</h5><div class="l2row">${G.relic != null ? evCardHtml('rel') : ''}${G.event ? evCardHtml('ev') : ''}${G.relic == null && !G.event ? '<div class="l2c l2slot">нет</div>' : ''}</div></div>` +
    `<div class="l2p dis"><h5>Карты в сбросе</h5><div class="l2row">${dis}${'<div class="l2c l2slot"></div>'.repeat(nd)}</div></div>`;
}
// Зоны 5–6: треки и настройки
function l2TracksHtml(me, pm, showHand) {
  const cols = [
    ['ui/t_pal.png', 'Палантир', G.palantir, 'palantir'],
    ['ui/t_ark.png', 'Аркенстон', G.arken, 'arken'],
    ['ui/t_ring.png', 'Кольцо', G.ring, 'ring']
  ];
  const rows = Math.max(...cols.map(c => c[2].length));
  let tr = `<tr><th></th>${cols.map(c => `<th data-trk="${c[3]}"><img src="${c[0]}" alt="${c[1]}"></th>`).join('')}</tr>`;
  for (let r = 0; r < rows; r++)
    tr +=
      `<tr><td class="n">${r + 1}</td>` +
      cols
        .map(c => {
          const pi = c[2][r];
          if (pi == null) return '<td></td>';
          const a = P(pi).alive;
          return `<td data-trk="${c[3]}" class="${a ? '' : 'gone'}${pi === me ? ' me' : ''}"><img src="${crestF(P(pi).f)}" alt="" title="${esc(P(pi).f)}${a ? '' : ' — выбыла'}"></td>`;
        })
        .join('') +
      '</tr>';
  // кнопки создаются один раз и не перерисовываются на каждом ходу (иначе мигают и теряют нажатия);
  // меняется только таблица треков, и только когда в ней что-то поменялось
  const box = l2Box('l2left');
  if (!box.dataset.ok) {
    box.dataset.ok = 1;
    box.innerHTML = `<div class="l2p trk"><h5>Треки</h5><table></table></div><button class="l2set" onclick="toggleSettings()">⚙ Настройки</button><button class="l2set l2chb" onclick="document.body.classList.toggle('chaton')">💬 Чат</button>`;
  }
  const table = box.querySelector('.trk table');
  bindTrackTips(table);
  if (table.dataset.h !== tr) {
    table.dataset.h = tr;
    table.innerHTML = tr;
  }
}
// Зона 7: кто ходит
function l2TurnHtml(me, pm, showHand) {
  const simG = simPhase(),
    cur = G.cur;
  if (G.phase === 'over' && G.winner != null) {
    l2Box('l2cur').innerHTML =
      `<img src="${crestF(P(G.winner).f)}" alt=""><b>Игра окончена</b><small>победа: ${esc(G.winTeam ? teamName(G.winTeam) : P(G.winner).f)}</small>`;
    return;
  }
  l2Box('l2cur').innerHTML =
    (simG
      ? `<img src="${me != null ? crestF(P(me).f) : 'ui/t_ring.png'}" alt=""><b>Ходят все</b><small>готовы ${alivePlayers().filter(q => G.ready[q]).length} из ${alivePlayers().length}</small>`
      : cur != null
        ? `<img src="${crestF(P(cur).f)}" alt=""><b>${esc(P(cur).f)}</b><small>${me === cur ? 'ваш ход' : 'ходит'}</small>`
        : '') + '<span id="l2tm"></span>';
}
// Зона 8: поле увеличения
function l2ZoomHtml(me, pm, showHand) {
  const z = l2Box('l2zoom');
  z.style.display = L2Z ? '' : 'none';
  if (L2Z) {
    z.innerHTML =
      `<span class="x" onclick="l2Zoom(null)">×</span>` +
      (L2Z === 'ev:rel' || L2Z === 'ev:ev' || (L2Z === 'ev:next' && elrondSees())
        ? `<div onclick="l2Zoom(null)" style="cursor:zoom-out;height:100%;display:flex;justify-content:center">${evCardHtml(L2Z === 'ev:next' ? 'next' : L2Z === 'ev:rel' ? 'rel' : 'ev', true)}</div>`
        : `<img src="ui/cards/${L2Z}.webp" alt="" onclick="l2Zoom(null)" style="cursor:zoom-out">`);
  }
}
// Игроки по командам: [[номер команды, [игроки]], ...]; без команд — одна группа с номером 0
function l2TeamGroups() {
  const by = new Map();
  G.players.forEach((_, i) => {
    const t = teamOf(i);
    if (!by.has(t)) by.set(t, []);
    by.get(t).push(i);
  });
  return [...by.entries()].sort((a, b) => a[0] - b[0]);
}
// Зоны 9–11: игроки, кнопки, территория, запас
function l2RightHtml(me, pm, showHand) {
  const cur = G.cur;
  const un = canUndo(actor());
  const crestOf = i => {
    const p = P(i);
    const im = `<img class="${p.alive ? '' : 'gone'}${i === cur ? ' cur' : ''}" src="${crestF(p.f)}" title="${esc(p.f)}${teamOf(i) ? ' · Команда ' + teamOf(i) : ''}${p.alive ? '' : ' — выбыла'}" alt="">`;
    const who = isWatching() ? '' : 'Союзник: ';
    return i !== me && seeAlly(i)
      ? `<span class="ally" title="${who}${esc(p.f)}, золото ${p.coins}">${im}<i>${p.coins}</i></span>`
      : im;
  };
  const crs = l2TeamGroups()
    .map(([t, list]) => {
      const crests = list.map(crestOf).join('');
      return t ? `<span class="tm" title="Команда ${t}">${crests}</span>` : crests;
    })
    .join('');
  let h = `<div class="l2p pl"><h5 onclick="psTab='players';renderHud()" style="cursor:pointer">Игроки</h5><div class="crs" onclick="psTab='players';renderHud()">${crs}</div>
    <div class="btns"><button class="l2b red" ${un ? '' : 'disabled'} onclick="doUndo()">Отмена</button><button class="l2b gold${ET_READY ? ' ready' : ''}" ${ET ? '' : 'disabled'} onclick="${ET ? ET.js : ''}">${ET ? esc(ET.label) : 'Готов'}</button></div></div>`;
  const t = focus;
  if (t != null && t >= 0 && !isOff(t)) {
    const o = G.owner[t],
      f = o >= 0 ? P(o).f : null,
      u = G.units[t],
      b = G.bld[t] || {},
      od = G.orders[t];
    const hid = od && G.phase === 'plan' && ((!seeAlly(od.p) && !palSees(viewer())) || (!NET.on && G.gate));
    const bl =
      [
        CASTLE.has(t) ? '♜ замок' : '',
        b.fort ? '🏰 крепость' : '',
        b.mine ? '⛏ рудник' : '',
        b.barracks ? '⛺ казармы' : ''
      ]
        .filter(Boolean)
        .join(' · ') || '—';
    const figs =
      u.length && f
        ? u.map(x => `<img src="ui/mp/${CK[f]}_${MP[x]}.png" title="${UNIT[x].name}" alt="">`).join('')
        : '—';
    const sil = u.length
      ? strength(u, false) + (od && !hid && ORD[od.k].t !== 'S' ? ORD[od.k].b : 0) + (hasWalls(t) ? 3 : 0)
      : o >= 0
        ? hasWalls(t)
          ? 3
          : homeOwner(t) === o
            ? 1
            : 0
        : 0;
    h += `<div class="l2p ter"><h5>${esc(D.names[t])}</h5><div class="r"><span>Владелец</span><span>${f ? `<img src="${crestF(f)}" alt="">${esc(f)}` : 'ничья'}</span></div>
      <div class="r"><span>Войска</span><span class="figs">${figs}</span></div><div class="r"><span>Постройки</span><span>${bl}</span></div>
      <div class="r"><span>Приказ</span><span>${od ? `<img src="ui/${hid ? 'ord_back' : 'ord_' + od.k}.png" alt="">` : '—'}</span></div><div class="r"><span>Итоговая сила</span><b>${sil}</b></div>${o >= 0 && o !== me && seeAlly(o) ? `<div class="r"><span>Золото союзника</span><b>${P(o).coins} <img class="cnic" src="ui/coin.png" alt=""></b></div>` : ''}</div>`;
  } else
    h += `<div class="l2p ter"><h5>Территория</h5><i class="l2n">Нажмите на территорию на карте</i></div>`;
  if (pm) {
    const f = pm.f,
      row = (ic, n, a, b) => `<tr><td>${ic}${n}</td><td>${a}</td><td>${Math.max(0, b)}</td></tr>`,
      uic = x => `<img src="ui/mp/${CK[f]}_${MP[x]}.png" alt="">`;
    const fort = bldCount(me, 'fort'),
      used = usedOrders(me).size,
      tot = Object.keys(ORD).length;
    h +=
      `<div class="l2p res"><table><tr><th></th><th>На поле</th><th>В запасе</th></tr>` +
      row(uic('п'), 'Пехота', count(me, 'п'), UNIT['п'].lim - count(me, 'п')) +
      row(uic('к'), 'Всадники', count(me, 'к'), UNIT['к'].lim - count(me, 'к')) +
      row(uic('э'), 'Страж', count(me, 'э'), UNIT['э'].lim - count(me, 'э')) +
      row(uic('о'), 'Осадные орудия', count(me, 'о'), UNIT['о'].lim - count(me, 'о')) +
      row('⛏ ', 'Рудник', bldCount(me, 'mine'), BLD_LIM.mine - bldCount(me, 'mine')) +
      row('⛺ ', 'Казармы', bldCount(me, 'barracks'), BLD_LIM.barracks - bldCount(me, 'barracks')) +
      row('🏰 ', 'Крепость', fort, Math.max(0, 1 - fort)) +
      `<tr class="gold"><td><img src="ui/coin.png" alt="">Золото <b>${pm.coins}</b></td><td colspan="2">Захвачено территорий: <b>${terrCount(me)}</b></td></tr>` +
      row('<img src="ui/ord_A1.png" alt="">', 'Приказы', used, tot - used) +
      (() => {
        const dl = decreeLimit(me),
          du = G.phase === 'build' ? Math.min(dl, decUsed(me)) : 0;
        return `<tr title="Лимит указов во владычество: ${dl} (первому на треке Аркенстона +1)"><td><img src="ui/decree.svg" alt="">Указы <small>(лимит ${dl})</small></td><td>${du}</td><td>${dl - du}</td></tr>`;
      })() +
      `</table></div>`;
  }
  l2Box('l2right').innerHTML = h;
}
// Зоны 12–13: фазы и ход игры
function l2PhasesHtml(me, pm, showHand) {
  const L = [
    ['plan', 'Замыслы'],
    ['attack', 'Приказы'],
    ['build', 'Владычество']
  ];
  l2Box('l2bot').innerHTML =
    `<div class="ph"><b>Фаза</b>${L.map(([k, n]) => `<span class="${G.phase === k ? 'on' : ''}">${n}</span>`).join('')}<span class="t">Ход № ${G.round}${G.roundWin ? ' из ' + G.roundWin : ''}</span></div>`;
}
// Зона 14: чат (поле ввода не пересоздаём, чтобы не сбивать набор)
function l2ChatHtml(me, pm, showHand) {
  const ch = l2Box('l2chat');
  if (!ch.dataset.ok) {
    ch.dataset.ok = 1;
    ch.innerHTML = `<div class="cm"><h5>Чат</h5><div class="msgs"></div><div class="ask"></div><input id="l2in" maxlength="200" placeholder="Сообщение… (Enter — отправить)" onkeydown="if(event.key==='Enter')l2Send()"></div><div class="to"></div>`;
  }
  // «Все» — только общий чат; вкладка фракции — личная переписка с ней
  const priv = (m, i) => (m.p === me && m.to === i) || (m.p === i && m.to === me);
  const vis = (G.chat || []).filter(m => (L2CHAT_TO < 0 ? m.to < 0 : priv(m, L2CHAT_TO))).slice(-60);
  if (L2CHAT_TO >= 0)
    L2CHAT_SEEN[L2CHAT_TO] = (G.chat || []).filter(m => m.p === L2CHAT_TO && m.to === me).length;
  const unread = i => (G.chat || []).filter(m => m.p === i && m.to === me).length - (L2CHAT_SEEN[i] || 0);
  ch.querySelector('.msgs').innerHTML =
    vis
      .map(
        m =>
          `<div><b style="color:${fc(m.p) === '#ffffff' ? '#ffe7a3' : fc(m.p)}">${esc(P(m.p).f)}</b>${m.to >= 0 ? ` <small>→ ${esc(P(m.to).f)}</small>` : ''}: ${esc(m.tx)}</div>`
      )
      .join('') || '<i class="l2n">Сообщений нет</i>';
  const ask = ch.querySelector('.ask'),
    askHtml = botAskHtml(me, L2CHAT_TO);
  if (ask.dataset.h !== askHtml) {
    ask.dataset.h = askHtml; // перерисовываем, только когда что-то поменялось: не сбивать открытый список
    ask.innerHTML = askHtml;
  }
  ask.style.display = askHtml ? '' : 'none';
  const mm = ch.querySelector('.msgs');
  mm.scrollTop = mm.scrollHeight;
  if (L2CHAT_TO >= 0 && !(P(L2CHAT_TO) && P(L2CHAT_TO).alive)) L2CHAT_TO = -1;
  ch.querySelector('.to').innerHTML = [
    [-1, 'Все'],
    ...G.players.map((p, i) => [i, p.f]).filter(([i]) => i !== me && P(i).alive)
  ]
    .map(
      ([i, n]) =>
        `<div class="${L2CHAT_TO === i ? 'on' : ''}" onclick="L2CHAT_TO=${i};renderL2()">${esc(n)}${i >= 0 && unread(i) > 0 ? ` <span class="unr">${unread(i)}</span>` : ''}</div>`
    )
    .join('');
}
function _renderL2() {
  const on = !!G && l2On(); // и после конца игры — тот же экран, старого интерфейса нет
  document.body.classList.toggle('L2', on);
  document.body.classList.toggle('PH', on && innerHeight <= 520);
  const ids = ['l2top', 'l2left', 'l2right', 'l2bot', 'l2chat', 'l2cur', 'l2zoom'];
  if (!on) {
    ids.forEach(i => {
      const e = document.getElementById(i);
      if (e) e.style.display = 'none';
    });
    return;
  }
  ids.forEach(i => (l2Box(i).style.display = ''));
  const me = l2Me(),
    pm = me != null ? P(me) : null,
    showHand = pm && !(G.gate && !NET.on);
  l2HandHtml(me, pm, showHand);
  l2TracksHtml(me, pm, showHand);
  l2TurnHtml(me, pm, showHand);
  l2ZoomHtml(me, pm, showHand);
  l2RightHtml(me, pm, showHand);
  l2PhasesHtml(me, pm, showHand);
  l2ChatHtml(me, pm, showHand);
}
function l2Send() {
  const i = document.getElementById('l2in');
  const tx = (i.value || '').trim();
  if (!tx || !G) return;
  i.value = '';
  const r = doAct('chat', [L2CHAT_TO, tx]);
  if (r) {
    msg = r;
  }
  render();
}
(function () {
  const _z = zoomCard;
  zoomCard = function (im, ev, force) {
    if (document.body.classList.contains('L2') && im && force) {
      L2Z = im;
      renderL2();
      return;
    }
    return _z(im, ev, force);
  };
  const _r = render;
  render = function () {
    try {
      if (G && !NET.on) {
        migrateNames();
        migrateTracks();
      }
    } catch (e) {
      console.error(e);
    }
    _r.apply(this, arguments);
    try {
      renderL2();
    } catch (e) {
      console.error(e);
    }
  };
  addEventListener('resize', () => {
    try {
      renderL2();
    } catch (e) {}
  });
  try {
    if (G && !NET.on && migrateNames() | migrateTracks()) render();
  } catch (e) {
    console.error(e);
  }
  try {
    renderL2();
  } catch (e) {}
  setTimeout(() => {
    try {
      renderL2();
    } catch (e) {}
  }, 300);
})();
// нижняя панель: без прокрутки — если не помещается, чуть уменьшаем всё содержимое
function fitL2Panel() {
  const p = document.getElementById('panel');
  if (!p) return;
  const kids = [...p.children];
  if (!document.body.classList.contains('L2')) {
    p.style.removeProperty('--pf');
    kids.forEach(c => (c.style.zoom = ''));
    return;
  }
  p.style.setProperty('--pf', '14px');
  kids.forEach(c => (c.style.zoom = ''));
  let k = document.body.classList.contains('PH') ? 1 : 1.7;
  kids.forEach(c => (c.style.zoom = k.toFixed(2)));
  while (p.scrollHeight > p.clientHeight + 1 && k > 0.45) {
    k -= 0.04;
    kids.forEach(c => (c.style.zoom = k.toFixed(2)));
  }
}
(function () {
  const _r2 = renderL2;
  renderL2 = function () {
    _r2.apply(this, arguments);
    try {
      fitL2Panel();
    } catch (e) {}
  };
})();

function copyLog(b) {
  if (!G) return;
  const tx = LOGFULL ? dlogText() : G.log.join('\n');
  const ok = () => {
    if (b) {
      b.textContent = 'Скопировано ✓';
      setTimeout(() => {
        b.textContent = 'Скопировать';
      }, 1500);
    }
  };
  try {
    navigator.clipboard.writeText(tx).then(ok, () => {
      fb();
    });
  } catch (e) {
    fb();
  }
  function fb() {
    const t = document.createElement('textarea');
    t.value = tx;
    document.body.appendChild(t);
    t.select();
    try {
      document.execCommand('copy');
      ok();
    } catch (e) {}
    t.remove();
  }
}
