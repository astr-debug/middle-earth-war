// Логика игровой комнаты на сервере (relay/src/room-logic.js) — без сети, на поддельных игроках
import { test, ok, eq, engine } from './harness.mjs';
import { RoomLogic } from '../../relay/src/room-logic.js';

const A = 'tokAndreyAAAA1',
  B = 'tokLenaBBBBBB2';
function room() {
  const inbox = {};
  const R = new RoomLogic(engine(), (tok, m) => (inbox[tok] = inbox[tok] || []).push(m));
  R.inbox = inbox;
  R.last = tok => (inbox[tok] || []).filter(m => m.t === 'state').pop();
  return R;
}
function started(now = 1000) {
  const R = room();
  R.connect(A);
  R.connect(B);
  R.onMessage(A, { t: 'join', name: 'А', f: 'Гондор' }, now);
  R.onMessage(B, { t: 'join', name: 'Б', f: 'Мордор' }, now);
  R.onMessage(A, { t: 'lobby', op: 'addBot', f: '?', lv: 'easy' }, now);
  R.onMessage(A, { t: 'start' }, now);
  R.broadcast();
  return R;
}

test('комната: создатель — первый вошедший; начать игру может только он', () => {
  const R = room();
  R.connect(A);
  R.connect(B);
  R.onMessage(A, { t: 'join', name: 'А', f: 'Гондор' }, 0);
  R.onMessage(B, { t: 'join', name: 'Б', f: 'Мордор' }, 0);
  eq(R.onMessage(B, { t: 'start', id: 1 }, 0).err, 'Начать игру может только создатель комнаты', 'ответ');
  eq(R.onMessage(A, { t: 'start', id: 2 }, 0).err, null, 'ответ создателю');
  ok(R.G && R.G.phase === 'plan', 'игра не началась');
});
test('комната: занятую фракцию выбрать нельзя, неверный ключ не принимается', () => {
  const R = room();
  R.connect(A);
  R.onMessage(A, { t: 'join', name: 'А', f: 'Гондор' }, 0);
  R.connect(B);
  eq(R.onMessage(B, { t: 'join', f: 'Гондор', id: 1 }, 0).err, 'Эта фракция уже занята', 'ответ');
  ok(!R.connect('bot-подделка'), 'принят ключ бота');
  ok(!R.connect('x'), 'принят короткий ключ');
});
test('комната: ход вне очереди отклоняется, своё «готово» принимается', () => {
  const R = started();
  R.G.phase = 'attack';
  R.G.cur = 0;
  const err = R.onMessage(B, { t: 'cmd', name: 'attackBack', id: 1 }, 2000).err;
  eq(err, 'Сейчас не ваш ход', 'ответ');
  R.G.phase = 'plan';
  R.G.cur = null;
  eq(R.onMessage(B, { t: 'cmd', name: 'act', args: ['plandone'], id: 2 }, 2000).err, null, 'своё «готово»');
  ok(R.G.ready[1], 'готовность не отмечена');
});
test('комната: команда, сломавшаяся в правилах, не портит партию', () => {
  const R = started();
  R.G.battle = { stage: 'kill', att: 0, def: 1, ask: { side: 'a', n: 1 }, res: null }; // испорченный бой — правила упадут
  const before = JSON.stringify(R.G);
  const err = R.onMessage(A, { t: 'cmd', name: 'killAnswer', args: [[0]], id: 1 }, 2000).err;
  eq(err, 'Это действие сейчас недоступно', 'ответ');
  eq(JSON.stringify(R.G), before, 'партия после неудачной команды');
});
test('комната: игроку приходит его вид партии без чужих тайн', () => {
  const R = started();
  const a = R.last(A);
  eq(a.you, 0, 'номер игрока');
  ok(
    a.G.players[1].hand.every(i => i === -1) && a.G.players[1].coins === null,
    'видны чужие карты или монеты'
  );
  ok(a.G.players[1].tok === 'player-1', 'виден чужой ключ');
});
test('комната: партия идёт сама — боты ходят, по таймеру хода решения принимаются', () => {
  const R = started();
  R.onMessage(A, { t: 'cmd', name: 'setTurnSec', args: [1] }, 1000);
  let now = 1000;
  for (let i = 0; i < 400 && R.G.round < 3; i++) R.tick((now += 700));
  ok(R.G.round >= 3, 'партия стоит в раунде ' + R.G.round);
});
test('комната: ход пропавшего игрока пропускается, будильник ставится на нужное время', () => {
  const R = started();
  R.offlineSkipMs = 3000;
  R.onMessage(A, { t: 'cmd', name: 'setTurnSec', args: [0] }, 1000);
  let now = 1000;
  for (let i = 0; i < 50 && R.G.phase === 'plan'; i++) {
    R.onMessage(A, { t: 'cmd', name: 'act', args: ['plandone'] }, now);
    R.disconnect(B);
    R.tick((now += 1000));
  }
  ok(R.G.phase !== 'plan', 'фаза замыслов не закончилась без пропавшего игрока');
  const due = R.tick(now);
  ok(due == null || due > now, 'будильник в прошлом — комната крутилась бы впустую');
});
test('комната: вернувшийся игрок снова на своём месте, чужое место занять нельзя', () => {
  const R = started();
  R.disconnect(A);
  R.connect(A);
  eq(R.playerIndex(A), 0, 'место');
  const C = 'tokThirdCCCCC3';
  R.connect(C);
  eq(
    R.onMessage(C, { t: 'claim', pi: 1, id: 1 }, 0).err,
    'Этот игрок сейчас на связи — занять его место нельзя',
    'ответ'
  );
  R.disconnect(B);
  eq(R.onMessage(C, { t: 'claim', pi: 1, id: 2 }, 0).err, null, 'место пропавшего');
});

