// =====================================================================
// Реестр свойств героев.
// Здесь в одном месте описано, что делает каждая карта героя. Движок
// (battle.js, attack.js, build.js, core.js, bots/) сам не знает имён
// героев: он спрашивает реестр «есть ли у этой карты такое свойство» и
// вызывает нужный обработчик в нужный момент боя.
//
// Как описан герой: heroFx('Имя', { ...свойства }). Возможные поля:
//
//  Флаги (true/число), действуют, пока карта сыграна и не отменена:
//    protects            — Галадриэль: свойства противника против вас не действуют
//    winsTies            — при равенстве сил побеждает этот игрок
//    noLosses            — ваши войска не несут потерь
//    scatterRetreat      — отступающие войска можно разделить
//    blocksFoeSupport    — поддержка противника не учитывается
//    keepsSupportOrders  — после боя приказы поддержки не снимаются
//    carriesOrder        — приказ атаки переходит / остаётся (Углук)
//    pushesTwo           — противник отходит на две территории (Келеборн)
//    returnsAfterWin     — после победы карта возвращается на руку (Назгул пеший)
//    returnsAfterUse     — вернулась на руку, если свойство сработало (Ори)
//    alwaysReturns       — после боя всегда возвращается на руку (Фродо)
//    restoresLost        — восстанавливает погибший отряд (Тауриэль)
//
//  До подсчёта сил (по порядку трека Палантира):
//    pre(c)   — вернуть PASS (свойство не сработало, идём к auto),
//               DONE (сработало) или STOP (ждём решения игрока)
//    auto(c)  — свойства, которые срабатывают сами
//    answers  — {вид вопроса: (c, ответ, вопрос) => STOP | ничего}
//
//  Подсчёт силы (c — сторона в бою, v — текущее значение):
//    order, supportOrder, card, extra, walls  — (c,v) => новое значение
//    marks(c, m)        — добавить мечи/щиты: m.sw, m.sh
//    foeUnits, foeUnitsLate, foeCard — влияют на силу ПРОТИВНИКА
//    foeUnitMinus(c)    — на сколько ослаблен каждый отряд противника
//    afterCards(c,res)  — после подсчёта обеих сторон (Гиль-галад)
//    afterMarks(c,res)  — Король-чародей
//
//  После боя:
//    onWin(c)           — если эта сторона победила
//    onBattleEnd(c)     — в любом случае
//    post               — {kind, order, prompt, answer(c,v)} — действие после боя
//
//  Пока карта на руке (hand: {...}):
//    units, card, marks — добавки к силе в бою (с пояснением)
//    onBattleEnd(c), onUnitsLost(pi,n) — монеты
//    extraDecree, mineGold, defenseOrderAttacks, moveReach, seesNextEvent,
//    numenorDefense (Амандиль: поддержка из Нуменора при обороне, не больше 3)
//
//  Для ботов:
//    bot(c)             — грубая оценка до боя: c.my / c.op
//    botWin             — бонус к оценке, если карта выиграет бой
//    botKeep(pi,f)      — сколько стоит придержать карту на руке
//    botRow(c)          — особая оценка карты (Эрестор, Ундулус)
//    botCoinsMin        — бот сбрасывает хотя бы столько монет
//    coinsGive          — что дают сброшенные монеты: 'sw' мечи, 'sh' щиты, 'foe' минус противнику
// =====================================================================

const PASS = 'pass',
  DONE = 'done',
  STOP = 'stop';
const HERO_FX = {};
function heroFx(name, spec) {
  HERO_FX[name] = spec;
}
const NO_FX = Object.freeze({});
// Описание героя по имени (пустое, если особых свойств нет)
function fxOf(name) {
  return (name && HERO_FX[name]) || NO_FX;
}
// Свойства карты, которая сейчас действует на стороне side (или пустое)
function sideFx(side) {
  const n = effName(side);
  return active(side, n) ? fxOf(n) : NO_FX;
}
// Есть ли у действующей карты стороны флаг
function hasFx(side, flag) {
  return !!sideFx(side)[flag];
}
// Есть ли у игрока на руке карта с таким свойством «на руке»
function handHas(pi, flag) {
  return heroesInHand(pi).some(n => fxOf(n).hand && fxOf(n).hand[flag]);
}
// Имена карт на руке игрока
function heroesInHand(pi) {
  const p = P(pi);
  return p.hand.map(i => HEROES[p.f][i] && HEROES[p.f][i][0]).filter(Boolean);
}
// Свойство «на руке» конкретного героя, если он на руке у игрока
function handFx(pi, name, key) {
  const h = fxOf(name).hand;
  return h && h[key] && typeof inHand === 'function' && inHand(pi, name) ? h[key] : null;
}
// Все герои, у которых есть свойство «на руке» key, — в порядке описания
function handHeroes(key) {
  return Object.keys(HERO_FX).filter(n => HERO_FX[n].hand && HERO_FX[n].hand[key] != null);
}
// Обработчик вопроса по его виду (собирается из answers всех героев)
const HERO_ASKS = {};
// Действия после боя по виду (собирается из post всех героев)
const HERO_POST = {};

const TRACK_GEN = { arken: 'Аркенстона', palantir: 'Палантира', ring: 'Кольца' };
const bestUnit = L => Math.max(0, ...L.filter(u => u !== 'о').map(u => UNIT[u].str));
const countOf = (L, u) => L.filter(x => x === u).length;

