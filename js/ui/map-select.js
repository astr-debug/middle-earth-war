// Выбор территорий партии перед игрой
// ===== карта партии: выбор территорий перед игрой =====
const MSEL = {
  on: false,
  ctx: null,
  chosen: [],
  steps: 3,
  // auto > 0: карта «вокруг фракций» строится, когда фракции станут известны (подходит для случайных)
  auto: (() => {
    try {
      return +localStorage.getItem('ring_mapauto') || 0;
    } catch (e) {
      return 0;
    }
  })(),
  off: new Set(
    (() => {
      try {
        return JSON.parse(localStorage.getItem('ring_mapsel') || '[]');
      } catch (e) {
        return [];
      }
    })()
  )
};
function mselSave() {
  try {
    localStorage.setItem('ring_mapsel', JSON.stringify([...MSEL.off]));
    localStorage.setItem('ring_mapauto', String(MSEL.auto || 0));
  } catch (e) {}
}
// Выключенные территории для новой партии с фракциями fs (уже без «случайных»)
function mselOffFor(fs) {
  return MSEL.auto ? mapAroundHomes(fs, MSEL.auto) : [...MSEL.off];
}
function mapRowHtml(ctx) {
  if (MSEL.auto)
    return `<div class="mkrow"><div class="mkmini"></div><span>Карта партии: <b>вокруг фракций</b> · ${MSEL.auto} ${stepsWord(MSEL.auto)} от столиц (определится, когда станут известны фракции)</span><button class="main" onclick="mselOpen('${ctx}')">Изменить</button></div>`;
  const n = MSEL.off.size;
  return `<div class="mkrow"><div class="mkmini"></div><span>Карта партии: <b>${n ? `${N - n} из ${N}` : 'вся карта'}</b>${n ? ' территорий' : ` · ${N} территорий`}</span><button class="main" onclick="mselOpen('${ctx}')">${n ? 'Изменить' : 'Выбрать территории'}</button></div>`;
}
function mselChosenNow(ctx) {
  if (ctx === 'bots') return [BS.me.f, ...BS.bots.map(b => b.f)].filter(f => f && f !== '?');
  if (ctx === 'hot') return [...panel.querySelectorAll('.fs input:checked')].map(i => i.value);
  if (ctx === 'net') return ((NET.lobby && NET.lobby.players) || []).map(p => p.f);
  return [];
}
function stepsWord(n) {
  return n === 1 ? 'шаг' : n < 5 ? 'шага' : 'шагов';
}
// «Вокруг фракций, когда они станут известны»: территории выбираются при старте партии
function mselAuto() {
  MSEL.auto = MSEL.steps;
  MSEL.off.clear();
  mselDone(true);
}
function mselOpen(ctx) {
  MSEL.ctx = ctx;
  MSEL.chosen = mselChosenNow(ctx);
  MSEL.prev = new Set(MSEL.off);
  MSEL.prevAuto = MSEL.auto;
  for (const f of MSEL.chosen) MSEL.off.delete(homeT(f));
  MSEL.on = true;
  render();
  setTimeout(() => {
    try {
      focusSet(() => true);
    } catch (e) {}
  }, 30);
}
function mselState() {
  const homes = MSEL.chosen.map(f => [f, homeT(f)]);
  const lock = new Set(homes.map(h => h[1]));
  // связность: все выбранные столицы должны быть соединены включёнными землями
  let cut = [];
  if (homes.length > 1) {
    const seen = new Set([homes[0][1]]),
      q = [homes[0][1]];
    while (q.length) {
      const t = q.pop();
      for (const n of ADJ0[t])
        if (!MSEL.off.has(n) && !seen.has(n)) {
          seen.add(n);
          q.push(n);
        }
    }
    cut = homes.filter(h => !seen.has(h[1])).map(h => h[0]);
  }
  return { homes, lock, cut };
}
function mselToggle(t) {
  MSEL.auto = 0; // выбрали земли вручную — карта больше не «вокруг фракций»
  const S = mselState();
  if (S.lock.has(t)) {
    msg = `«${D.names[t]}» — столица выбранной фракции, её нельзя выключить.`;
    renderAlert();
    return;
  }
  if (MSEL.off.has(t)) MSEL.off.delete(t);
  else MSEL.off.add(t);
  render();
}
function mselAll() {
  MSEL.auto = 0;
  MSEL.off.clear();
  render();
}
function mselNone() {
  const S = mselState();
  MSEL.auto = 0;
  MSEL.off = new Set([...Array(N).keys()].filter(t => !S.lock.has(t)));
  render();
}
function mselAround(d) {
  if (d) MSEL.steps = Math.max(1, Math.min(8, MSEL.steps + d));
  const S = mselState();
  if (!S.homes.length) {
    msg = 'Сначала выберите фракции — тогда можно отметить земли вокруг их столиц.';
    renderAlert();
    return;
  }
  const dist = Array(N).fill(99),
    q = [];
  for (const [, h] of S.homes) {
    dist[h] = 0;
    q.push(h);
  }
  for (let i = 0; i < q.length; i++) {
    const t = q[i];
    for (const n of ADJ0[t])
      if (dist[n] > dist[t] + 1) {
        dist[n] = dist[t] + 1;
        q.push(n);
      }
  }
  MSEL.auto = 0;
  MSEL.off = new Set([...Array(N).keys()].filter(t => dist[t] > MSEL.steps));
  render();
}
function mselDone(ok) {
  const S = mselState();
  if (ok && S.cut.length) return;
  if (!ok) {
    MSEL.off = MSEL.prev || MSEL.off;
    MSEL.auto = MSEL.prevAuto || 0;
  } else mselFixFactions();
  MSEL.on = false;
  mselSave();
  if (ok && MSEL.ctx === 'net' && NET.host && NET.lobby) {
    NET.lobby.off = [...MSEL.off];
    NET.lobby.auto = MSEL.auto;
    lobbyOp('off', { off: [...MSEL.off], auto: MSEL.auto });
  }
  render();
}
function renderMsel() {
  let el = document.getElementById('mselp'),
    ban = document.getElementById('mselb');
  if (!MSEL.on || G) {
    if (el) el.style.display = 'none';
    if (ban) ban.style.display = 'none';
    return;
  }
  if (!el) {
    el = document.createElement('div');
    el.id = 'mselp';
    document.body.appendChild(el);
    ban = document.createElement('div');
    ban.id = 'mselb';
    ban.textContent = 'Нажмите на территорию, чтобы включить или выключить её';
    document.body.appendChild(ban);
  }
  el.style.display = '';
  ban.style.display = '';
  const S = mselState(),
    on = N - MSEL.off.size;
  el.innerHTML = `<h3>Карта партии</h3><div class="cnt">${on} из ${N} территорий</div>
   <div>Светлые — участвуют, тёмные — их нет в этой партии: туда нельзя ходить, и они не дают дохода.${S.homes.length ? ' Столицы выбранных фракций выключить нельзя.' : ''}</div>
   <div class="mmodes"><b>Режимы:</b> ${MAP_MODES.map((m, i) => `<button onclick="mselMode(${i})">${esc(m.name)} (${m.t.length})</button>`).join('')}</div>
   <div class="ob"><button onclick="mselAll()">Вся карта</button><button onclick="mselAround(0)">Вокруг фракций</button><button onclick="mselNone()">Очистить</button></div>
   <div>Вокруг фракций: <button onclick="mselAround(-1)">−</button> <b>${MSEL.steps}</b> ${stepsWord(MSEL.steps)} <button onclick="mselAround(1)">+</button></div>
   <div class="ob"><button class="main" onclick="mselAuto()">🎲 Вокруг фракций, когда они выпадут (${MSEL.steps} ${stepsWord(MSEL.steps)})</button></div>
   <div><small>Для случайных фракций: территории выберутся сами при начале партии — всё, что не дальше ${MSEL.steps} ${stepsWord(MSEL.steps)} от их столиц.</small></div>
   ${S.homes.length < 2 ? '<div class="warn">Фракции ещё не выбраны: столицы не защищены. Можно выбрать территории сейчас — фракции с выключенной столицей потом не появятся в списке.</div>' : ''}
   ${S.cut.length ? `<div class="warn">⚠ ${esc(S.cut.join(', '))}: ${S.cut.length > 1 ? 'отрезаны' : 'отрезан'} от остальных — включите земли между ними, иначе ${S.cut.length > 1 ? 'они не смогут' : 'он не сможет'} ни с кем воевать.</div>` : S.homes.length > 1 ? '<div class="ok">✓ Все столицы фракций включены, земли связаны между собой</div>' : ''}
   <div class="ob" style="margin-top:12px"><button class="main" ${S.cut.length ? 'disabled' : ''} onclick="mselDone(true)">Готово</button><button onclick="mselDone(false)">Отмена</button></div>`;
}
