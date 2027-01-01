// Окно боя
function battleTab() {
  const b = G.battle;
  return (
    `<div class="ti"><b>Бой за «${esc(D.names[b.to])}»</b><br>${crest(b.att)}${esc(P(b.att).f)} против ${crest(b.def)}${esc(P(b.def).f)}</div>` +
    btn('Открыть окно боя', 'battleMin=false;render()', false, 'main')
  );
}
// Бой двух ботов, когда игрок выключил «Показывать бои между ботами»: окно боя не нужно
function hiddenBotFight() {
  const b = G && G.battle;
  return !!b && isBot(b.att) && isBot(b.def) && skipBotBattles();
}
function renderBattle() {
  const bEl = document.getElementById('battle');
  if (!bEl) return;
  {
    const z = document.getElementById('czoom');
    if (z && z.className === 'on') z.className = '';
  }
  if (!G || !G.battle || G.phase !== 'attack' || (G.gate && !NET.on) || mapPick() || hiddenBotFight()) {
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
// Окно боя: по одной функции на стадию боя (b — бой, me — кто смотрит, head — шапка, ro — только просмотр)
function battleSupOfferHtml(b, me, head, ro) {
  const o = b.supOffer;
  return (
    head +
    `<p>${esc(P(o.from).f)} (бот) предлагает вам поддержку из «${esc(D.names[o.t])}».</p><div class="ob">` +
    btn('Принять', 'uiSupOffer(true)', false, 'main') +
    btn('Отказаться', 'uiSupOffer(false)') +
    `</div>`
  );
}
function battleSupportHtml(b, me, head, ro) {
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
function battleCardPickHtml(b, me, head, ro) {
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
function battleChoiceHtml(b, me, head, ro) {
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
      a.opts.map((o, i) => btn(`${UNIT[o[0]].name} → ${UNIT[o[1]].name}`, `answer(${i});render()`)).join('') +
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
  if (['karsh', 'siren', 'gulmatar', 'golf', 'alatar', 'saleme', 'saruman'].includes(a.kind))
    h += unitPickHtml(a.kind);
  if (a.kind === 'coins') h += coinPickHtml(a);
  return h;
}
// Тауриэль: какой из погибших отрядов восстановить
function battleRestoreHtml(b, me, head) {
  return (
    head +
    `<h4>Тауриэль: можно бесплатно восстановить 1 отряд, погибший от мечей противника</h4><div class="ob">` +
    b.ask.opts.map(u => btn(UNIT[u].name, `restoreAnswer('${u}');render()`, false, 'main')).join('') +
    btn('Не восстанавливать', 'restoreAnswer(null);render()') +
    `</div>`
  );
}
function battleKillHtml(b, me, head, ro) {
  return head + `<h4>Выберите ${b.ask.n} своих отряд(а), которые погибнут</h4>` + unitPickHtml('kill');
}
function battleRetreatHtml(b, me, head, ro) {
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
function battlePostHtml(b, me, head, ro) {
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
function battleRevealHtml(b, me, head, ro) {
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
        ? `<div class="ringbtn"><button onclick="uiUseRing()"><img src="ui/t_ring.png" alt="">Использовать Кольцо <small>+1, ${esc(P(rt).f)}</small></button></div>`
        : '') +
      `${r.fx.length ? `<div class="fxl"><b>Сработали свойства:</b>${r.fx.map(x => `<div>✦ ${esc(x)}</div>`).join('')}</div>` : ''}${b.notes.length ? `<p class="bnotes">${b.notes.map(esc).join(' ')}</p>` : ''}
  <div class="ob">${NET.on && me !== b.att ? '<small>Бой завершает атакующий</small>' : G.solo && isBot(b.att) && isBot(b.def) ? btn('Дальше', 'battleResolve();render()', false, 'main') : btn('Завершить бой', 'battleResolve();render()', false, 'main')}</div>`
    );
  return (
    head +
    (canRing
      ? `<div class="ringbtn"><button onclick="uiUseRing()"><img src="ui/t_ring.png" alt="">Использовать Кольцо <small>+1, ${esc(P(rt).f)}</small></button></div>`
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
function battlePanel(ro, noHead) {
  const b = G.battle,
    me = NET.on ? myIndex() : G.cur;
  const head = noHead && !ro ? battleHead() : '';
  if (b.stage === 'support' && b.supOffer) return battleSupOfferHtml(b, me, head, ro);
  if (b.stage === 'support') return battleSupportHtml(b, me, head, ro);
  if (b.stage === 'cardA' || b.stage === 'cardD' || b.stage === 'repick')
    return battleCardPickHtml(b, me, head, ro);
  if (b.stage === 'choice') return battleChoiceHtml(b, me, head, ro);
  if (b.stage === 'kill') return battleKillHtml(b, me, head, ro);
  if (b.stage === 'restore') return battleRestoreHtml(b, me, head);
  if (b.stage === 'retreat') return battleRetreatHtml(b, me, head, ro);
  if (b.stage === 'post') return battlePostHtml(b, me, head, ro);
  return battleRevealHtml(b, me, head, ro);
}
