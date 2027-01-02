// =====================================================================
// Логика одной игровой комнаты на сервере.
// Здесь нет ничего от Cloudflare: комната получает сообщения игроков и
// сообщает, что кому отправить. Поэтому её можно проверить тестами в Node.
//
// Сервер — единственный, кто меняет партию. Игрок присылает команду,
// сервер проверяет, что сейчас ход этого игрока, выполняет её по правилам
// и рассылает каждому его вид партии (без чужих секретов, см. view.js).
// =====================================================================
import { viewFor } from './view.js';

export const OFFLINE_SKIP_MS = 60000; // через сколько пропускать ход игрока, который пропал
const BOT_DELAY_MS = { card: 900, build: 800, other: 650 };
const MAX_NAME = 20;

export class RoomLogic {
  // engine — копия правил (makeEngine()); send(tok, msg) — отправить игроку
  constructor(engine, send) {
    this.E = engine;
    this.send = send;
    this.lobby = { players: [], off: [], owner: null };
    this.online = new Set(); // кто сейчас подключён (по ключу tok)
    this.goneAt = {}; // с какого момента игрок не на связи
    this.botDue = 0; // когда боту делать следующий шаг
    this.dirty = false; // партия или лобби изменились — надо сохранить и разослать
    this.offlineSkipMs = OFFLINE_SKIP_MS;
    this.botPace = 1; // во сколько раз растянуть паузы между ходами ботов (в тестах — быстрее)
  }

  // ----- сохранение -----
  snapshot() {
    return { lobby: this.lobby, G: this.E.G };
  }
  restore(s) {
    if (!s) return;
    this.lobby = s.lobby || this.lobby;
    this.E.G = s.G || null;
  }
  get G() {
    return this.E.G;
  }

  // ----- соединения -----
  connect(tok) {
    if (!validTok(tok)) return false;
    this.online.add(tok);
    if (!this.lobby.owner && !this.G) this.lobby.owner = tok;
    this.sendTo(tok);
    this.dirty = true;
    return true;
  }
  disconnect(tok) {
    this.online.delete(tok);
    this.dirty = true;
  }
  playerIndex(tok) {
    return this.G ? this.G.players.findIndex(p => p.tok === tok) : -1;
  }

  // ----- сообщения игроков -----
  // now — текущее время (мс); возвращает ответ на запрос или null
  onMessage(tok, m, now) {
    if (!m || typeof m !== 'object') return null;
    const handler = this.handlers()[m.t];
    if (!handler) return null;
    return handler.call(this, tok, m, now);
  }
  handlers() {
    return {
      join: this.lobbyJoin,
      leave: this.lobbyLeave,
      lobby: this.lobbyEdit,
      start: this.lobbyStart,
      cmd: this.command,
      claim: this.claim
    };
  }

  // ----- лобби -----
  lobbyJoin(tok, m) {
    if (this.G) return this.reply(m, 'Игра уже началась');
    const L = this.lobby;
    const name = String(m.name || 'Игрок').slice(0, MAX_NAME);
    const f = this.factionArg(m.f);
    if (!f) return this.reply(m, 'Нет такой фракции');
    if (f !== '?' && L.players.some(p => p.f === f && p.tok !== tok))
      return this.reply(m, 'Эта фракция уже занята');
    const me = L.players.find(p => p.tok === tok);
    if (me) Object.assign(me, { name, f });
    else if (L.players.length >= this.maxPlayers()) return this.reply(m, 'Комната заполнена');
    else L.players.push({ tok, name, f });
    this.dirty = true;
    return this.reply(m, null);
  }
  lobbyLeave(tok, m) {
    if (this.G) return null;
    this.lobby.players = this.lobby.players.filter(p => p.tok !== tok);
    if (this.lobby.owner === tok) this.lobby.owner = this.lobby.players.find(p => !p.bot)?.tok || null;
    this.dirty = true;
    return this.reply(m, null);
  }
  // Изменения, которые может делать только создатель комнаты
  lobbyEdit(tok, m) {
    if (this.G) return this.reply(m, 'Игра уже началась');
    if (tok !== this.lobby.owner) return this.reply(m, 'Это может только создатель комнаты');
    const L = this.lobby;
    if (m.op === 'addBot') {
      const f = this.factionArg(m.f);
      const lv = this.E.BOT_LV[m.lv] && ['easy', 'normal', 'hard'].includes(m.lv) ? m.lv : 'normal';
      if (!f || (f !== '?' && L.players.some(p => p.f === f))) return this.reply(m, 'Эта фракция уже занята');
      if (L.players.length >= this.maxPlayers()) return this.reply(m, 'Комната заполнена');
      L.players.push({ tok: 'bot-' + randomId(), name: 'Бот, ' + this.E.BOT_LV[lv].name, f, bot: lv });
    } else if (m.op === 'delBot') {
      const p = L.players[m.i | 0];
      if (p && p.bot) L.players.splice(m.i | 0, 1);
    } else if (m.op === 'team') {
      const p = L.players[m.i | 0];
      if (p) p.t = Math.max(0, Math.min(6, m.team | 0));
    } else if (m.op === 'off') {
      L.off = Array.isArray(m.off) ? m.off.map(x => x | 0).filter(x => x >= 0) : [];
      // карта вокруг фракций, когда они станут известны: число шагов или null (обычный выбор)
      L.auto = m.auto == null || m.auto < 0 ? null : Math.min(8, m.auto | 0);
    } else if (m.op === 'rules') {
      L.roundWin = !!m.roundWin; // победа по раундам (после 30 раундов — по территориям, войскам, деньгам)
    } else return this.reply(m, 'Неизвестное действие');
    this.dirty = true;
    return this.reply(m, null);
  }
  lobbyStart(tok, m, now) {
    if (this.G) return this.reply(m, 'Игра уже началась');
    if (tok !== this.lobby.owner) return this.reply(m, 'Начать игру может только создатель комнаты');
    if (this.lobby.players.length < 2) return this.reply(m, 'Нужно минимум 2 игрока');
    this.E.startLobbyGame(JSON.parse(JSON.stringify(this.lobby)));
    this.botDue = now;
    this.dirty = true;
    return this.reply(m, null);
  }

