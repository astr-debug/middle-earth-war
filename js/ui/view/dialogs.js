// Вопросы, подсказки, итоги боя и партии, увеличение карт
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
function uiUseRing() {
  const r = runUiCommand('useRing', []);
  if (r) msg = r;
  render();
}
function uiSupOffer(yes) {
  runUiCommand('supOfferAnswer', [yes]);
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
    fn: () => uiSupOffer(true),
    no: () => uiSupOffer(false),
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
    if (document.body.classList.contains('lowfx') || document.body.classList.contains('fastfx')) {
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
   ${card(2, 'Раунд из 3 фаз', '<b>Замыслы</b> — тайно ставите приказы на свои земли; первый на треке Палантира ставит последним и видит чужие приказы. <b>Приказы</b> — выполняете атаки. <b>Владычество</b> — получаете монеты, нанимаете и строите.')}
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
  } ${G.winBy === 'rounds' ? `побеждает по итогам ${G.round} раундов` : 'захватывает Средиземье'}</div><div class="ob">${btn('Посмотреть карту', "window._overSeen=G.round+'-'+G.winner;render()")}${btn('Новая игра', "uiAsk('Начать новую игру?',resetGame)", false, 'main')}</div></div>`;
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
  // окно итога боя убрано по просьбе владельца: всё видно в окне боя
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