// =====================================================================
// Защита и отмена
// =====================================================================
heroFx('Галадриэль', { protects: true, pre: () => DONE });
heroFx('Радагаст', {
  cancelsAttack: true, // защитник с Радагастом отменяет атаку (для оценки ботов)
  pre(c) {
    const { b, s } = c;
    if (s === 'a' && !b.radaA) {
      b.radaA = true;
      if (G.orders[b.to] && G.orders[b.to].p === b.def) G.orders[b.to] = null;
      b.notes.push(
        'Радагаст: защитник должен немедленно отступить, его приказ снят, карта героя возвращается на руку.'
      );
      return DONE;
    }
    if (s === 'd') {
      b.cancelled = true;
      b.notes.push('Радагаст отменяет атаку.');
      finishCancelled();
      return STOP;
    }
    return PASS;
  }
});
heroFx('Том Бомбадил', { noLosses: true });
heroFx('Арагорн', { winsTies: true });

// =====================================================================
// Замена и кража карт
// =====================================================================
heroFx('Грима', {
  pre(c) {
    const { b, s, o, me, en } = c;
    addPrev(s, b.card[s], 'Сыграл Гриму');
    addPrev(o, b.card[o], 'Забрал Грима');
    b.stolen = { side: s, card: b.card[o] };
    b.card[s] = b.card[o];
    b.card[o] = null;
    b.grimaCard = { f: P(me).f, i: HEROES[P(me).f].findIndex(x => x[0] === 'Грима'), own: me };
    b.notes.push(`Грима забирает карту ${HEROES[b.stolen.card.f][b.stolen.card.i][0]}.`);
    if (P(en).hand.length) {
      b.stage = 'repick';
      b.repickSide = o;
      gate(en, 'Грима забрал вашу карту. Выберите другую карту героя.');
      return STOP;
    }
    return DONE;
  },
  bot(c) {
    if (!c.oppCard) return;
    const pf = P(bp(c.oppSide)).f,
      bj = c.base(c.oppCard.f, c.oppCard.i);
    const rest = P(bp(c.oppSide)).hand.filter(i => i !== c.oppCard.i);
    const avg = rest.length ? rest.reduce((x, i) => x + c.base(pf, i), 0) / rest.length : 0;
    c.my += bj;
    c.op -= Math.max(0, bj - avg);
  }
});
heroFx('Голос Саурона', {
  pre(c) {
    const { b, o, en } = c;
    if (!(b.card[o] && !b.voiceDone)) return PASS;
    b.voiceDone = true;
    addPrev(o, b.card[o], 'Сброшена Голосом Саурона');
    P(en).discard.push(b.card[o].i);
    b.notes.push(`Голос Саурона сбрасывает карту ${HEROES[b.card[o].f][b.card[o].i][0]}.`);
    b.card[o] = null;
    if (P(en).hand.length) {
      b.stage = 'repick';
      b.repickSide = o;
      gate(en, 'Голос Саурона сбросил вашу карту. Выберите другую карту героя.');
      return STOP;
    }
    return DONE;
  }
});
heroFx('Эрестор', {
  pre(c) {
    if (!P(c.me).hand.length) return PASS;
    ask(c.s, 'erestor', `Эрестор: противник сыграл «${cname(c.o)}». Заменить Эрестора другой картой?`);
    return STOP;
  },
  answers: {
    erestor(c, v) {
      if (v == null) return;
      const { b, s, me } = c;
      addPrev(s, b.card[s], 'Заменён Эрестор');
      const p = P(me);
      p.discard.push(b.card[s].i);
      p.hand = p.hand.filter(x => x !== v);
      b.card[s] = { f: p.f, i: v, own: me };
      b.notes.push(`Эрестор заменён на ${cname(s)}.`);
      b.pending.unshift(s);
    }
  },
  botRow(c) {
    const others = P(c.pi).hand.filter(k => k !== c.i);
    if (others.length)
      return Math.max(...others.map(k => c.U({ f: c.f, i: k, own: c.pi }) - spendCost(c.pi, c.f, k))) - 0.2;
  }
});
heroFx('Ундулус', {
  pre(c) {
    if (!P(c.me).discard.length) return PASS;
    ask(c.s, 'undulus', 'Ундулус: сбросить Ундулуса и сыграть карту из сброса?');
    return STOP;
  },
  answers: {
    undulus(c, v) {
      if (v == null) return;
      const { b, s, me } = c;
      addPrev(s, b.card[s], 'Сброшен Ундулус');
      const p = P(me);
      p.discard = p.discard.filter(x => x !== v);
      p.discard.push(b.card[s].i);
      b.card[s] = { f: p.f, i: v, own: me };
      b.notes.push(`Ундулус: из сброса сыграна карта ${cname(s)}.`);
      b.pending.unshift(s);
    }
  },
  botRow(c) {
    if (P(c.pi).discard.length)
      return Math.max(...P(c.pi).discard.map(k => c.U({ f: c.f, i: k, own: c.pi }))) - 0.1;
  }
});
heroFx(T3, {
  answers: {
    t3(c, v) {
      const { b, s, me } = c;
      b.t3 = b.t3 || {};
      if (v != null && HEROES[P(me).f][v]) {
        b.t3[s] = HEROES[P(me).f][v][0];
        b.t3i = b.t3i || {};
        b.t3i[s] = v;
        b.notes.push(`Торин III применяет свойство карты «${b.t3[s]}».`);
      } else b.t3[s] = '';
      b.pending.unshift(s);
    }
  }
});
heroFx('Ори', {
  returnsAfterUse: true,
  pre(c) {
    const { b, s, me } = c;
    if (b.oriDone) return PASS;
    b.oriDone = true;
    const p = P(me);
    if (b.last[s] && p.discard.length) {
      const n = p.discard.length;
      p.hand = p.hand.concat(p.discard);
      p.discard = [];
      b.notes.push(`Ори: это была последняя карта — все карты (${n}) возвращаются на руку.`);
    } else if (p.discard.length) {
      ask(s, 'ori', 'Ори: верните на руку одну карту из своего сброса.');
      return STOP;
    }
    return DONE;
  },
  answers: {
    ori(c, v) {
      const p = P(c.me);
      if (v != null && p.discard.includes(v)) {
        p.discard = p.discard.filter(x => x !== v);
        p.hand.push(v);
        c.b.notes.push(`Ори возвращает на руку карту «${HEROES[p.f][v][0]}».`);
      }
    }
  }
});
heroFx('Назгул пеший', { returnsAfterWin: true, botWin: 0.8 });

