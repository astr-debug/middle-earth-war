// Выбор территории кликом по карте (цели свойств, поддержка, отступление)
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
// Сторона, которую игрок решил поддержать в текущем бою (только в интерфейсе)
let SUPSIDE = { key: null, map: {} };
function supSideMap() {
  const b = G.battle,
    key = [G.round, b.att, b.from, b.to].join('|');
  if (SUPSIDE.key !== key) SUPSIDE = { key, map: {} };
  return SUPSIDE.map;
}
function supSideOf(pi) {
  const b = G.battle;
  if (pi === b.att) return 'a';
  if (pi === b.def) return 'd';
  const m = supSideMap();
  return pi in m ? m[pi] : undefined;
}
function setSupSide(pi, v) {
  // выбранная сторона — пока только в интерфейсе; в партию уходит по «Готово»
  supSideMap()[pi] = v;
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
  const mp = mapPick();
  if (!mp || mp.kind !== 'support') return;
  const side = supSideOf(mp.pi) || null;
  const picks = {};
  for (const t of mp.opts) picks[t] = side && MPK.sel.includes(t) ? side : null;
  const r = runUiCommand('supportPreset', [picks]);
  if (r) msg = r;
  render();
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