test('комната: если людей на связи нет, партия замирает (боты не доигрывают сами)', () => {
  const R = started();
  R.onMessage(A, { t: 'cmd', name: 'setTurnSec', args: [1] }, 1000);
  R.disconnect(A);
  R.disconnect(B);
  const v = R.G.v;
  let now = 1000;
  for (let i = 0; i < 50; i++) eq(R.tick((now += 5000)), null, 'будильник у пустой комнаты');
  eq(R.G.v, v, 'партия менялась без людей');
  R.connect(B);
  ok(R.tick((now += 1000)) != null, 'партия не продолжилась после возвращения игрока');
});

test('комната: после перезапуска сервера партия на части карты не теряет границ', () => {
  const E1 = engine();
  const shire = E1.T('Шир');
  const off = [...E1.ADJ[shire]].slice(0, 2); // выключаем двух соседей Шира
  E1.fns.newGame(['Хоббиты', 'Ангмар'], off);
  // как в сломанной партии: отряд Хоббитов успел зайти на выключенную территорию
  E1.G.units[off[0]] = ['п'];
  E1.G.owner[off[0]] = E1.G.players.findIndex(p => p.f === 'Хоббиты');
  const saved = JSON.stringify(E1.G);
  // новая копия правил — как сервер, который проснулся и загрузил партию из хранилища
  const E2 = engine();
  E2.G = JSON.parse(saved);
  ok(!E2.G.units[off[0]].length && E2.G.owner[off[0]] < 0, 'отряд остался вне карты');
  const hob = E2.G.players.findIndex(p => p.f === 'Хоббиты');
  ok(
    E2.G.units.some((u, t) => E2.G.owner[t] === hob && u.length && !off.includes(t)),
    'отряд не вернулся на карту'
  );
  for (const t of off) {
    ok(E2.fns.isOff(t), 'территория должна быть выключена');
    ok(!E2.ADJ[shire].has(t), 'выключенная территория осталась соседней после загрузки');
  }
});

test('карта вокруг фракций: строится при старте из выпавших (случайных) фракций, столицы связаны', () => {
  const E = engine(),
    F = E.fns;
  F.startLobbyGame({
    players: [
      { tok: 'a', name: 'А', f: '?' },
      { tok: 'b', name: 'Б', f: '?' },
      { tok: 'c', name: 'В', f: 'Гондор' }
    ],
    off: [],
    auto: 2
  });
  const G = E.G,
    homes = G.players.map(p => E.T(E.FACTIONS[p.f].home));
  ok(G.off.length > 0 && G.off.length < E.N, 'карта должна быть частью: выключено ' + G.off.length);
  ok(
    homes.every(h => !F.isOff(h)),
    'столица выключена'
  );
  ok(
    F.homesLinked(homes, t => !F.isOff(t)),
    'столицы не связаны между собой'
  );
});

test('карта вокруг фракций: даже при 0 шагов столицы соединены кратчайшим путём', () => {
  const E = engine(),
    F = E.fns;
  const fs = ['Гондор', 'Линдон', 'Мордор'];
  const off = new Set(F.mapAroundHomes(fs, 0));
  const homes = fs.map(f => E.T(E.FACTIONS[f].home));
  ok(
    F.homesLinked(homes, t => !off.has(t)),
    'столицы не соединены'
  );
  // путь кратчайший: включённых земель не больше, чем сумма расстояний от первой столицы до остальных + 1
  const d = F.bfsDist([homes[0]]);
  ok(E.N - off.size <= d[homes[1]] + d[homes[2]] + 1, 'включено слишком много: ' + (E.N - off.size));
});

test('комната: победа по раундам — создатель включает, все видят, партия начинается с ней', () => {
  const R = room();
  R.connect(A);
  R.connect(B);
  R.onMessage(A, { t: 'join', name: 'А', f: 'Гондор' }, 0);
  R.onMessage(B, { t: 'join', name: 'Б', f: 'Мордор' }, 0);
  R.onMessage(A, { t: 'lobby', op: 'rules', roundWin: true, id: 1 }, 0);
  eq(R.publicLobby(B).roundWin, true, 'второй игрок видит включённую победу по раундам');
  const err = R.onMessage(B, { t: 'lobby', op: 'rules', roundWin: false, id: 2 }, 0).err;
  eq(err, 'Это может только создатель комнаты', 'чужой переключатель');
  R.onMessage(A, { t: 'start', id: 3 }, 0);
  eq(R.G.roundWin, 30, 'в начатой партии');
});