// =====================================================================
// Приказы и направление атаки
// =====================================================================
heroFx('Мальбет', {
  pre(c) {
    const { b, s, en } = c;
    const opts = [];
    G.orders.forEach((od, t) => {
      if (od && od.p === en && t !== b.from) opts.push(t);
    });
    if (opts.length) {
      ask(s, 'malbeth', 'Мальбет: снимите один приказ противника.', { opts });
      return STOP;
    }
    return DONE;
  },
  answers: {
    malbeth(c, v) {
      if (v == null) return;
      G.orders[v] = null;
      delete c.b.sup[v];
      c.b.notes.push(`Мальбет снимает приказ в «${D.names[v]}».`);
    }
  },
  bot(c) {
    c.op -= Object.values(c.b.sup).filter(x => x === c.oppSide).length ? 1.5 : 0.3;
  }
});
heroFx('Гробок', {
  pre(c) {
    const { b, s } = c;
    if (s !== 'a') return PASS;
    const opts = [];
    for (let t = 0; t < N; t++) if (t !== b.to && G.owner[t] === b.def && !hasWalls(t)) opts.push(t);
    if (opts.length) {
      ask(
        s,
        'grobok',
        'Гробок: перенаправить атаку на другую территорию противника (без замка и крепости)?',
        { opts }
      );
      return STOP;
    }
    return DONE;
  },
  answers: {
    grobok(c, v) {
      if (v == null) return;
      const b = c.b;
      b.to = v;
      for (const n of Object.keys(b.sup)) if (!ADJ[v].has(+n)) delete b.sup[n];
      b.notes.push(`Гробок перенаправляет атаку на «${D.names[v]}».`);
    }
  }
});
heroFx('Трандуил', {
  hand: { defenseOrderAttacks: true },
  answers: {
    thranduil(c, v) {
      if (v == null) return;
      G.orders[c.b.to] = { p: c.me, k: v };
      c.b.notes.push(`Трандуил меняет приказ на «${ORD[v].label}».`);
    }
  },
  bot(c) {
    if (c.s !== 'd') return;
    const o = G.orders[c.b.to];
    const cur = o && o.p === c.me && ORD[o.k].t === 'D' ? ORD[o.k].b : 0;
    c.my += Math.max(0, 2 - cur);
  }
});
heroFx('Имрахиль', { order: (c, v) => v * 2 });
heroFx('Азог', { order: (c, v) => v * 2, supportOrder: (c, v) => v * 2 });
heroFx('Глоин', { keepsSupportOrders: true });
heroFx('Углук', { carriesOrder: true });

// =====================================================================
// Поддержка
// =====================================================================
heroFx('Галдор', { blocksFoeSupport: true });
// Запрос поддержки из чужой/своей территории: filter(c, t, хозяин) — подходит ли территория
function supportRequest(filter) {
  return function (c) {
    const { b, s, o, me, en, nm } = c;
    if (b.reqDone || hasFx(o, 'blocksFoeSupport')) return PASS;
    b.reqDone = true;
    const opts = [];
    for (let t = 0; t < N; t++) {
      const ow = G.owner[t];
      if (!G.units[t].length || t === b.to || t === b.from || b.sup[t] || ow === en || ow < 0) continue;
      if (filter(c, t, ow)) opts.push(t);
    }
    if (opts.length) {
      ask(s, 'supreq', `${nm}: запросите поддержку из территории.`, { opts });
      return STOP;
    }
    return DONE;
  };
}
const supreqAnswer = {
  supreq(c, v) {
    if (v == null) return;
    const { b, s, me } = c;
    const ow = G.owner[v];
    if (ow !== me && teamOf(ow) && !allied(ow, me)) {
      b.notes.push(`${P(ow).f} из другой команды — поддержка невозможна.`);
      return;
    }
    if (ow === me) {
      b.xsup[v] = s;
      b.notes.push(`${cname(s)}: поддержка из «${D.names[v]}».`);
      return;
    }
    b.ask = {
      side: s,
      kind: 'consent',
      t: v,
      who: ow,
      msg: `${P(me).f} (${cname(s)}) просит поддержку из «${D.names[v]}». Согласны?`
    };
    b.stage = 'choice';
    gate(ow, b.ask.msg);
    return STOP;
  }
};
heroFx('Дэнетор', {
  pre: supportRequest((c, t) => ADJ[c.b.to].has(t)),
  answers: supreqAnswer,
  bot(c) {
    let v = 0;
    for (const n of ADJ[c.b.to])
      if (G.owner[n] === c.me && G.units[n].length && n !== c.b.from && !c.b.sup[n])
        v = Math.max(v, strength(G.units[n], false));
    c.my += v;
  }
});
heroFx('Перегрин', { pre: supportRequest((c, t, ow) => ow !== c.me), answers: supreqAnswer });
heroFx('Дрозд Эребора', {
  pre: supportRequest((c, t, ow) => ow === c.me),
  answers: supreqAnswer,
  bot(c) {
    let v = 0;
    for (let t = 0; t < N; t++)
      if (G.owner[t] === c.me && G.units[t].length && t !== c.b.from && t !== c.b.to && !c.b.sup[t])
        v = Math.max(v, strength(G.units[t], false));
    c.my += v;
  }
});
heroFx('Арафант', { extra: (c, v) => (c.supCount > 0 ? v + 2 : v) });
heroFx('Боромир', {
  marks(c, m) {
    if (c.supCount === 0) m.sw += 2;
    else m.sh += 2;
  }
});
heroFx('Гэндальф', {
  hand: {
    units(c, v) {
      if (c.supCount > 0) {
        c.hfx.push('Гэндальф (на руке): +2 к силе войск за поддержку');
        return v + 2;
      }
      return v;
    }
  },
  botKeep: () => 2
});