  // ----- ход игрока -----
  command(tok, m, now) {
    if (!this.G) return this.reply(m, 'Игра ещё не началась');
    const pi = this.playerIndex(tok);
    if (pi < 0) return this.reply(m, 'Вы не участник этой партии');
    const before = JSON.stringify(this.G);
    let err;
    try {
      err = this.E.runCommand(pi, String(m.name), Array.isArray(m.args) ? m.args : []);
    } catch (e) {
      this.E.G = JSON.parse(before); // ошибка в правилах не должна портить партию
      err = 'Это действие сейчас недоступно';
      console.error('command', m.name, e);
    }
    if (JSON.stringify(this.G) !== before) this.changed(now);
    return this.reply(m, err);
  }
  // Занять место игрока, который не на связи (зашёл с другого устройства)
  claim(tok, m) {
    if (!this.G) return null;
    const p = this.G.players[m.pi | 0];
    if (!p || p.tok === tok || this.playerIndex(tok) >= 0) return this.reply(m, 'Занять это место нельзя');
    if (isBotTok(p.tok) || this.online.has(p.tok))
      return this.reply(m, 'Этот игрок сейчас на связи — занять его место нельзя');
    this.E.log(`${p.f}${p.name ? ' (' + p.name + ')' : ''} вернулся в игру с другого устройства.`);
    p.tok = tok;
    this.dirty = true;
    return this.reply(m, null);
  }

