// Выбор монет и трека, стартовое меню, настройка партии, краткие правила
// ===== монеты (Мухад, Гунбатар, Поландо) — жетонами с пересчётом =====
let CSEL = null;
function coinPickHtml(a) {
  const b = G.battle,
    s = a.side,
    o = OTH(s),
    me = bp(s),
    nm = cname(s),
    have = P(me).coins;
  const key = s + '|' + G.log.length + '|' + b.to;
  if (!CSEL || CSEL.key !== key) CSEL = { key, n: 0 };
  const n = Math.min(CSEL.n, have);
  const what = { Мухад: 'знак меча', Гунбатар: 'знак щита', Поландо: '−1 к силе войск противника' }[nm] || '';
  const r0 = calcCore();
  const old = b.coinsUsed[s];
  b.coinsUsed[s] = n;
  let r1;
  try {
    r1 = calcCore();
  } finally {
    b.coinsUsed[s] = old;
  }
  const chg = (x, y) => (x === y ? `<b>${x}</b>` : `<s>${x}</s> → <b>${y}</b>`);
  const gives = fxOf(nm).coinsGive; // что дают сброшенные монеты (реестр героев)
  const eff =
    gives === 'sw'
      ? `Мечей: ${chg(r0[s].sw, r1[s].sw)}`
      : gives === 'sh'
        ? `Щитов: ${chg(r0[s].sh, r1[s].sh)}`
        : `Сила противника: ${chg(r0[o].total, r1[o].total)}`;
  let h = `<p class="uph">Нажмите на монеты, сколько сбросить (у вас ${have}):</p><div class="cprow">`;
  for (let i = 0; i < have; i++)
    h += `<button class="ctok${i < n ? ' on' : ''}" onclick="CSEL.n=${i + 1 === n ? i : i + 1};render()"><img src="ui/coin.png" alt=""></button>`;
  h += `</div><p class="upr">${eff}</p><div class="ob">${btn(n ? `Сбросить ${n}` : 'Не сбрасывать', `answer(${n});CSEL=null;render()`, false, 'main')}</div>`;
  return h;
}
// ===== выбор трека (Бильбо) — значками =====
function trackPickHtml(pi, fn, down) {
  const T3 = [
    ['arken', 'Аркенстон', 't_ark', G.arken],
    ['palantir', 'Палантир', 't_pal', G.palantir],
    ['ring', 'Кольцо', 't_ring', G.ring]
  ];
  return (
    `<div class="trow">` +
    T3.map(([k, n, ic, list]) => {
      const r = list.filter(i => P(i).alive).indexOf(pi) + 1;
      return `<button class="ttok" onclick="${fn}('${k}');render()"><img src="ui/${ic}.png" alt=""><b>${n}</b><small>${down ? (r >= list.filter(i => P(i).alive).length ? 'уже последние' : 'сейчас ' + r + '-е место → ' + (r + 1) + '-е') : r === 1 ? 'вы уже первые' : 'сейчас ' + r + '-е место → 1-е'}</small></button>`;
    }).join('') +
    `</div>`
  );
}
const FABC = () => Object.keys(FACTIONS).sort((a, b) => a.localeCompare(b, 'ru')); // фракции по алфавиту для списков
let MENU = null; // открытое окно стартового меню
// page — открыть книгу на этой странице (номер страницы книги)
function openBook(page) {
  let o = document.getElementById('bookov');
  if (!o) {
    o = document.createElement('div');
    o.id = 'bookov';
    o.innerHTML = '<iframe src="rules/index.html" title="Книга правил"></iframe>';
    document.body.appendChild(o);
  }
  if (page) o.querySelector('iframe').src = 'rules/index.html#p' + page;
  o.style.display = 'block';
}
function closeBook() {
  const o = document.getElementById('bookov');
  if (o) o.style.display = 'none';
}
function menuShow(on, noBar) {
  const el = document.getElementById('menu');
  if (!el) return;
  document.body.classList.toggle('menuon', !!on);
  if (!on) {
    el.style.display = 'none';
    document.body.classList.remove('menuclosed');
    return;
  }
  el.style.display = '';
  const closed = !noBar && !MENU;
  document.body.classList.toggle('menuclosed', closed);
  el.classList.toggle('win', !closed);
  const B = [
    ['battle', 'Сражение'],
    ['rules', 'Правила'],
    ['opts', 'Настройки']
  ];
  el.innerHTML =
    `<div class="mlogo"><div class="t">Битва за Средиземье</div><div class="r"><img src="ui/t_ring.png" alt=""><span>настольная стратегия</span><img src="ui/t_ring.png" alt=""></div></div>` +
    (noBar
      ? ''
      : `<div class="mbar"><div class="mbin">${B.map(([k, n], i) => `<button class="${i === 0 ? 'main ' : ''}${menuTop() === k ? 'mon' : ''}" onclick="${k === 'rules' ? 'openBook()' : `MENU=menuTop()==='${k}'?null:'${k}';render()`}">${n}</button>`).join('')}</div></div>`);
}
// Режимы «Сражения»: [ключ окна, название, пояснение]
const BATTLE_MODES = [
  [
    'solo',
    '⚔ Одиночная игра',
    'Вы против ботов: от 2 до 6 игроков. Можно и просто смотреть, как играют боты.'
  ],
  ['net', '🌐 Сеть', 'Каждый со своего устройства: создайте комнату и отправьте друзьям ссылку.'],
  ['hot', '👥 Игра на одном устройстве', 'Игроки по очереди ходят на одном компьютере или телефоне.'],
  ['tut', '📖 Обучение', 'Учебная партия с ботом: по ходу игры всплывают подсказки из книги правил.'],
  ['test', '🛠 Тест', 'Для создателя игры: в сражении от 2 до 17 фракций. Нужен пароль.']
];
// Какая кнопка верхнего меню подсвечена: все режимы сражения — под «Сражением»
function menuTop() {
  return MENU && BATTLE_MODES.some(m => m[0] === MENU) ? 'battle' : MENU;
}
function battleModesHtml() {
  return (
    `<h3>Сражение</h3><div class="bmodes">` +
    BATTLE_MODES.map(
      ([k, n, d]) =>
        `<button class="bmode" onclick="menuMode('${k}')"><b>${n}</b><small>${d}</small></button>`
    ).join('') +
    `</div>`
  );
}
function menuMode(k) {
  if (k === 'solo' || k === 'test') bsUse(k);
  MENU = k;
  render();
}
const BACK_TO_MODES = `<button class="mback" onclick="MENU='battle';render()">← Все режимы</button>`;
// Тест — только для создателя игры: пароль проверяется по отпечатку (сам пароль в коде не хранится)
const TEST_PW_HASH = 'a660d3db1571165079669d215a7864ba0c4980def2bbfaa3ec3f4bad5e63887a';
function testUnlocked() {
  return lsGet('ring_test') === TEST_PW_HASH;
}
async function testLogin() {
  const v = ((document.getElementById('tpw') || {}).value || '').trim();
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v));
  const hex = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  if (hex !== TEST_PW_HASH) {
    msg = 'Неверный пароль';
    return renderAlert();
  }
  try {
    localStorage.setItem('ring_test', hex);
  } catch (e) {}
  render();
}
function testHtml() {
  if (!testUnlocked())
    return `<h3>Тест</h3><p>Режим для создателя игры: в сражении могут участвовать от 2 до 17 фракций.</p><p><input id="tpw" type="password" placeholder="Пароль" onkeydown="if(event.key==='Enter')testLogin()"> <button class="main" onclick="testLogin()">Войти</button></p>`;
  return botSetupHtml();
}
function renderSetup() {
  lanScan();
  if (!LAN.iv)
    LAN.iv = setInterval(() => {
      if (!NET.on && !G) lanScan();
    }, 10000);
  menuShow(true);
  if (!MENU) {
    panel.innerHTML = '';
    return;
  }
  const saved = lsGet('ring_room'),
    X = `<button class="mx" onclick="MENU=null;render()" title="Закрыть">✕</button>`;
  const tuton = (() => {
    try {
      return localStorage.getItem('ring_tuton') === '1';
    } catch (e) {
      return false;
    }
  })();
  let h = '';
  if (MENU === 'net')
    h = `<h3>Сеть</h3><p>Каждый играет со своего телефона или компьютера. Создайте комнату — игроки в той же сети Wi‑Fi увидят её в списке сами, остальным отправьте ссылку или код. Игру ведёт сервер, поэтому никто не может подкрутить партию.</p>
  <button class="main" onclick="hostRoom()">Создать комнату</button>${lanRoomsHtml()}
  ${saved ? `<button onclick="joinRoom('${saved}')">Вернуться в комнату ${saved}</button>` : ''}
  <p><input id="jc" placeholder="Код комнаты" style="width:120px;text-transform:uppercase"> <button onclick="const v=document.getElementById('jc').value.trim().toUpperCase();if(v)joinRoom(v)">Войти по коду</button></p>`;
  else if (MENU === 'battle') h = battleModesHtml();
  else if (MENU === 'test') h = testHtml();
  else if (MENU === 'solo') h = botSetupHtml();
  else if (MENU === 'hot')
    h =
      `<h3>Игра на одном устройстве</h3><p>Выберите от 2 до ${Math.min(MAX_PLAYERS, Object.keys(FACTIONS).length)} фракций и передавайте устройство друг другу.</p><div class="fs">` +
      FABC()
        .filter(f => !MSEL.off.has(homeT(f)))
        .map(
          f =>
            `<label class="ck"><input type="checkbox" value="${esc(f)}">${crest(f)}${esc(f)} <small>— ${esc(FACTIONS[f].home)}</small></label>`
        )
        .join('') +
      `</div><p>🎲 Случайные фракции: <select id="hrn">${[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]
        .filter(n => n <= Math.min(MAX_PLAYERS, Object.keys(FACTIONS).length))
        .map(n => `<option>${n}</option>`)
        .join(
          ''
        )}</select> игроков <button onclick="hotRandom()">Выбрать случайно</button></p>${mapRowHtml('hot')}${roundWinRowHtml('hot')}<button class="main" onclick="startFromSetup()">Начать</button><div class="sep"></div><p style="text-align:center"><button onclick="loadFile()">Загрузить партию из файла</button></p>`;
  else if (MENU === 'tut')
    h = `<h3>Обучение</h3><p>Учебная партия: вы играете за Гондор против лёгкого бота — Мордора, на небольшой карте «Классика». По ходу игры, когда что-то случается впервые (приказы, поход, бой, владычество, событие), всплывает подсказка из книги правил — с кнопкой, которая открывает нужную страницу книги.</p><p><button class="main" onclick="startTutor()">Начать обучение</button></p><p><button onclick="openBook()">Открыть книгу правил</button></p>`;
  else if (MENU === 'rules') h = `<h3>Правила</h3><div style="text-align:left">${RULES}</div>`;
  else if (MENU === 'opts')
    h = `<h3>Настройки</h3><p><label class="ck"><input type="checkbox" ${document.body.classList.contains('lowfx') ? 'checked' : ''} onchange="lowFx(this.checked)">Без эффектов (туман, искры, анимации) — для слабых устройств</label></p><p><label class="ck"><input type="checkbox" ${tuton ? 'checked' : ''} onchange="try{localStorage.setItem('ring_tuton',this.checked?'1':'0');localStorage.removeItem('ring_tut')}catch(e){}">Подсказки для новичков в начале партии</label></p><p><label class="ck"><input type="checkbox" ${skipBotBattles() ? '' : 'checked'} onchange="try{localStorage.setItem('ring_skipbb',this.checked?'0':'1')}catch(e){}">Показывать бои между ботами</label></p>`;
  const back = BATTLE_MODES.some(m => m[0] === MENU) ? BACK_TO_MODES : '';
  panel.innerHTML = X + back + h;
}
function renderLobby() {
  const L = NET.lobby || { players: [] };
  const mine = L.players.find(p => p.tok === NET.tok);
  const j = (() => {
    try {
      return JSON.parse(lsGet('ring_join') || '{}');
    } catch (e) {
      return {};
    }
  })();
  const taken = new Set(L.players.filter(p => p.tok !== NET.tok).map(p => p.f));
  panel.innerHTML = `<h3>Комната ${NET.room}</h3><div class="net">${esc(NET.status)}</div>
  <p>Ссылка для друзей:</p><input id="lnk" readonly value="${roomLink()}" style="width:100%;box-sizing:border-box;font-size:13px" onclick="this.select()"><button onclick="navigator.clipboard&&navigator.clipboard.writeText('${roomLink()}');this.textContent='Скопировано'">Копировать ссылку</button>
  <h4>Игроки (${L.players.length}/${Math.min(MAX_PLAYERS, Object.keys(FACTIONS).length)})</h4>${L.players.map((p, i) => `<div class="pr">${crest(p.f)}<b>${esc(fName(p.f))}</b><span>${esc(p.name)}</span><span>${p.tok === NET.tok ? 'вы' : p.bot ? (NET.host ? `<button onclick="lobbyDelBot(${i})">убрать</button>` : 'бот') : ''}</span><span>${NET.host ? `<select onchange="lobbyTeam(${i},+this.value)">${[0, 1, 2, 3, 4, 5, 6].map(t => `<option value="${t}"${(p.t || 0) === t ? ' selected' : ''}>${t ? 'Команда ' + t : 'Без команды'}</option>`).join('')}</select>` : p.t ? 'Команда ' + p.t : ''}</span></div>`).join('') || '<p>Пока никого.</p>'}${NET.host && L.players.length > 2 ? '<p><small>Союзы: игроки одной команды видят золото и приказы друг друга до вскрытия и не могут поддерживать чужие команды.</small></p>' : ''}
  <h4>${mine ? 'Изменить' : 'Выбрать'} фракцию</h4><p><input id="nm" placeholder="Ваше имя" value="${esc(mine ? mine.name : j.name || '')}"></p>
  ${NET.host ? mapRowHtml('net') : L.off && L.off.length ? `<p>Карта партии: <b>${N - L.off.length} из ${N}</b> территорий (выбирает создатель комнаты)</p>` : ''}
  ${roundWinRowHtml('net', L)}
  <select id="fsel"><option value="?" ${mine && mine.f === '?' ? 'selected' : ''}>🎲 Случайная фракция</option>${FABC()
    .filter(f => !taken.has(f) && !(NET.host ? MSEL.off.has(homeT(f)) : (L.off || []).includes(homeT(f))))
    .map(f => `<option ${mine && mine.f === f ? 'selected' : ''}>${esc(f)}</option>`)
    .join('')}</select>
  <button onclick="lobbyJoin()">${mine ? 'Сохранить' : 'Присоединиться'}</button>
  ${
    NET.host && L.players.length < Math.min(MAX_PLAYERS, Object.keys(FACTIONS).length)
      ? `<h4>Добавить бота</h4><p><select id="bfs"><option value="?">🎲 Случайная</option>${FABC()
          .filter(f => !L.players.some(p => p.f === f) && !MSEL.off.has(homeT(f)))
          .map(f => `<option>${esc(f)}</option>`)
          .join(
            ''
          )}</select> <select id="blv"><option value="easy">Лёгкий</option><option value="normal" selected>Нормальный</option><option value="hard">Сложный</option></select> <button onclick="lobbyAddBot()">Добавить</button></p>`
      : ''
  }
  ${NET.host ? `<p><button class="main" onclick="hostStart()" ${L.players.length < 2 ? 'disabled' : ''}>Начать игру</button></p><p><small>Вы создали комнату: вы выбираете карту и ботов и начинаете игру. Игру ведёт сервер — если вы закроете страницу, игра не прервётся.</small></p>` : '<p>Ждём, пока создатель комнаты начнёт игру.</p>'}
  <p><button onclick="openBook()">Книга правил</button> <button onclick="leaveOnline()">Выйти из комнаты</button></p>`;
}
// Лобби меняет только сервер: здесь мы лишь отправляем просьбу
function lobbyAddBot() {
  if (!NET.host) return;
  const f = (document.getElementById('bfs') || {}).value,
    lv = (document.getElementById('blv') || {}).value || 'normal';
  if (!f) return;
  const r = lobbyOp('addBot', { f, lv });
  if (r) msg = r;
}
function lobbyDelBot(i) {
  if (NET.host) lobbyOp('delBot', { i });
}
function lobbyTeam(i, t) {
  if (NET.host) lobbyOp('team', { i, team: t });
}
function lobbyJoin() {
  const name = (document.getElementById('nm').value || 'Игрок').slice(0, 20),
    f = document.getElementById('fsel').value;
  if (!f) return;
  const r = guestJoin(name, f);
  if (r) alert(r);
}
function hotRandom() {
  const n = +(document.getElementById('hrn') || {}).value || 2;
  const box = [...panel.querySelectorAll('.fs input')];
  box.forEach(i => (i.checked = false));
  box
    .sort(() => Math.random() - 0.5)
    .slice(0, n)
    .forEach(i => (i.checked = true));
}
function startFromSetup() {
  const f = [...panel.querySelectorAll('.fs input:checked')].map(i => i.value);
  if (f.length < 2 || f.length > Math.min(MAX_PLAYERS, Object.keys(FACTIONS).length)) {
    alert('Нужно от 2 до ' + Math.min(MAX_PLAYERS, Object.keys(FACTIONS).length) + ' фракций');
    return;
  }
  focus = null;
  newGame(f, mselOffFor(f));
  setRoundWin(roundWinLocal());
  render();
}
// Настройки игры с ботами (хранятся в браузере).
// watch=true — человек только смотрит: его место тоже занимает бот (уровень me.lv).
// Настройки игры с ботами: BS — текущие (одиночная игра или тест), у каждого режима свои
function bsLoad(key) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    if (v && v.me && v.bots) {
      v.me.f = fixF(v.me.f);
      v.bots.forEach(b => (b.f = fixF(b.f)));
      return v;
    }
  } catch (e) {}
  return { me: { f: 'Гондор', t: 0 }, bots: [{ lv: 'normal', f: 'Мордор', t: 0 }] };
}
const BS_ALL = { solo: bsLoad('ring_bs'), test: bsLoad('ring_bs_test') };
let BSMODE = 'solo',
  BS = BS_ALL.solo;