// =====================================================================
// Монеты
// =====================================================================
// Сброс монет: за каждую — word
function coinsPre(word) {
  return c => {
    const { b, s, me, nm } = c;
    if (!(P(me).coins > 0 && !b.coinsUsed[s])) return PASS;
    ask(s, 'coins', `${nm}: сколько монет сбросить? За каждую — ${word}. У вас ${P(me).coins}.`);
    return STOP;
  };
}
const coinsAnswer = {
  coins(c, v) {
    const n = Math.max(0, Math.min(P(c.me).coins, v | 0));
    P(c.me).coins -= n;
    c.b.coinsUsed[c.s] = n;
    if (n) c.b.notes.push(`${cname(c.s)}: сброшено ${n} монет.`);
  }
};
heroFx('Мухад', {
  coinsGive: 'sw',
  pre: coinsPre('знак меча'),
  answers: coinsAnswer,
  marks(c, m) {
    m.sw += c.b.coinsUsed[c.s] || 0;
  },
  botCoinsMin: 2
});
heroFx('Гунбатар', {
  coinsGive: 'sh',
  pre: coinsPre('знак щита'),
  answers: coinsAnswer,
  marks(c, m) {
    m.sh += c.b.coinsUsed[c.s] || 0;
  }
});
heroFx('Поландо', {
  coinsGive: 'foe',
  pre: coinsPre('−1 к силе войск противника'),
  answers: coinsAnswer,
  foeUnits: (c, v) => Math.max(0, v - (c.b.coinsUsed[c.o] || 0)),
  bot(c) {
    c.op -= Math.min(P(c.me).coins, strength(c.oppU, false));
  }
});
heroFx('Салеме', {
  pre(c) {
    const { s, o, me } = c;
    const opts = sideUnits(o)
      .map((u, i) => [u, i])
      .filter(([u]) => u !== 'о' && UNIT[u].str <= P(me).coins);
    if (opts.length) {
      ask(s, 'saleme', 'Салеме: заплатить монеты и забрать силу отряда противника?', { opts });
      return STOP;
    }
    return DONE;
  },
  answers: {
    saleme(c, v) {
      if (v == null) return;
      const u = sideUnits(c.o)[v];
      P(c.me).coins -= UNIT[u].str;
      c.b.salemeUnit = { side: c.s, idx: v, str: UNIT[u].str };
      c.b.notes.push(`Салеме забирает силу отряда: ${UNIT[u].name.toLowerCase()}.`);
    }
  },
  bot(c) {
    const v = Math.max(
      0,
      ...c.oppU.filter(u => u !== 'о' && UNIT[u].str <= P(c.me).coins).map(u => UNIT[u].str)
    );
    c.my += v;
    c.op -= v;
  }
});
heroFx('Кастамир', {
  auto(c) {
    const { b, me, en } = c;
    if (G.owner[b.to] !== en) return;
    const k = ['mine', 'barracks', 'fort'].filter(x => G.bld[b.to][x]).length + (CASTLE.has(b.to) ? 1 : 0);
    if (k) {
      P(me).coins += k;
      b.notes.push(`Кастамир: +${k} монет.`);
    }
  }
});
heroFx('Дрогот', {
  card: c => P(c.foe).coins,
  botWin: 0.6,
  onWin(c) {
    if (galProt(c.o)) return;
    const n = P(c.loseP).coins;
    P(c.loseP).coins = 0;
    P(c.winP).coins += n;
    c.notes.push(`Дрогот забирает все монеты противника: ${n}.`);
  }
});
heroFx('Горкил', {
  botWin: 0.6,
  onBattleEnd(c) {
    if (c.s !== 'a') return;
    const b = c.b,
      n = Math.min(1, P(b.def).coins);
    if (n) {
      P(b.def).coins -= n;
      P(b.att).coins += n;
      c.notes.push('Горкил забирает 1 монету.');
    } else c.notes.push('Горкил: у противника нет монет.');
  }
});
heroFx('Суладан', {
  botKeep: () => 2,
  hand: {
    onBattleEnd(c, pi) {
      const b = c.b,
        p = P(pi);
      const helped = Object.keys(b.sup)
        .concat(Object.keys(b.xsup || {}))
        .some(n => G.owner[n] === pi);
      if (pi === b.att || pi === b.def || helped) {
        p.coins += 1;
        c.notes.push(`Суладан (на руке): ${p.f} +1 монета за участие в сражении.`);
      }
    }
  }
});
heroFx('Алатар', {
  hand: {
    onUnitsLost(pi, dead) {
      P(pi).coins += dead;
      log(`Алатар (на руке): ${P(pi).f} +${dead} монет за уничтоженные отряды.`);
    }
  },
  answers: {
    alatar(c, v) {
      if (!(v && v.length)) return;
      const set = new Set(v),
        L = sideUnits(c.s);
      const dead = L.filter((_, i) => set.has(i));
      setSideUnits(
        c.s,
        L.filter((_, i) => !set.has(i))
      );
      const g = dead.reduce((x, u) => x + UNIT[u].str, 0);
      P(c.me).coins += g;
      c.b.notes.push(`Алатар: уничтожено своих отрядов ${dead.length}, +${g} монет.`);
    }
  }
});
heroFx('Трор', { hand: { mineGold: true } });
heroFx('Галион', { hand: { extraDecree: 1 } });

