// Просьбы боту-союзнику в чате: выбрать просьбу, цель и нажать «Попросить».
// Сама просьба — обычное сообщение чата с вложенной просьбой (doAct('chat', [бот, '', просьба])),
// её выполняет движок (js/engine/bots/ask.js).

let BOTASK = { k: 'attack', t: null };

// Можно ли просить игрока to: бот из моей команды
function canAskBot(me, to) {
  return me != null && to >= 0 && to !== me && isBot(to) && allied(me, to) && P(to).alive;
}

// Варианты цели для просьбы k боту bot: [[значение, подпись]]
function botAskTargets(me, bot, k) {
  const near = t => [...ADJ[t]].some(n => G.owner[n] === bot && G.units[n].length);
  const names = list => list.map(t => [t, D.names[t]]).sort((a, b) => a[1].localeCompare(b[1], 'ru'));
  const all = [...Array(N).keys()].filter(t => !isOff(t));
  if (k === 'attack') return names(all.filter(t => !allied(bot, G.owner[t]) && near(t)));
  if (k === 'support') return names(all.filter(t => near(t) && G.owner[t] !== bot));
  if (k === 'defend') return names(all.filter(t => G.owner[t] === bot));
  if (k === 'spare') return G.players.map((p, i) => [i, p.f]).filter(([i]) => P(i).alive && !allied(me, i));
  return [];
}

function botAskHtml(me, bot) {
  if (!canAskBot(me, bot)) return '';
  const kinds = Object.entries(ASK_KINDS)
    .map(([k, n]) => `<option value="${k}"${BOTASK.k === k ? ' selected' : ''}>${esc(n)}</option>`)
    .join('');
  const list = botAskTargets(me, bot, BOTASK.k);
  if (list.length && !list.some(([v]) => v === BOTASK.t)) BOTASK.t = list[0][0];
  const tgt = list.length
    ? `<select onchange="BOTASK.t=+this.value">${list
        .map(([v, n]) => `<option value="${v}"${v === BOTASK.t ? ' selected' : ''}>${esc(n)}</option>`)
        .join('')}</select>`
    : BOTASK.k === 'coins'
      ? ''
      : '<i class="l2n">нет подходящих целей</i>';
  const can = BOTASK.k === 'coins' || list.length;
  return `<select onchange="BOTASK.k=this.value;BOTASK.t=null;renderL2()">${kinds}</select>${tgt}<button ${can ? '' : 'disabled'} onclick="botAskSend()">Попросить</button>`;
}

function botAskSend() {
  const a = { k: BOTASK.k };
  if (BOTASK.k === 'spare') a.f = BOTASK.t;
  else if (BOTASK.k !== 'coins') a.t = BOTASK.t;
  const r = doAct('chat', [L2CHAT_TO, '', a]);
  if (r) msg = r;
  render();
}