function bsUse(mode) {
  BSMODE = mode;
  BS = BS_ALL[mode];
}
function bsSave() {
  try {
    localStorage.setItem(BSMODE === 'test' ? 'ring_bs_test' : 'ring_bs', JSON.stringify(BS));
  } catch (e) {}
}
// Сколько всего игроков в игре с ботами: в одиночной — до 6, в тесте Коли — все 17 фракций
function botMax() {
  return BSMODE === 'test' ? Object.keys(FACTIONS).length : MAX_PLAYERS;
}
const BOT_LEVEL_OPTS = [
  ['easy', 'Лёгкий бот'],
  ['normal', 'Нормальный бот'],
  ['hard', 'Сложный бот']
];
const TEAM_OPTS = [[0, 'Нет'], ...[1, 2, 3, 4, 5, 6].map(t => [t, 'Команда ' + t])];
// Выпадающий список: val — выбранное значение, opts — [[значение, подпись]], js — код при смене
function selHtml(val, opts, js) {
  const o = opts
    .map(
      ([v, l]) =>
        `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(l)}</option>`
    )
    .join('');
  return `<select onchange="${js}">${o}</select>`;
}
// Сколько ботов можно добавить в список (без строки «Вы»)
function botSlots() {
  return botMax() - 1;
}
function botSetupHtml() {
  if (BS.bots.length > botSlots()) BS.bots = BS.bots.slice(0, botSlots());
  const FL = FABC(),
    watch = !!BS.watch;
  const used = [BS.me.f, ...BS.bots.map(b => b.f)];
  // фракции, доступные для строки: своя + не занятые другими и не выключенные на карте
  const factionOpts = own =>
    FL.filter(f => f === own || (!used.includes(f) && !MSEL.off.has(homeT(f)))).map(f => [f, f]);
  const total = BS.bots.length + (watch ? 1 : 0);
  const maxBots = Math.min(botSlots(), FL.length - 1);
  let h = `<h3>${BSMODE === 'test' ? 'Тест: от 2 до ' + botMax() + ' фракций' : 'Одиночная игра'}</h3>
  <p>${watch ? `Играют только боты (от 2 до ${botMax()}), а вы смотрите. Пауза — в настройках.` : `Вы против компьютера: от 1 до ${botSlots()} ботов.`} Можно собрать команды: союзники не нападают друг на друга, а побеждают вместе, когда противников не останется. Боты учатся на ваших партиях в этом браузере.</p>
  <p><label class="ck"><input type="checkbox" ${watch ? 'checked' : ''} onchange="BS.watch=this.checked;bsSave();renderSetup()">Я только смотрю — вместо меня тоже играет бот</label></p>
  <p class="bcount">Сколько ботов: ${selHtml(
    BS.bots.length,
    [...Array(maxBots).keys()].map(i => [i + 1, String(i + 1)]),
    'setBotCount(+this.value)'
  )}</p>
  <table class="bst" style="width:100%;border-collapse:collapse"><tr><th>Игрок</th><th>Фракция</th><th>Команда</th><th></th></tr>`;
  // первая строка: вы или бот вместо вас
  const meWho = watch
    ? selHtml(BS.me.lv || 'normal', BOT_LEVEL_OPTS, 'BS.me.lv=this.value;bsSave()')
    : '<b>Вы</b>';
  const meF = selHtml(
    BS.me.f,
    [['?', watch ? 'Случайная' : '🎲 Случайная'], ...factionOpts(BS.me.f)],
    'BS.me.f=this.value;bsSave();renderSetup()'
  );
  h += `<tr><td>${meWho}</td><td>${meF}</td><td>${selHtml(BS.me.t, TEAM_OPTS, 'BS.me.t=+this.value;bsSave()')}</td><td></td></tr>`;
  BS.bots.forEach((b, i) => {
    const del =
      BS.bots.length > 1
        ? `<button onclick="BS.bots.splice(${i},1);bsSave();renderSetup()" title="Убрать бота">✕</button>`
        : '';
    h +=
      `<tr><td>${selHtml(b.lv, BOT_LEVEL_OPTS, `BS.bots[${i}].lv=this.value;bsSave()`)}</td>` +
      `<td>${selHtml(b.f, [['?', 'Случайная'], ...factionOpts(b.f)], `BS.bots[${i}].f=this.value;bsSave();renderSetup()`)}</td>` +
      `<td>${selHtml(b.t, TEAM_OPTS, `BS.bots[${i}].t=+this.value;bsSave()`)}</td><td>${del}</td></tr>`;
  });
  const count = watch
    ? `Всего игроков: ${total} из ${botMax()}`
    : `Всего игроков: ${BS.bots.length + 1} из ${botMax()}`;
  const showBattles = `<p><label class="ck"><input type="checkbox" ${skipBotBattles() ? '' : 'checked'} onchange="try{localStorage.setItem('ring_skipbb',this.checked?'0':'1')}catch(e){}">Показывать бои между ботами (кто какую карту сыграл, итог) — дальше по кнопке</label></p>`;
  h += `</table><p><small>${count}</small></p>${mapRowHtml('bots')}${roundWinRowHtml('bots')}${showBattles}`;
  h += `<button class="main" onclick="startBot()">${watch ? 'Смотреть игру ботов' : 'Играть с ботами'}</button>`;
  return h;
}
// Число ботов выбирается цифрой: новые — нормальные, со случайной фракцией, без команды
function setBotCount(n) {
  n = Math.max(1, Math.min(botSlots(), n | 0));
  while (BS.bots.length < n) BS.bots.push({ lv: 'normal', f: '?', t: 0 });
  BS.bots.length = n;
  bsSave();
  renderSetup();
}
// Раздаёт фракции (случайные — из свободных) и запускает игру с ботами
function startBot() {
  const FL = Object.keys(FACTIONS),
    fs = [BS.me.f],
    taken = new Set(fs.filter(f => f !== '?'));
  for (const b of BS.bots) {
    if (b.f === '?') continue;
    if (taken.has(b.f)) {
      alert('Фракция «' + b.f + '» выбрана дважды. У каждого игрока должна быть своя.');
      return;
    }
    taken.add(b.f);
  }
  const free = FL.filter(f => !taken.has(f) && (MSEL.auto != null || !MSEL.off.has(homeT(f)))).sort(
    () => Math.random() - 0.5
  );
  if (fs[0] === '?') fs[0] = free.shift();
  for (const b of BS.bots) fs.push(b.f === '?' ? free.shift() : b.f);
  const teams = [BS.me.t, ...BS.bots.map(b => b.t)];
  if (teams[0] && teams.every(t => t === teams[0])) {
    alert(
      'Все игроки в одной команде — не с кем воевать. Поставьте хотя бы одного бота в другую команду или «Нет».'
    );
    return;
  }
  focus = null;
  newGame(fs, mselOffFor(fs));
  setRoundWin(roundWinLocal());
  const bots = {};
  if (BS.watch) bots[0] = BS.me.lv || 'normal';
  BS.bots.forEach((b, i) => (bots[i + 1] = b.lv));
  botSetup(bots, BS.watch ? null : 0, teams.some(t => t) ? teams : null, !!BS.watch);
  render();
}
// Победа по раундам: выключатель перед игрой. В сетевой игре — у создателя комнаты (хранит сервер),
// в игре на одном устройстве и с ботами — в браузере
const ROUND_WIN_HINT = `После ${ROUND_WIN_AT} раундов побеждает тот, у кого больше территорий; при равенстве — больше войск, затем больше денег. Если всё поровну, игра идёт дальше до перевеса.`;
function roundWinLocal() {
  return lsGet('ring_rw') === '1';
}
function roundWinRowHtml(ctx, L) {
  if (ctx === 'net' && !NET.host)
    return L && L.roundWin
      ? `<p>⏳ <b>Победа по раундам</b> включена. <small>${ROUND_WIN_HINT}</small></p>`
      : '';
  const on = ctx === 'net' ? !!(L && L.roundWin) : roundWinLocal();
  const js =
    ctx === 'net'
      ? "msg=lobbyOp('rules',{roundWin:this.checked})||'';"
      : "try{localStorage.setItem('ring_rw',this.checked?'1':'0')}catch(e){}";
  return `<p><label class="ck"><input type="checkbox" ${on ? 'checked' : ''} onchange="${js}">⏳ Победа по раундам (${ROUND_WIN_AT})</label><br><small>${ROUND_WIN_HINT}</small></p>`;
}
function resetGame() {
  psTab = null;
  document.body.classList.remove('fastfx'); // быстрый просмотр наблюдателя закончился
  askQ = null;
  try {
    renderHud();
  } catch (e) {}
  ['gover', 'bres', 'battle', 'pickm'].forEach(id => {
    const e = document.getElementById(id);
    if (e) e.style.display = 'none';
  });
  document.body.classList.remove('govr');
  window._overSeen = null;
  L2Z = null;
  if (NET.on) {
    leaveOnline();
    return;
  }
  G = null;
  try {
    localStorage.removeItem(LS);
  } catch (e) {}
  focus = null;
  render();
}
const RULES = `<ol class="rules">
<li><b>Цель.</b> Уничтожить всех противников. Число раундов не ограничено.</li>
<li><b>Старт.</b> У каждой фракции одна родовая земля, на ней 1 пехота, и 3 монеты.</li>
<li><b>Раунд.</b> Замыслы (тайные приказы) → Палантир → Приказы (атаки) → Владычество (доход, найм, стройка) → Событие. Ходят в порядке трека Аркенстона, каждый выполняет все свои атаки.</li>
<li><b>Событие.</b> В конце раунда открывается одна карта событий: игрок с указанного места поднимается на одно место выше. Треки идут по кругу: Палантир → Аркенстон → Кольцо, а карта для трека выпадает случайно. Карты, которые называют место, которого нет в партии, не выпадают.</li>
<li><b>Доход.</b> +1 за рудник, +1 за замок (крепость золота не даёт). Первый раунд начинается сразу с фазы замыслов, без покупок: доход и найм появятся только в конце первого раунда.</li>
<li><b>Войска.</b> Пехота 1 (лимит 10), кавалерия 2 (7), стражи 3 (1), осадное орудие 4 против замка или крепости, иначе 0 (3). Не больше 3 отрядов на территории.</li>
<li><b>Указы.</b> Во владычество каждый делает до 3 действий (первый на треке Аркенстона — до 4): найм, улучшение, стройка, роспуск отряда и снос своей постройки (бесплатно, но тоже тратят указ).</li>
<li><b>Найм и улучшение</b> — только в замке, крепости или где есть казарма: пехота 1, осадное 1, пехота → кавалерия 1, кавалерия → стражи 1.</li>
<li><b>Постройки.</b> Рудник 1, казарма 1 — не там, где замок или крепость. Крепость 3, одна на фракцию, не на замке. Замок: +3 к обороне, заменяет рудник и казарму. Крепость: +3 к обороне, заменяет рудник и казарму, но золота не даёт.</li>
<li><b>Ход.</b> Войска идут в соседнюю территорию. Отряды, которые уже ходили, могут пойти снова, если на их территории стоит ваш ещё не выполненный приказ атаки. Приказ закреплён за территорией, а не за войсками.</li>
<li><b>Приказы.</b> 7 штук, каждый один раз: атака +1, 0, 0; защита +2, +1; поддержка +1, 0. Ставятся на свои территории.</li>
<li><b>Палантир.</b> Первый на треке ставит приказы последним: сначала видит все приказы противников. Его свойства карт действуют первыми, а при противоречии отменяют свойство соперника.</li>
<li><b>Бой.</b> Сила = войска + приказ + замок/крепость (+3, у обороны) + поддержка + герой. Мечи и щиты силу не добавляют. Проигравший теряет столько отрядов, сколько у победителя мечей минус щиты проигравшего, и сам выбирает, какие. Выжившие защитники отступают туда, куда выберет их хозяин: в соседнюю свою или свободную территорию; если некуда — погибают. Атакующие при поражении возвращаются назад. Осадные орудия не отступают — при поражении они уничтожаются. Свойства героев игра применяет сама.</li>
<li><b>Пустая территория.</b> Территория без войск и построек ничья. Если на вашей территории только рудник или казарма, при нападении всё равно идёт бой: войск у обороны нет, но считаются карта героя, приказ защиты и поддержка. Если нападающий побеждает, постройки уничтожаются. Крепость без войск защищается силой 3. Родовая земля без войск остаётся вашей и защищается силой 1. Территория с замком без ваших войск не может быть вашей, кроме родовой земли.</li><li><b>Тайное.</b> Монеты, рука и сброс каждого игрока видны только ему.</li>
<li><b>Поддержка.</b> Каждая соседняя с боем территория с приказом поддержки и войсками может поддержать атакующего, защитника или никого — решает её хозяин, даже если сам не участвует в бою. Сила поддержки — сила её войск плюс бонус приказа. После боя использованные приказы поддержки снимаются.</li>
<li><b>Карты героев.</b> Сначала атакующий, потом защитник втайну выбирают по одной карте с руки. Сыгранная карта уходит в сброс; когда рука пустеет, в руку возвращаются все карты из сброса, кроме последней сыгранной — она остаётся в сбросе. Карты на руке показаны по убыванию силы.</li>
<li><b>Кольцо.</b> При равенстве сил побеждает тот, кто выше на треке Кольца. Первый на треке может добавить +1 только в одном бою за фазу приказов.</li>
<li><b>Контроль.</b> Ушли все войска — территория ничья, если на ней нет ваших построек. Родовая земля всегда остаётся за своей фракцией: даже пустую её можно взять только боем, а если захватчик уйдёт из неё, она вернётся владельцу.</li></ol>`;