// =====================================================================
// Отряды на поле боя
// =====================================================================
heroFx('Сирен', {
  auto(c) {
    const { b, s, o } = c;
    const L = sideUnits(o);
    let bi = -1;
    L.forEach((u, i) => {
      if (bi < 0 || UNIT[u].str > UNIT[L[bi]].str) bi = i;
    });
    if (bi >= 0) {
      b.sirenUnit = { side: o, idx: bi, u: L[bi], by: s };
      b.notes.push(
        `Сирен: сила отряда противника (${UNIT[L[bi]].name.toLowerCase()}) не учитывается; при победе он будет уничтожен.`
      );
    }
  },
  bot(c) {
    if (c.oppU.includes('п')) c.op -= 1;
  }
});
heroFx('Саруман', {
  pre(c) {
    if (!sideUnits(c.o).some(u => u !== 'о')) return PASS;
    ask(
      c.s,
      'saruman',
      'Саруман: выберите отряд противника, который перейдёт на вашу сторону (кроме осадных орудий).'
    );
    return STOP;
  },
  auto(c) {
    const { b, s, o, me } = c;
    const L = [...sideUnits(o)],
      mine = [...sideUnits(s)];
    for (const u of ['э', 'к', 'п']) {
      const i = L.indexOf(u);
      if (i >= 0 && mine.length < CAP && count(me, u) < UNIT[u].lim) {
        L.splice(i, 1);
        mine.push(u);
        setSideUnits(o, L);
        setSideUnits(s, mine);
        b.notes.push(`Саруман переманивает отряд: ${UNIT[u].name.toLowerCase()}.`);
        break;
      }
    }
  },
  answers: {
    saruman(c, v) {
      if (v == null) return;
      const { b, s, o, me } = c;
      const L = [...sideUnits(o)],
        u = L[v];
      if (!u || u === 'о') return;
      const mine = [...sideUnits(s)];
      if (mine.length < CAP && count(me, u) < UNIT[u].lim) {
        L.splice(v, 1);
        mine.push(u);
        setSideUnits(o, L);
        setSideUnits(s, mine);
        b.notes.push(`Саруман переманивает отряд: ${UNIT[u].name.toLowerCase()}.`);
      } else {
        b.sarUnit = { side: s, idx: v, str: UNIT[u].str };
        b.notes.push(
          `Саруман: ${UNIT[u].name.toLowerCase()} сражается за ${fname(s)} в этом бою (лимит отрядов), после боя вернётся к владельцу.`
        );
      }
    }
  },
  bot(c) {
    if (c.mineU.length < CAP) {
      const v = bestUnit(c.oppU);
      c.op -= v;
      c.my += v;
    }
  }
});
heroFx('Карш', {
  pre(c) {
    if (!sideUnits(c.o).some(u => u !== 'о')) return PASS;
    ask(c.s, 'karsh', 'Карш: выберите воина противника, которого уничтожить (кроме осадных орудий).');
    return STOP;
  },
  answers: {
    karsh(c, v) {
      if (v == null) return;
      const L = [...sideUnits(c.o)];
      if (L[v] && L[v] !== 'о') {
        const u = L.splice(v, 1)[0];
        setSideUnits(c.o, L);
        c.b.notes.push(`Карш уничтожает отряд: ${UNIT[u].name.toLowerCase()}.`);
      }
    }
  },
  bot(c) {
    c.op -= bestUnit(c.oppU);
  }
});
heroFx('Гульматар', {
  pre(c) {
    if (!(sideUnits(c.s).length && sideUnits(c.o).length)) return PASS;
    ask(
      c.s,
      'gulmatar',
      'Гульматар: выберите до трёх своих отрядов для жертвы и столько же отрядов противника — они будут уничтожены.'
    );
    return STOP;
  },
  answers: {
    gulmatar(c, v) {
      const { b, s, o } = c;
      if (v && typeof v === 'object') {
        const A = sideUnits(s),
          B = sideUnits(o);
        const own = [...new Set(v.own)].filter(i => i >= 0 && i < A.length).slice(0, 3),
          en = [...new Set(v.en)].filter(i => i >= 0 && i < B.length).slice(0, own.length);
        const n = Math.min(own.length, en.length);
        if (n) {
          const ko = own.slice(0, n),
            ke = en.slice(0, n);
          const dO = ko.map(i => UNIT[A[i]].name.toLowerCase()),
            dE = ke.map(i => UNIT[B[i]].name.toLowerCase());
          setSideUnits(
            s,
            A.filter((_, i) => !ko.includes(i))
          );
          setSideUnits(
            o,
            B.filter((_, i) => !ke.includes(i))
          );
          b.notes.push(`Гульматар жертвует: ${dO.join(', ')}; уничтожено у противника: ${dE.join(', ')}.`);
        }
        return;
      }
      const n = Math.max(0, Math.min(3, v | 0, sideUnits(s).length));
      if (n) {
        setSideUnits(s, killN(sideUnits(s), n));
        setSideUnits(o, killN(sideUnits(o), n));
        b.notes.push(`Гульматар: пожертвовано ${n}, уничтожено ${n}.`);
      }
    }
  },
  bot(c) {
    if (!hasWalls(c.b.to)) c.op -= Math.min(2, c.oppU.length) * 0.8;
  }
});
heroFx('Гольфимбул', {
  pre(c) {
    if (!(sideUnits(c.s).length && !c.b.golf[c.s])) return PASS;
    ask(c.s, 'golf', 'Гольфимбул: уничтожить 1 свой отряд и получить +2 к силе карты и знак меча?');
    return STOP;
  },
  answers: {
    golf(c, v) {
      if (v == null) return;
      const L = [...sideUnits(c.s)];
      const u = L.splice(v, 1)[0];
      setSideUnits(c.s, L);
      c.b.golf[c.s] = true;
      c.b.notes.push(`Гольфимбул жертвует отряд (${UNIT[u].name.toLowerCase()}): +2 к силе карты и меч.`);
    }
  },
  bot(c) {
    if (c.mineU.includes('п')) c.my += 1;
  }
});
heroFx('Моргамир', {
  auto(c) {
    const { b, s, me } = c;
    const mine = [...sideUnits(s)];
    if (mine.length < CAP && count(me, 'п') < UNIT['п'].lim) {
      mine.push('п');
      b.added = (b.added || 0) + 1;
      setSideUnits(s, mine);
      b.notes.push('Моргамир добавляет пеший отряд.');
    }
  },
  bot(c) {
    if (c.mineU.length < CAP) c.my += 1;
  }
});
heroFx('Эовин', {
  auto(c) {
    const { b, s, me } = c;
    const mine = [...sideUnits(s)];
    let k = 0;
    for (let j = 0; j < mine.length && k < 3; j++) {
      if (mine[j] === 'п' && count(me, 'к') + k < UNIT['к'].lim) {
        mine[j] = 'к';
        k++;
      }
    }
    if (k) {
      setSideUnits(s, mine);
      b.notes.push(`Эовин: ${k} пеш${k > 1 ? 'их отряда становятся' : 'ий отряд становится'} всадниками.`);
    }
  },
  bot(c) {
    c.my += Math.min(3, countOf(c.mineU, 'п'));
  }
});
heroFx('Келебримбор', {
  auto(c) {
    const { b, s, me } = c;
    if (b.celebDone) return;
    b.celebDone = true;
    const mine = sideUnits(s);
    const opts = [];
    const can = v => count(me, v) < UNIT[v].lim;
    if (mine.includes('п') && can('к')) opts.push(['п', 'к']);
    if (mine.includes('к') && can('э')) opts.push(['к', 'э']);
    if (can('о')) for (const u of ['п', 'к', 'э']) if (mine.includes(u)) opts.push([u, 'о']);
    if (opts.length)
      ask(s, 'celeb', 'Келебримбор: замените один свой отряд на оспариваемой территории', { opts });
  },
  // ответу нужен сам вопрос (варианты замены) — третий аргумент
  answers: {
    celeb(c, v, a) {
      const o = v != null && a.opts[v];
      if (!o) return;
      const mine = [...sideUnits(c.s)];
      const j = mine.indexOf(o[0]);
      if (j >= 0 && count(c.me, o[1]) < UNIT[o[1]].lim) {
        mine[j] = o[1];
        setSideUnits(c.s, mine);
        c.b.notes.push(`Келебримбор: ${UNIT[o[0]].name.toLowerCase()} → ${UNIT[o[1]].name.toLowerCase()}.`);
      }
    }
  },
  bot(c) {
    if (c.mineU.some(u => u === 'п' || u === 'к')) c.my += 1;
  }
});
heroFx('Вульфгар', {
  auto(c) {
    if (G.owner[c.b.to] === c.en && hasBuildings(c.b.to)) {
      G.bld[c.b.to] = {};
      c.b.notes.push('Вульфгар разрушает постройки противника.');
    }
  }
});
// Оин ослабляет каждый отряд атакующего на 1, когда сам защищается
heroFx('Оин', { foeUnitMinus: c => (c.s === 'a' ? 1 : 0) });
heroFx('Тауриэль', { restoresLost: true });
heroFx('Гришнак', { scatterRetreat: true });
heroFx('Келеборн', { pushesTwo: true });

