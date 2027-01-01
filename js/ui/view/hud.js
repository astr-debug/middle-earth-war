// Нижняя панель, карточка территории, треки, карты героев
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
    return `<div class="setv">${G && G.phase !== 'over' && !G.paused && pauseMe() != null ? btn('⏸ Пауза', 'uiPause()', false, 'main') : ''}${musHtml()}${watchSpeedHtml()}${btn('Правила', "psTab='rules';renderHud()")}${btn('Игроки', "psTab='players';renderHud()")}${btn('Журнал', "psTab='log';renderHud()")}${btn('Игра', "psTab='game';renderHud()")}${btn('Сохранить партию в файл', 'saveFile()')}${isWatching() ? btn('Закончить игру', 'askEndWatch()') : btn('Сдаться', 'askSurrender()')}${btn('Новая игра', "uiAsk(NET.on?'Выйти из комнаты? Игра у остальных продолжится.':'Начать новую игру? Текущая будет удалена.',resetGame)")}</div>`;
  if (psTab === 'game') return gameSettingsHtml();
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
    } onchange="try{localStorage.setItem('ring_tuton',this.checked?'1':'0');localStorage.removeItem('ring_tut')}catch(e){};if(this.checked){psTab=null;window._tut=true;renderHud();renderTut()}">Обучение для новичков (подсказки в начале игры)</label><br><label class="ck"><input type="checkbox" ${trackTipsOn() ? 'checked' : ''} onchange="setTrackTips(this.checked)">Подсказки к трекам при наведении</label>${G && G.solo ? `<br><label class="ck"><input type="checkbox" ${skipBotBattles() ? '' : 'checked'} onchange="try{localStorage.setItem('ring_skipbb',this.checked?'0':'1')}catch(e){};render()">Показывать бои между ботами</label>` : ''}</p><p style="text-align:center">${btn('Открыть книгу правил', 'openBook()', false, 'main')}</p>`;
  return '';
}
// Верхняя полоса: кто ходит, этапы раунда, чей ход по очереди
function renderTurnBar(me, simG, rdy, cur, ph) {
  const pal = document.getElementById('pal');
  const L = [
      ['plan', 'Замыслы'],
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
  const ttl = { players: 'Игроки', log: 'Журнал', rules: 'Правила', set: 'Настройки', game: 'Игра' }[psTab];
  if (psTab && ttl) {
    pw.style.display = 'flex';
    setPanelWindow(
      pw,
      `<div class="pwb"><h3>${ttl}</h3><div class="pwc">${psBody()}</div><div class="pwf">${psTab === 'log' ? btn('Скопировать', 'copyLog(this)') + ' ' : ''}${btn('Закрыть', 'psTab=null;renderHud()')}</div></div>`
    );
  } else {
    pw.style.display = 'none';
    pw.dataset.h = '';
  }
  renderTrackStrip();
  renderTerrCard();
  const me = NET.on ? myIndex() : G.solo ? G.solo.human : G.cur,
    cur = G.cur;
  const simG = simPhase();
  const rdy = simG ? alivePlayers().filter(q => G.ready[q]).length : 0;
  renderTurnBar(me, simG, rdy, cur, ph);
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
// Наблюдатель заканчивает партию ботов: она останавливается и удаляется, открывается главное меню
function askEndWatch() {
  uiAsk('Закончить игру? Боты остановятся, партия будет удалена.', resetGame);
}
// Открыть или закрыть настройки (кнопка ⚙ и клавиша Escape; Escape закрывает любое открытое окно)
function toggleSettings() {
  psTab = psTab ? null : 'set';
  renderHud();
}
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !G || G.phase === 'over') return;
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
  if (askQ) return askAns(false); // открыт вопрос «да/нет» — Escape отвечает «нет»
  e.preventDefault();
  toggleSettings();
});
// Окно «Настройки/Журнал/Игроки/Правила»: пока партия идёт, меняются только те части окна,
// которые стали другими (morphHtml), и прокрутка сохраняется — кнопки не пропадают под пальцем
function setPanelWindow(pw, html) {
  if (pw.dataset.h === html) return;
  const same = pw.dataset.tab === psTab;
  pw.dataset.h = html;
  pw.dataset.tab = psTab;
  if (!same) {
    pw.innerHTML = html; // другое окно — рисуем заново
    return;
  }
  const box = pw.querySelector('.pwc'),
    top = box ? box.scrollTop : 0;
  morphHtml(pw, html);
  const now = pw.querySelector('.pwc');
  if (now) now.scrollTop = top;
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

// Настройки → «Игра»: время на ход, бои между ботами, подсказки
function gameSettingsHtml() {
  const time =
    G && (!NET.on || NET.host)
      ? `<label class="tmset">Время на ход: <select onchange="setTurnSec(this.value)">${TURN_OPTS.map(([v, l]) => `<option value="${v}"${v === turnSec() ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`
      : G
        ? `<p class="tmset">Время на ход: ${(TURN_OPTS.find(o => o[0] === turnSec()) || [0, turnSec() + ' сек'])[1]} (меняет хозяин комнаты)</p>`
        : '';
  const battles =
    G && G.solo
      ? `<label class="ck"><input type="checkbox" ${skipBotBattles() ? '' : 'checked'} onchange="try{localStorage.setItem('ring_skipbb',this.checked?'0':'1')}catch(e){};render()">Показывать бои между ботами</label>`
      : '<p class="l2n">Бои между ботами — только в игре с ботами.</p>';
  const tuton = lsGet('ring_tuton') === '1';
  const hints =
    `<label class="ck"><input type="checkbox" ${tuton ? 'checked' : ''} onchange="try{localStorage.setItem('ring_tuton',this.checked?'1':'0');localStorage.removeItem('ring_tut')}catch(e){};if(this.checked){psTab=null;window._tut=true;renderHud();renderTut()}">Обучение для новичков (подсказки в начале игры)</label><br>` +
    `<label class="ck"><input type="checkbox" ${trackTipsOn() ? 'checked' : ''} onchange="setTrackTips(this.checked)">Подсказки к трекам при наведении</label>`;
  return (
    `<div class="gset"><h4>Регулировка времени хода</h4>${time}<h4>Показывать бои между ботами</h4>${battles}<h4>Подсказки</h4>${hints}` +
    `<p>${btn('← Назад', "psTab='set';renderHud()")}</p></div>`
  );
}
