// Выбор отрядов фигурками и карты на руке
// выбор отрядов фигурками (Карш, Гульматар, Гольфимбул, Алатар, Салеме, потери после боя) с пересчётом силы
let UP = null;
// Выбор отрядов фигурками: настройка для каждого вида вопроса (C — что показать, остальное — бой и стороны)
const UP_KINDS = {
  saruman: (C, { b, a, s, o, me, coins }) => {
    C.rows = [{ k: 'en', max: 1, dis: u => (u === 'о' ? 'Осадные орудия Саруман не переманивает' : '') }];
    C.ok = () => UP.en.length === 1;
    C.go = 'answer(UP.en[0])';
    C.lab = 'Переманить';
    C.keepEn = true;
    const L = sideUnits(o),
      mine = sideUnits(s);
    if (UP.en.length) {
      const u = L[UP.en[0]],
        perm = mine.length < CAP && count(me, u) < UNIT[u].lim;
      const why =
        count(me, u) >= UNIT[u].lim
          ? `лимит: ${UNIT[u].name.toLowerCase()} у вас уже ${count(me, u)} из ${UNIT[u].lim}`
          : `на территории нет места (максимум ${CAP} отряда)`;
      C.extra = perm
        ? 'Отряд перейдёт к вам насовсем.'
        : `${why[0].toUpperCase() + why.slice(1)} — отряд сражается за вас только в этом бою, потом вернётся к владельцу.`;
    }
    C.tmp = () => {
      const v = b.sarUnit;
      if (UP.en.length) {
        const u = L[UP.en[0]];
        b.sarUnit = { side: s, idx: UP.en[0], str: UNIT[u].str };
      }
      return () => {
        b.sarUnit = v;
      };
    };
  },
  karsh: (C, { b, a, s, o, me, coins }) => {
    C.rows = [{ k: 'en', max: 1, dis: u => (u === 'о' ? 'Осадные орудия Карш не уничтожает' : '') }];
    C.ok = () => UP.en.length === 1;
    C.go = 'answer(UP.en[0])';
    C.lab = 'Уничтожить';
  },
  gulmatar: (C, { b, a, s, o, me, coins }) => {
    C.rows = [
      {
        k: 'own',
        max: 3,
        title: `Ваши отряды — выбрано ${UP.own.length} из ${Math.min(3, sideUnits(s).length)}`
      },
      { k: 'en', max: 3, title: `Отряды противника — выберите ${UP.own.length}` }
    ];
    C.ok = () => UP.own.length > 0 && UP.own.length === UP.en.length;
    C.go = 'answer({own:UP.own.slice(),en:UP.en.slice()})';
    C.lab = 'Пожертвовать и уничтожить';
    C.hint = UP.own.length !== UP.en.length ? 'Число своих и вражеских отрядов должно совпадать.' : '';
  },
  golf: (C, { b, a, s, o, me, coins }) => {
    C.rows = [{ k: 'own', max: 1 }];
    C.ok = () => UP.own.length === 1;
    C.go = 'answer(UP.own[0])';
    C.lab = 'Пожертвовать';
    C.tmp = () => {
      const g = b.golf[s];
      b.golf[s] = UP.own.length ? true : g;
      return () => {
        b.golf[s] = g;
      };
    };
  },
  alatar: (C, { b, a, s, o, me, coins }) => {
    C.rows = [{ k: 'own', max: 99 }];
    C.ok = () => UP.own.length > 0;
    C.go = 'answer(UP.own.slice())';
    C.lab = 'Уничтожить выбранных';
    const L = sideUnits(s);
    C.extra = `Получите монет: <b>+${UP.own.reduce((x, i) => x + UNIT[L[i]].str, 0)}</b> <img class="cnic" src="ui/coin.png" alt="">`;
  },
  saleme: (C, { b, a, s, o, me, coins }) => {
    C.rows = [
      {
        k: 'en',
        max: 1,
        dis: u =>
          u === 'о'
            ? 'Осадное орудие выбрать нельзя'
            : UNIT[u].str > coins
              ? `Не хватает монет (есть ${coins})`
              : ''
      }
    ];
    C.ok = () => UP.en.length === 1;
    C.go = 'answer(UP.en[0])';
    C.lab = 'Заплатить и забрать силу';
    const L = sideUnits(o);
    C.extra = UP.en.length
      ? `Стоимость: <b>${UNIT[L[UP.en[0]]].str}</b> <img class="cnic" src="ui/coin.png" alt=""> из ${coins}`
      : `Ваши монеты: ${coins}`;
    C.tmp = () => {
      const v = b.salemeUnit;
      if (UP.en.length) b.salemeUnit = { side: s, idx: UP.en[0], str: UNIT[L[UP.en[0]]].str };
      return () => {
        b.salemeUnit = v;
      };
    };
    C.keepEn = true;
  },
  kill: (C, { b, a, s, o, me, coins }) => {
    const n = b.ask.n;
    C.rows = [{ k: 'own', max: n, title: `Ваши отряды — выбрано ${UP.own.length} из ${n}` }];
    C.ok = () => UP.own.length === n;
    C.go = 'killAnswer(UP.own.slice())';
    C.lab = 'Уничтожить';
    C.preview = false;
    C.noskip = true;
  }
};
function upCfg(kind) {
  const b = G.battle,
    a = b.ask || {};
  const s = kind === 'kill' ? b.res.L : a.side,
    o = OTH(s),
    me = bp(s),
    coins = P(me).coins;
  const C = { s, o, rows: [], preview: true };
  const handler = UP_KINDS[kind];
  if (handler) handler(C, { b, a, s, o, me, coins });
  return C;
}
function upToggle(k, i) {
  const C = upCfg(UP.kind),
    r = C.rows.find(x => x.k === k),
    L = UP[k],
    j = L.indexOf(i);
  if (j >= 0) L.splice(j, 1);
  else if (r.max === 1) {
    L.length = 0;
    L.push(i);
  } else if (L.length < r.max) L.push(i);
  render();
}
function unitPickHtml(kind) {
  const b = G.battle;
  const key = kind + '|' + G.log.length + '|' + b.to + '|' + b.stage;
  if (!UP || UP.key !== key) UP = { key, kind, own: [], en: [] };
  const C = upCfg(kind),
    s = C.s,
    o = C.o,
    A = sideUnits(s),
    B = sideUnits(o),
    fa = P(bp(s)).f,
    fb = P(bp(o)).f;
  const tok = (k, f, u, i, why) => {
    const on = UP[k].includes(i);
    return `<button class="utok${on ? ' on' : ''}" ${why ? `disabled title="${esc(why)}"` : ''} onclick="upToggle('${k}',${i})"><img src="ui/mp/${CK[f]}_${MP[u]}.png" alt=""><span>${esc(UNIT[u].name)}</span><small>${why ? esc(why) : 'сила ' + UNIT[u].str}</small></button>`;
  };
  let h = '';
  for (const r of C.rows) {
    const own = r.k === 'own',
      L = own ? A : B,
      f = own ? fa : fb;
    h += `<p class="uph">${r.title || (own ? 'Ваши отряды' : 'Отряды противника')} (${esc(f)}):</p><div class="uprow">${L.map((u, i) => tok(r.k, f, u, i, r.dis ? r.dis(u) : '')).join('')}</div>`;
  }
  if (C.preview) {
    const r0 = calcCore();
    const sA = A.slice(),
      sB = B.slice();
    const undo = C.tmp ? C.tmp() : null;
    setSideUnits(
      s,
      A.filter((_, i) => !UP.own.includes(i))
    );
    if (!C.keepEn)
      setSideUnits(
        o,
        B.filter((_, i) => !UP.en.includes(i))
      );
    let r1;
    try {
      r1 = calcCore();
    } finally {
      setSideUnits(s, sA);
      setSideUnits(o, sB);
      if (undo) undo();
    }
    const chg = (x, y) => (x === y ? `<b>${x}</b>` : `<s>${x}</s> → <b>${y}</b>`);
    h += `<p class="upr">Сила: вы ${chg(r0[s].total, r1[s].total)} · противник ${chg(r0[o].total, r1[o].total)}</p>`;
  }
  if (C.extra) h += `<p class="upr">${C.extra}</p>`;
  h += `<div class="ob">${btn(C.lab, C.go + ';UP=null;render()', !C.ok(), 'main')}${C.noskip ? '' : btn('Не использовать', 'answer(null);UP=null;render()')}</div>`;
  if (C.hint) h += `<p class="dim"><small>${C.hint}</small></p>`;
  return h;
}
function myHandHtml() {
  const pi = viewer();
  if (pi == null || !P(pi) || (G.gate && !NET.on)) return '';
  const p = P(pi),
    H = HEROES[p.f];
  return (
    `<h4 class="hh">Ваши герои · ${esc(p.f)}</h4><p class="hs">На руке (${p.hand.length})</p><div class="cards mini">${
      byStr(p.f, p.hand)
        .map(i => cardHtml(H[i], null, p.f))
        .join('') || '<small>—</small>'
    }</div>` +
    `<p class="hs">В сбросе (${p.discard.length})</p><div class="cards mini dis">${
      byStr(p.f, p.discard)
        .map(i => cardHtml(H[i], null, p.f))
        .join('') || '<small>пусто</small>'
    }</div><p><small>Когда рука пустеет, весь сброс возвращается в руку. Другие игроки ваших карт не видят.</small></p>`
  );
}