// =====================================================================
// Треки
// =====================================================================
// За каждое пройденное деление трека Палантира (включая текущее) противник теряет 1 силы войск
heroFx('Тар-Палантир', {
  foeUnitsLate(c, v) {
    const k = Math.max(0, G.players.length - G.palantir.indexOf(c.foe));
    if (!(k && v)) return v;
    const now = Math.max(0, v - k);
    c.hfx.push(`Тар-Палантир противника: −${v - now} к силе войск`);
    return now;
  }
});
heroFx('Торин II Дубощит', {
  botWin: 0.6,
  onWin(c) {
    trackUp('arken', c.winP, 1);
    c.notes.push('Торин II Дубощит: +1 на треке Аркенстона.');
  }
});
heroFx('Назгул на коне', {
  botWin: 0.6,
  onWin(c) {
    trackUp('ring', c.winP, 1);
    c.notes.push('Назгул на коне: +1 на треке Кольца.');
  }
});
heroFx('Голлум', {
  botWin: 0.6,
  onWin(c) {
    trackUp('ring', c.winP, 99);
    c.notes.push('Голлум: вершина трека Кольца.');
  }
});
heroFx('Бильбо', {
  botWin: 0.6,
  post: {
    kind: 'bilbo',
    order: 1,
    prompt: 'Бильбо: продвиньтесь на 1 деление вверх по любому треку.',
    answer(c, v) {
      if (v) {
        trackUp(v, c.me, 1);
        log(`Бильбо: ${P(c.me).f} поднимается на 1 деление по треку ${TRACK_GEN[v]}.`);
      }
    }
  },
  answers: {
    bilbo(c, v) {
      if (v) {
        trackUp(v, c.me, 1);
        c.b.notes.push(`Бильбо: ${P(c.me).f} поднимается на 1 деление по треку ${TRACK_GEN[v]}.`);
      }
    }
  }
});
heroFx('Пенголод', {
  post: {
    kind: 'pengolod',
    order: 3,
    when: c => P(bp(OTH(c.s))).alive,
    prompt: 'Пенголод: опустите противника на 1 деление вниз по любому треку.',
    answer(c, v) {
      if (v && G[v]) {
        const en = bp(OTH(c.s));
        trackDown(v, en, 1);
        log(`Пенголод: ${P(en).f} опускается на 1 деление по треку ${TRACK_GEN[v]}.`);
      }
    }
  }
});
heroFx('Элронд', {
  hand: { seesNextEvent: true },
  post: {
    kind: 'elrond',
    order: -1,
    manual: true,
    prompt: 'Элронд: посмотрите следующее событие.',
    answer(c, v) {
      if (v) {
        elrondBottom();
        log(`Элронд: ${P(c.me).f} убирает следующее событие вниз колоды.`);
      }
    }
  }
});
heroFx('Саурон', { card: (c, v) => v + G.players.length - ringRank(c.me) }); // считаются все места трека, и выбывших тоже
heroFx('Исильдур', {
  card: (c, v) => (ringRank(c.foe) < ringRank(c.me) ? v + 1 : v),
  marks(c, m) {
    m.sw += 1;
  }
});
heroFx('Арведуи', {
  extra: (c, v) => (G.palantir.indexOf(c.me) < G.palantir.indexOf(c.foe) ? v + 1 : v),
  marks(c, m) {
    m.sh += 1;
  }
});