  // ----- то, что сервер делает сам: боты, таймер хода, пропуск хода -----
  // Вызывается по таймеру; возвращает время следующего вызова (или null)
  tick(now) {
    // в комнате никого нет — партия замирает до возвращения кого-нибудь
    if (this.G && !this.anyHumanOnline()) {
      this.goneAt = {};
      return null;
    }
    // шаги повторяются, пока партия меняется: таймер хода должен увидеть итоговое состояние
    for (let i = 0; i < 20; i++) {
      if (!this.G || this.G.phase === 'over' || this.G.paused) break;
      let moved = false;
      for (const step of [
        () => this.planBots(),
        () => this.botTurn(now),
        () => this.E.turnTimerTick(now),
        () => this.skipOffline(now)
      ])
        if (step()) {
          this.changed(now);
          moved = true;
        }
      if (!moved) break;
    }
    return this.nextDue(now);
  }
  // В фазе замыслов боты ставят приказы сразу
  planBots() {
    const G = this.G;
    if (G.phase !== 'plan' || G.battle || !G.solo) return false;
    let any = false;
    for (const k of Object.keys(G.solo.bots)) {
      const pi = +k;
      if (!G.players[pi].alive || (G.ready && G.ready[pi]) || G.phase !== 'plan') continue;
      if (this.E.botWaitsForMates(pi)) continue; // сначала приказы ставит союзник-человек
      this.E.botPlan(pi);
      if (G.phase === 'plan' && !(G.ready && G.ready[pi])) this.E.planDone(pi);
      any = true;
    }
    return any;
  }
  // Один шаг бота, если сейчас решает бот и пауза между ходами прошла
  botTurn(now) {
    const G = this.G;
    if (!G.solo) return false;
    const before = JSON.stringify(G);
    this.E.botRing();
    if (this.E.botBusy() && now >= this.botDue) {
      this.E.botStep();
      this.botDue = now + this.botDelay();
    }
    if (this.G) this.G.gate = null;
    return JSON.stringify(this.G) !== before;
  }
  botDelay() {
    const b = this.G.battle;
    const ms =
      b && (b.stage === 'cardA' || b.stage === 'cardD')
        ? BOT_DELAY_MS.card
        : this.G.phase === 'build'
          ? BOT_DELAY_MS.build
          : BOT_DELAY_MS.other;
    return ms * this.botPace;
  }
  // Игрок не на связи дольше минуты — его ход пропускается.
  // Ждём только тех, от кого сейчас зависит игра; skipDue — когда истечёт ближайшее ожидание.
  skipOffline(now) {
    const G = this.G,
      E = this.E;
    this.skipDue = null;
    const waiting = this.waitingFor();
    for (const k of Object.keys(this.goneAt)) if (!waiting.includes(+k)) delete this.goneAt[k];
    for (const pi of waiting) {
      if (!this.isGone(pi)) {
        delete this.goneAt[pi];
        continue;
      }
      this.goneAt[pi] = this.goneAt[pi] || now;
      const due = this.goneAt[pi] + this.offlineSkipMs;
      if (now < due) {
        this.skipDue = this.skipDue == null ? due : Math.min(this.skipDue, due);
        continue;
      }
      delete this.goneAt[pi];
      if (G.phase === 'plan' && !G.battle) {
        E.log(`${G.players[pi].f} не на связи больше минуты — ход пропущен.`);
        E.planDone(pi);
      } else E.skipFor(pi);
      G.gate = null;
      return true;
    }
    return false;
  }
  // От кого из людей сейчас зависит игра
  waitingFor() {
    const G = this.G,
      E = this.E;
    if (G.phase === 'plan' && G.ready && !G.battle) return E.alivePlayers().filter(pi => !G.ready[pi]);
    const a = G.battle ? E.decider() : (E.actorNow() ?? E.decider());
    return a == null ? [] : [a];
  }
  // Кто-то из людей в комнате (в том числе выбывший игрок, который досматривает партию)
  anyHumanOnline() {
    return this.online.size > 0;
  }
  isGone(pi) {
    const p = this.G.players[pi];
    return !!p && !isBotTok(p.tok) && !this.online.has(p.tok);
  }
  // Когда комнате снова нужно что-то сделать самой
  nextDue(now) {
    const G = this.G;
    if (!G || G.phase === 'over' || G.paused) return null;
    const due = [];
    if (G.solo && (this.E.botBusy() || (G.phase === 'plan' && !G.battle)))
      due.push(Math.max(this.botDue, now + 50));
    if (G.tdl) due.push(G.tdl + 10);
    if (this.skipDue != null) due.push(this.skipDue + 10);
    return due.length ? Math.min(...due) : null;
  }
  changed(now) {
    if (this.G) {
      this.G.gate = null;
      this.G.v = (this.G.v || 0) + 1;
    }
    // после хода человека бот отвечает не мгновенно, а с короткой паузой
    if (this.G && now != null && this.botDue < now) this.botDue = now + this.botDelay();
    this.dirty = true;
  }

  // ----- что отправить игрокам -----
  // Каждому подключённому игроку — его вид партии (или лобби)
  broadcast() {
    for (const tok of this.online) this.sendTo(tok);
    this.dirty = false;
  }
  sendTo(tok) {
    const on = this.G ? this.G.players.map((p, i) => i).filter(i => this.isOnline(i)) : [];
    if (!this.G) {
      this.send(tok, { t: 'lobby', L: this.publicLobby(tok), owner: tok === this.lobby.owner });
      return;
    }
    const pi = this.playerIndex(tok);
    this.send(tok, { t: 'state', G: viewFor(this.E, pi < 0 ? null : pi), you: pi < 0 ? null : pi, on });
  }
  isOnline(i) {
    const p = this.G.players[i];
    return isBotTok(p.tok) || this.online.has(p.tok);
  }
  // Лобби для игрока: чужие ключи входа скрыты
  publicLobby(tok) {
    const L = this.lobby;
    return {
      off: L.off,
      auto: L.auto == null ? null : L.auto,
      roundWin: !!L.roundWin, // победа по раундам — видна всем, переключатель у создателя
      players: L.players.map((p, i) => ({
        tok: p.tok === tok || p.bot ? p.tok : 'player-' + i,
        name: p.name,
        f: p.f,
        t: p.t || 0,
        bot: p.bot || undefined,
        online: !!p.bot || this.online.has(p.tok)
      }))
    };
  }
  reply(m, err) {
    return m && m.id != null ? { t: 'ack', id: m.id, err: err || null } : err ? { t: 'err', msg: err } : null;
  }
  factionArg(f) {
    return f === '?' || Object.prototype.hasOwnProperty.call(this.E.FACTIONS, f) ? f : null;
  }
  maxPlayers() {
    return Math.min(this.E.MAX_PLAYERS, Object.keys(this.E.FACTIONS).length);
  }
}

function validTok(t) {
  return typeof t === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(t) && !isBotTok(t);
}
function isBotTok(t) {
  return typeof t === 'string' && t.startsWith('bot-');
}
function randomId() {
  return Math.random().toString(36).slice(2, 10);
}
