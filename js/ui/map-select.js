// Выбор территорий партии перед игрой
// ===== карта партии: выбор территорий перед игрой =====
const MSEL = {
  on: false,
  ctx: null,
  chosen: [],
  steps: 3,
  // auto — число шагов: карта «вокруг фракций» строится, когда фракции станут известны
  // (подходит для случайных); null — обычный выбор территорий
  auto: (() => {
    try {
      const v = localStorage.getItem('ring_mapauto');
      return v === null || v === '' ? null : +v;
    } catch (e) {
      return null;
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
    localStorage.setItem('ring_mapauto', MSEL.auto == null ? '' : String(MSEL.auto));
  } catch (e) {}
}
// Выключенные территории для новой партии с фракциями fs (уже без «случайных»)
function mselOffFor(fs) {
  return MSEL.auto != null ? mapAroundHomes(fs, MSEL.auto) : [...MSEL.off];
}
function mapRowHtml(ctx) {
  if (MSEL.auto != null)
    return `<div class="mkrow"><div class="mkmini"></div><span>Карта партии: <b>вокруг фракций</b> · ${MSEL.auto} ${stepsWord(MSEL.auto)} от столиц и кратчайшие пути между ними (определится, когда станут известны фракции)</span><button class="main" onclick="mselOpen('${ctx}')">Изменить</button></div>`;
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
  return n === 1 ? 'шаг' : n >= 2 && n < 5 ? 'шага' : 'шагов';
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
  MSEL.auto = null;
  MSEL.around = false; // выбрали земли вручную — карта больше не «вокруг фракций»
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
  MSEL.auto = null;
  MSEL.around = false;
  MSEL.off.clear();
  render();
}
function mselNone() {
  const S = mselState();
  MSEL.auto = null;
  MSEL.around = false;
  MSEL.off = new Set([...Array(N).keys()].filter(t => !S.lock.has(t)));
  render();
}
// − и +: сколько шагов вокруг столиц; если уже выбран один из режимов «вокруг фракций» — сразу пересчитать
function mselSteps(d) {
  MSEL.steps = Math.max(0, Math.min(8, MSEL.steps + d));
  if (MSEL.auto != null) MSEL.auto = MSEL.steps;
  else if (MSEL.around) return mselAround(0);
  render();
}
function mselAround(d) {
  if (d) MSEL.steps = Math.max(0, Math.min(8, MSEL.steps + d));
  const S = mselState();
  if (!S.homes.length) {
    msg = 'Сначала выберите фракции — тогда можно отметить земли вокруг их столиц.';
    renderAlert();
    return;
  }
  // земли вокруг столиц + кратчайшие пути между столицами
  const on = homesArea(
    S.homes.map(h => h[1]),
    MSEL.steps
  );
  MSEL.auto = null;
  MSEL.around = true;
  MSEL.off = new Set([...Array(N).keys()].filter(t => !on.has(t)));
  render();
}
function mselDone(ok) {
  const S = mselState();
  if (ok && S.cut.length) return;
  if (!ok) {
    MSEL.off = MSEL.prev || MSEL.off;
    MSEL.auto = MSEL.prevAuto;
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
   <div class="mhint">Светлые — участвуют, тёмные — нет в партии.${S.homes.length ? ' Столицы выбранных фракций выключить нельзя.' : ''}</div>
   <fieldset class="mfr"><legend>Режим карты</legend><div class="ob">${mapModesOrdered()
     .map(
       ({ m, i }) =>
         `<button class="${MSEL.mode === i && MSEL.auto == null ? 'on' : ''}" onclick="mselMode(${i})">${esc(m.name)} <small>(${m.t.length})</small></button>`
     )
     .join('')}</div></fieldset>
   <fieldset class="mfr"><legend>Вся карта</legend><div class="ob"><button onclick="mselAll()">Открыть всю карту</button><button onclick="mselNone()">Скрыть всю карту</button></div></fieldset>
   <fieldset class="mfr"><legend>Вокруг фракций</legend>
     <div class="ob"><button onclick="mselAround(0)">Вокруг фракций</button><button class="main" onclick="mselAuto()">🎲 Случайные фракции</button></div>
     <div class="mstep"><button onclick="mselSteps(-1)">−</button> <b>${MSEL.steps}</b> ${stepsWord(MSEL.steps)} от столиц <button onclick="mselSteps(1)">+</button></div>
     <small>«Вокруг фракций» — земли вокруг столиц выбранных фракций сразу. «Случайные фракции» — земли выберутся сами при старте, когда фракции выпадут (и кратчайшие пути между столицами).</small>
   </fieldset>
   ${S.homes.length < 2 ? '<div class="warn">Фракции ещё не выбраны: фракции с выключенной столицей потом не появятся в списке.</div>' : ''}
   ${S.cut.length ? `<div class="warn">⚠ ${esc(S.cut.join(', '))}: ${S.cut.length > 1 ? 'отрезаны' : 'отрезан'} от остальных — включите земли между ними, иначе ${S.cut.length > 1 ? 'они не смогут' : 'он не сможет'} ни с кем воевать.</div>` : S.homes.length > 1 ? '<div class="ok">✓ Все столицы фракций включены, земли связаны между собой</div>' : ''}
   <div class="ob mfoot"><button class="main" ${S.cut.length ? 'disabled' : ''} onclick="mselDone(true)">Готово</button><button onclick="mselDone(false)">Отмена</button></div>`;
  fitMsel(el);
}
// Окно должно помещаться в экран без прокрутки: уменьшаем шрифт, пока всё не влезет
function fitMsel(el) {
  let fs = Math.max(11, Math.min(15, innerHeight / 60));
  el.style.fontSize = fs + 'px';
  while (el.scrollHeight > el.clientHeight + 1 && fs > 9) {
    fs -= 0.5;
    el.style.fontSize = fs + 'px';
  }
}
addEventListener('resize', () => {
  const el = document.getElementById('mselp');
  if (el && el.style.display !== 'none' && MSEL.on) fitMsel(el);
});