// =====================================================================
// Перемещения после боя и особые ходы
// =====================================================================
heroFx('Гвайхир', {
  post: {
    kind: 'gwaihir',
    order: 0,
    winnerOnly: true,
    when: c => G.owner[c.b.to] === c.me && G.units[c.b.to].length,
    prompt: 'Гвайхир: можно перенести войска с оспариваемой территории на любую свою территорию.',
    answer(c, v) {
      const b = c.b;
      if (v != null && G.units[v].length + G.units[b.to].length <= CAP) {
        G.arrived = G.arrived || {};
        G.arrived[v] = (G.arrived[v] || 0) + G.units[b.to].length;
        G.units[v] = G.units[v].concat(G.units[b.to]);
        G.units[b.to] = [];
        leaveOrigin(b.to, c.me);
        log(`Гвайхир переносит войска в «${D.names[v]}».`);
      }
    }
  }
});
heroFx('Ган-Бури-Ган', {
  post: {
    kind: 'ghan',
    order: 2,
    prompt: 'Ган-Бури-Ган: можно один раз передвинуть свои отряды на соседнюю свободную или свою территорию.',
    answer(c, v) {
      if (!v) return;
      const me = c.me;
      const [from, to, n0] = v;
      const free = CAP - G.units[to].length;
      const n = Math.min(free, G.units[from].length, n0 || G.units[from].length);
      if (n > 0) {
        const mv = G.units[from].splice(G.units[from].length - n, n);
        G.units[to] = G.units[to].concat(mv);
        G.owner[to] = me;
        G.arrived = G.arrived || {};
        G.arrived[to] = (G.arrived[to] || 0) + n;
        leaveOrigin(from, me);
        log(`Ган-Бури-Ган: ${n} отряд(а) перешли в «${D.names[to]}».`);
      }
    }
  }
});
heroFx('Балин', { hand: { moveReach: (from, pi) => balinTargets(from, pi) } });
// Амандиль на руке: переброска из Нуменора на свободное побережье и поддержка из Нуменора при обороне
heroFx('Амандиль', { hand: { moveReach: (from, pi) => amandilTargets(from, pi), numenorDefense: true } });

// =====================================================================
// Сила карты
// =====================================================================
heroFx('Хама', { card: (c, v) => (inHand(c.me, 'Теоден') ? v + 1 : v) });
heroFx('Гамлинг', { card: (c, v) => (inHand(c.me, 'Теоден') ? v + 1 : v) });
heroFx('Беорн', {
  card: (c, v) => (c.b.last[c.s] ? v + 2 : v),
  marks(c, m) {
    if (c.b.last[c.s]) m.sw += 2;
  }
});
// Близнецы: сила зависит от того, где вторая карта (сброс или рука)
heroFx('Орофин', {
  card: (c, v) => (inDiscard(c.me, 'Румил') ? v + 1 : v),
  marks(c, m) {
    if (inDiscard(c.me, 'Румил')) m.sw += 2;
    else if (inHand(c.me, 'Румил')) m.sh += 2;
  }
});
heroFx('Румил', {
  card: (c, v) => (inDiscard(c.me, 'Орофин') ? v + 1 : v),
  marks(c, m) {
    if (inDiscard(c.me, 'Орофин')) m.sh += 2;
    else if (inHand(c.me, 'Орофин')) m.sw += 2;
  }
});
heroFx('Бурдур', {
  card: (c, v) => (c.s === 'a' && !(G.orders[c.b.to] && ORD[G.orders[c.b.to].k].t === 'D') ? v * 2 : v)
});
heroFx('Древобород', {
  card(c, v) {
    if (c.s !== 'a') return v;
    const t = c.b.to;
    return c.walls ? v + 3 : v + (G.bld[t].mine ? 1 : 0) + (G.bld[t].barracks ? 1 : 0);
  }
});
heroFx('Драр', { card: (c, v) => (sideUnits(c.s).includes('о') && !(c.s === 'a' && c.walls) ? v + 4 : v) });
heroFx('Кирдан', { card: (c, v) => (c.s === 'd' ? v + 2 : v) });
heroFx('Арвен', {
  hand: {
    card(c, v) {
      if (c.s === 'd' && c.card) {
        c.hfx.push('Арвен (на руке): +1 к силе карты при обороне');
        return v + 1;
      }
      return v;
    }
  }
});
heroFx('Мериадок', { foeCard: (c, v) => Math.max(0, v - 2) });
heroFx('Гиль-галад', {
  afterCards(c, res) {
    const me = res[c.s],
      foe = res[c.o];
    if (me.card < foe.card) {
      const d = foe.card - me.card;
      me.card += d;
      me.total += d;
    }
  }
});

