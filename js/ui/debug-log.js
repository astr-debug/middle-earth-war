// Подробный журнал для отладки. Подключается после остальных файлов интерфейса: оборачивает их функции.
// ===== подробный журнал для отладки (для разработчика): все действия, решения, бои, ошибки =====
const DLOG_KEY = 'ring_dlog',
  DLOG_MAX = 6000;
let DLOG = (() => {
  try {
    return JSON.parse(localStorage.getItem(DLOG_KEY) || '[]');
  } catch (e) {
    return [];
  }
})();
let _dlSave = null,
  _dlDepth = 0;
function dlTerr(t) {
  return typeof t === 'number' && t >= 0 && t < N && D.names[t] ? D.names[t] : t;
}
function dlArg(v) {
  try {
    if (v == null) return String(v);
    if (typeof v === 'function') return 'fn';
    const j = JSON.stringify(v);
    return j.length > 160 ? j.slice(0, 160) + '…' : j;
  } catch (e) {
    return '?';
  }
}
function dl(s) {
  try {
    const c = G
      ? `R${G.round || 0} ${G.phase || '-'}${G.cur != null && G.players && G.players[G.cur] ? ' ' + G.players[G.cur].f : ''}${G.battle ? ' бой:' + G.battle.stage : ''}`
      : 'меню';
    const d = new Date();
    DLOG.push(
      `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')} [${c}] ${s}`
    );
    if (DLOG.length > DLOG_MAX) DLOG.splice(0, DLOG.length - DLOG_MAX);
    if (!_dlSave)
      _dlSave = setTimeout(() => {
        _dlSave = null;
        try {
          localStorage.setItem(DLOG_KEY, JSON.stringify(DLOG));
        } catch (e) {
          DLOG.splice(0, Math.floor(DLOG.length / 2));
        }
      }, 800);
  } catch (e) {}
}
const DL_T = {
  setOrder: [0],
  buyAt: [0],
  attackPickFrom: [0],
  attackPickTo: [0],
  clickT: [0],
  mapPickClick: [0],
  retreatAnswer: [0],
  evPickUnit: [0],
  evPick: [0]
};
const DL_FN = [
  'applyAct',
  'newGame',
  'botSetup',
  'startPlan',
  'planDone',
  'setOrder',
  'revealOrders',
  'palantirDone',
  'undoAct',
  'startAttacks',
  'nextAttacker',
  'attackPickFrom',
  'attackPickTo',
  'attackGo',
  'attackCancelOrder',
  'afterAttackStep',
  'newBattle',
  'supportChoose',
  'supportDone',
  'pickCard',
  'answer',
  'battleResolve',
  'killAnswer',
  'retreatAnswer',
  'postAnswer',
  'endBattle',
  'trackUp',
  'trackDown',
  'startBuild',
  'buyAt',
  'buildDone',
  'endRound',
  'startEvents',
  'applyRelic',
  'evPick',
  'evPickUnit',
  'evDone',
  'evArrange',
  'evAuto',
  'skipFor',
  'timeoutAct',
  'surrender',
  'declareWin',
  'checkElims',
  'pauseSet',
  'pauseOff',
  'hostStart',
  'claimPlayer',
  'hostLost',
  'joinRoom',
  'hostRoom',
  'loadFile',
  'resetGame'
];
for (const nm of DL_FN) {
  const f = window[nm];
  if (typeof f !== 'function') continue;
  window[nm] = function (...a) {
    const ti = DL_T[nm] || [];
    const as = a.map((v, i) => (ti.includes(i) ? `«${dlTerr(v)}»` : dlArg(v))).join(', ');
    let extra = '';
    try {
      if (nm === 'attackGo' && G && G.sel)
        extra =
          ' ход: ' +
          dlArg({ из: dlTerr(G.sel.from), в: dlTerr(G.sel.to), отряды: G.sel.take, приказ: G.sel.k });
    } catch (e) {}
    dl(`${'  '.repeat(_dlDepth)}${_dlDepth ? '↳ ' : ''}${nm}(${as})${extra}`);
    const idx = DLOG.length - 1,
      mark = DLOG[idx];
    _dlDepth++;
    let r, err;
    try {
      r = f.apply(this, a);
    } catch (e) {
      err = e;
    } finally {
      _dlDepth--;
    }
    const tail = err
      ? ' ✖ ОШИБКА: ' + ((err && err.message) || err)
      : r != null && r !== '' && typeof r !== 'object'
        ? ' → ' + String(r).slice(0, 120)
        : '';
    if (tail) {
      if (DLOG[idx] === mark) DLOG[idx] += tail;
      else dl(`${nm}${tail}`);
    }
    if (nm === 'endBattle' && G && G.lastBattle)
      dl(
        '  итог боя: ' +
          (() => {
            try {
              return JSON.stringify(G.lastBattle).slice(0, 700);
            } catch (e) {
              return '?';
            }
          })()
      );
    if (nm === 'revealOrders' && G && G.orders)
      dl(
        '  приказы: ' +
          G.orders
            .map((o, t) => (o ? `${dlTerr(t)}=${G.players[o.p].f}:${o.k}` : null))
            .filter(Boolean)
            .join('; ')
      );
    if (err) throw err;
    return r;
  };
}
(function () {
  const L = window.log;
  if (typeof L === 'function')
    window.log = function (s) {
      dl('  '.repeat(_dlDepth) + '• ' + s);
      return L.apply(this, arguments);
    };
})();
addEventListener('error', e =>
  dl(
    '✖ JS-ошибка: ' + (e.message || '') + ' @' + (e.filename || '').split('/').pop() + ':' + (e.lineno || '')
  )
);
addEventListener('unhandledrejection', e => dl('✖ промис: ' + ((e.reason && e.reason.message) || e.reason)));
function dlogText() {
  return (
    `Битва за Средиземье — подробный журнал\n${new Date().toLocaleString('ru-RU')}\nРежим: ${G ? (G.online ? (NET.host ? 'сеть, хост' : 'сеть, гость') : G.solo ? 'с ботами' : 'одно устройство') : 'меню'}\n\n` +
    DLOG.join('\n')
  );
}
function dlogDownload() {
  const b = new Blob([dlogText()], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = 'zhurnal-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.txt';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}
function dlogClear() {
  DLOG = [];
  try {
    localStorage.removeItem(DLOG_KEY);
  } catch (e) {}
  renderHud();
}
let LOGFULL = false;

// ---- пауза: снять её может только тот, кто поставил ----
// --- пауза ---
// Наблюдатель (игра одних ботов) ставит паузу под особым номером WATCHER.
const WATCHER = -1;
function isWatching() {
  return !!(G && G.solo && G.solo.watch && !NET.on);
}
// Кто поставил паузу — для текста
function pauseWho(pi) {
  if (pi === WATCHER) return 'Наблюдатель';
  const p = P(pi);
  return p.f + (p.name ? ' (' + p.name + ')' : '');
}
function pauseSet(pi) {
  if (!G || G.phase === 'over') return 'Игра закончена';
  if (pi == null || (pi !== WATCHER && !P(pi))) return 'Пауза доступна только игрокам';
  if (G.paused) return 'Игра уже на паузе';
  G.paused = { pi, left: G.tdl ? Math.max(0, G.tdl - Date.now()) : null };
  log(`${pauseWho(pi)} поставил игру на паузу.`);
  return null;
}
function pauseOff(pi) {
  if (!G || !G.paused) return null;
  if (pi !== G.paused.pi) return 'Снять паузу может только ' + pauseWho(G.paused.pi);
  const l = G.paused.left;
  G.paused = null;
  if (l != null && G.tkey) G.tdl = Date.now() + l;
  log(`${pauseWho(pi)}: пауза снята.`);
  return null;
}
function pauseMe() {
  if (NET.on) return myIndex();
  if (isWatching()) return WATCHER;
  if (G && G.solo) return G.solo.human;
  return G && G.paused ? G.paused.pi : G && G.cur;
}
function uiPause() {
  const r = NET.on ? doAct('pause', []) : pauseSet(pauseMe());
  if (r) msg = r;
  psTab = null;
  render();
  renderHud();
}
function uiUnpause() {
  const r = NET.on ? doAct('unpause', []) : pauseOff(pauseMe());
  if (r) msg = r;
  render();
  renderHud();
}
function renderPause() {
  let o = document.getElementById('pauseov');
  if (!G || !G.paused) {
    if (o) o.style.display = 'none';
    return;
  }
  if (!o) {
    o = document.createElement('div');
    o.id = 'pauseov';
    document.body.appendChild(o);
  }
  o.style.display = 'flex';
  const pi = G.paused.pi,
    mine = pauseMe() === pi;
  const crest = pi === WATCHER ? '' : `<img src="${crestF(P(pi).f)}" alt="">`;
  const unpause = mine
    ? btn('Снять паузу', 'uiUnpause()', false, 'main')
    : '<span class="pwait">Снять паузу может только тот, кто её поставил</span>';
  o.innerHTML = `<div class="pzb"><div class="pzr">${crest}</div><div class="pzt">Пауза</div><div class="pzs">${esc(pauseWho(pi))} поставил игру на паузу</div><div class="ob">${unpause}</div></div>`;
}
function setTurnSec(v) {
  if (!G) return;
  G.turnSec = +v;
  G.tkey = null;
  G.tdl = null;
  render();
  renderHud();
}