// =====================================================================
// Добавки к силе
// =====================================================================
heroFx('Нарин', {
  extra: (c, v) => (c.s === 'a' ? v + 1 : v),
  marks(c, m) {
    if (c.s === 'a') m.sw += 1;
  }
});
heroFx('Мурин', {
  extra: (c, v) => (c.s === 'd' ? v + 1 : v),
  marks(c, m) {
    if (c.s === 'd') m.sh += 1;
  }
});
heroFx('Траин II', { extra: (c, v) => (c.s === 'a' ? v + 2 : v) });
heroFx('Двалин', {
  extra: (c, v) => (inHand(c.me, 'Бифур, Бофур, Бомбур') ? v + 1 : v),
  marks(c, m) {
    if (inDiscard(c.me, 'Бифур, Бофур, Бомбур')) m.sw += 2;
  }
});
heroFx('Бифур, Бофур, Бомбур', {
  extra: (c, v) => (inHand(c.me, 'Двалин') ? v + 3 : v),
  marks(c, m) {
    if (inDiscard(c.me, 'Двалин')) m.sh += 1;
  }
});
heroFx('Рогаш', { extra: (c, v) => (c.s === 'a' ? v + sideUnits(c.o).length : v) });
// Кирьятур: мечей и щитов столько, какова сила вашего приказа в этом бою
heroFx('Кирьятур', {
  marks(c, m) {
    const k = Math.max(0, c.orderV || 0);
    m.sw += k;
    m.sh += k;
  }
});
heroFx('Тар-Альдарион', { extra: (c, v) => v + countOf(sideUnits(c.s), 'п') });
heroFx('Теоден', {
  extra: (c, v) => v + c.cav,
  botKeep: (pi, f) => (P(pi).hand.some(x => ['Хама', 'Гамлинг'].includes(HEROES[f][x][0])) ? 1 : 0)
});
// Эльрос: +1 к силе карты, пока территория «Нуменор» ваша
heroFx('Эльрос Тар-Миньятур', { card: (c, v) => (NUM_T >= 0 && G.owner[NUM_T] === c.me ? v + 1 : v) });

// =====================================================================
// Мечи и щиты
// =====================================================================
heroFx('Грор', {
  marks(c, m) {
    if (c.ordK) m.sw += Math.max(0, ORD[c.ordK].b);
  }
});
heroFx('Фрор', {
  marks(c, m) {
    if (c.ordK) m.sh += Math.max(0, ORD[c.ordK].b);
  }
});
heroFx('Гилдор', {
  marks(c, m) {
    m.sw += 1;
  },
  hand: {
    marks(c, m) {
      if (c.s === 'a') {
        m.sw += 1;
        c.hfx.push('Гилдор (на руке): +1 меч при атаке');
      }
    }
  }
});
heroFx('Аранвион', {
  marks(c, m) {
    m.sh += 1;
  },
  hand: {
    marks(c, m) {
      if (c.s === 'd') {
        m.sh += 1;
        c.hfx.push('Аранвион (на руке): +1 щит при обороне');
      }
    }
  }
});
heroFx('Фили', {
  marks(c, m) {
    if (inHand(c.me, 'Кили')) m.sw += 1;
  }
});
heroFx('Кили', {
  marks(c, m) {
    if (inHand(c.me, 'Фили')) m.sh += 1;
  }
});
heroFx('Даин II Железностоп', {
  marks(c, m) {
    m.sw += Math.floor(P(c.me).discard.length / 2);
    m.sh += Math.floor(P(c.me).hand.length / 2);
  }
});
heroFx('Готмог', {
  marks(c, m) {
    if (c.s === 'a') m.sw += 1;
    else m.sh += 1;
  }
});
heroFx('Шарку', {
  marks(c, m) {
    if (c.s === 'a') m.sw += 1;
  }
});
heroFx('Ар-Фаразон Золотой', {
  marks(c, m) {
    if (c.s === 'a') m.sw += 3;
  }
});
heroFx('Элендиль', {
  marks(c, m) {
    m.sw += sideUnits(c.s).length;
    m.sh += sideUnits(c.o).length;
  }
});
heroFx('Элрохир', {
  marks(c, m) {
    if (c.s === 'a') m.sw += 2;
  }
});
heroFx('Элладан', {
  marks(c, m) {
    if (c.s === 'd') m.sh += 2;
  }
});
heroFx('Халдир', {
  marks(c, m) {
    if (c.s === 'a') m.sw += 2;
    else m.sh += 2;
  }
});
heroFx('Эомер', {
  marks(c, m) {
    m.sw += c.cav;
  }
});
heroFx('Теодред', {
  marks(c, m) {
    m.sh += c.cav;
  }
});
heroFx('Король чародей', {
  afterMarks(c, res) {
    if (galProt(c.o)) return;
    res[c.s].sw += res[c.o].sh;
    res[c.o].sh = 0;
  }
});

heroFx('Фродо', { alwaysReturns: true, botKeep: () => 2 });

// Противоречия свойств: первый герой ↔ герои, с которыми его свойство несовместимо.
// Решает трек Палантира: кто выше, того свойство действует.
const CONFLICTS = [
  ['Том Бомбадил', ['Карш', 'Сирен', 'Гульматар', 'Саруман']], // войска не несут потерь ↔ уничтожить/переманить отряд
  ['Грима', ['Эрестор', 'Ундулус', 'Голос Саурона']], // сыграть чужую карту ↔ заменить свою карту
  ['Радагаст', ['Гробок', 'Грима', 'Мальбет']] // отменить атаку ↔ свойства атакующего до боя
];

// Собираем обработчики вопросов и действий после боя по их виду
for (const [name, fx] of Object.entries(HERO_FX)) {
  for (const [kind, fn] of Object.entries(fx.answers || {})) HERO_ASKS[kind] = fn;
  if (fx.post) HERO_POST[fx.post.kind] = Object.assign({ hero: name }, fx.post);
}
