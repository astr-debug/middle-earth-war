// ===== Игра Кольца v2 — движок по правилам автора (hot-seat) =====
const D = window.GAMEDATA;
const N = D.names.length;
const ADJ = Array.from({length:N},()=>new Set());
for (const [a,b] of D.adj){ ADJ[a].add(b); ADJ[b].add(a); }
const T = n => D.names.indexOf(n);
const CAP = 3;

// Замки (часть карты): +3 к обороне, доход 1, найм и улучшение
const CASTLE = new Set(['Железные холмы','Эребор','Минас Тирит','Осгилиат','Изенгард','Хельмова Падь','Ривенделл','Чертоги Трандуила','Лотлориэн','Гундабад','Барад-дур','Минас Моргул','Эдорас','Форност','Карн Дум','Харад','Дол Гулдур','Шир'].map(T).filter(t=>t>=0));

const UNIT = { 'п':{name:'Пехота',str:1,lim:7}, 'к':{name:'Кавалерия',str:2,lim:5}, 'э':{name:'Стражи',str:3,lim:1}, 'о':{name:'Осадное орудие',str:0,lim:3} };
function unitStr(u, vsWalls){ return u==='о' ? (vsWalls?4:0) : UNIT[u].str; }

const FACTIONS = {
 'Гномы':        {c:'#c8892b', home:'Железные холмы'},
 'Гондор':       {c:'#ffffff', home:'Минас Тирит'},
 'Изенгард':     {c:'#7d8590', home:'Изенгард'},
 'Имладрис':     {c:'#4c86c9', home:'Ривенделл'},
 'Лихолесье':    {c:'#3f8f3a', home:'Чертоги Трандуила'},
 'Лотлориэн':    {c:'#e6c23a', home:'Лотлориэн'},
 'Мглистые горы':{c:'#7a5a3a', home:'Гундабад'},
 'Мордор':       {c:'#b3261e', home:'Барад-дур'},
 'Рохан':        {c:'#2f6b3a', home:'Эдорас'},
 'Арнор':        {c:'#8fb3d9', home:'Форност'},
 'Ангмар':       {c:'#5b4b8a', home:'Карн Дум'},
 'Люди Востока': {c:'#d26a2a', home:'Харад'},
 'Хоббиты':      {c:'#9bbf4a', home:'Шир'},
};
const TRACK_START = {
 arken:['Гномы','Люди Востока','Рохан','Имладрис','Арнор','Гондор','Лотлориэн','Ангмар','Лихолесье','Изенгард','Мглистые горы','Хоббиты','Мордор'],
 palantir:['Имладрис','Лотлориэн','Лихолесье','Арнор','Гондор','Рохан','Хоббиты','Люди Востока','Гномы','Ангмар','Мглистые горы','Мордор','Изенгард'],
 ring:['Гондор','Рохан','Арнор','Лихолесье','Лотлориэн','Имладрис','Ангмар','Гномы','Люди Востока','Изенгард','Мордор','Мглистые горы','Хоббиты']};
const HIST_ORDER = TRACK_START.arken;

// Карты героев: [имя, сила, мечи, щиты, текст]
const HEROES = {
 'Гномы':[["Торин", 3, 0, 0, "Если вы выиграли это сражение, продвиньтесь на 1 деление вверх по треку Аркенстона"], ["Даин", 2, 0, 0, "Если вы атакуете, получите +1 к силе войск и 1 знак меча"], ["Гимли", 2, 2, 0, ""], ["Бард", 1, 0, 2, ""], ["Глоин", 1, 0, 0, "Все приказы поддержки использованные в этом сражении на вашей стороне не снимаются"], ["Трор", 0, 0, 0, "Удвойте количество ваших монет"], ["Балин", 0, 0, 0, "Сила одного вашего осадного орудия учитывается в этом сражении, даже если оно не на территории с вражеской крепостью или замком"]],
 'Гондор':[["Арагорн", 3, 0, 0, "При равенстве сил вы побеждаете, независимо от положения на треке Кольца"], ["Боромир", 2, 0, 0, "Получите два знака меча, если не получили поддержку в этом сражении, или два знака щита, если получили поддержку"], ["Фарамир", 2, 1, 1, ""], ["Имрахиль", 1, 0, 0, "Удвойте силу своего приказа в этом сражении"], ["Берегонд", 1, 0, 1, ""], ["Дэнетор", 0, 0, 0, "Вы можете запросить поддержку из соседней территории в этом сражении, даже если там нет приказа поддержки"], ["Гэндальф", 0, 0, 0, "Пока карта Гэндальфа у вас на руках, получая поддержку, вы получаете +1 к силе войск"]],
 'Изенгард':[["Лурц", 3, 1, 0, ""], ["Шарку", 2, 0, 0, "При атаке два меча"], ["Углук", 2, 0, 0, "Не снимайте свой приказ после этого сражения. При атаке переместите свой приказ на захваченную территорию"], ["Вульфгар", 1, 0, 0, "Немедленно уничтожьте все постройки противника на оспариваемой территории"], ["Маухур", 1, 0, 1, ""], ["Грима", 0, 0, 0, "Разыграйте карту противника в этом сражении. Затем противник должен выбрать другую карту из своей руки. Если вы проиграли это сражение, верните карту владельцу. Если вы выиграли это сражение, сбросьте ее в сброс противника."], ["Саруман", 0, 0, 0, "Немедленно замените один любой отряд противника на оспариваемой территории своим, не действует на осадные орудия"]],
 'Имладрис':[["Элронд", 3, 0, 0, "После этого сражения посмотрите карту следующего события, вы можете переместить её в самый низ колоды"], ["Гвайхир", 2, 0, 0, "После этого сражения вы можете переместить ваши отряды с оспариваемой территории на любую вашу территорию"], ["Глорфиндел", 2, 1, 1, ""], ["Элладан", 1, 0, 0, "Два знака щита при обороне"], ["Элрохир", 1, 0, 0, "Два знака меча при атаке"], ["Арвен", 0, 0, 0, "В этом сражении ваши войска не могут понести потерь"], ["Эрестор", 0, 0, 0, "Посмотрите карту противника. Затем вы можете заменить свою карту любой другой картой из своей руки, сбросив эту карту"]],
 'Лихолесье':[["Трандуил", 3, 0, 0, "Во время этого сражения вы можете заменить свой приказ на оспариваемой территории любым приказом из руки"], ["Леголас", 2, 2, 0, ""], ["Беорн", 2, 0, 0, "Если это последняя карта на руках, то получите +2 к силе карты и 2 знака меча"], ["Тауриэль", 1, 0, 0, "После боя вы можете восстановить один свой пеший отряд потерянный в этом бою."], ["Сирен", 1, 0, 0, "Немедленно уничтожьте один пеший отряд противника"], ["Галион", 0, 0, 0, "Игнорируйте силу всех приказов участвующих в этом сражении на стороне противника"], ["Радагаст", 0, 0, 0, "Отмените атаку противника. Его войска отступают в исходную территорию без потерь войск и карт, а жетон приказа атаки снимается."]],
 'Лотлориэн':[["Амрот", 3, 0, 3, ""], ["Древобород", 2, 0, 0, "Игнорируйте бонус силы от замков и крепостей противника, но сила ваших осадных орудий равна 0"], ["Халдир", 2, 0, 0, "При атаке 2 знака меча, при обороне 2 знака щита"], ["Румил", 1, 0, 0, "Если карта Орофина у вас на руках, получите два знака щита; если в сбросе — +1 к силе карты и два знака меча"], ["Орофин", 1, 0, 0, "Если карта Румила у вас на руках, получите два знака щита; если в сбросе — +1 к силе карты и два знака меча"], ["Келеборн", 0, 0, 0, "Победив, отбросьте противника на две территории дальше. Проиграв, противник возвращается туда, откуда напал, а вы отступаете"], ["Галадриэль", 0, 0, 0, "Игнорируйте все свойства карты противника, оказывающие влияние на вас, ваши войска, ваши приказы или вашу карту героя."]],
 'Мглистые горы':[["Азог", 3, 0, 0, "Удвойте бонусы всех своих приказов в этом сражении"], ["Болг", 2, 1, 0, ""], ["Бурдур", 2, 0, 0, "При атаке на территорию без приказа защиты противника, сила вашей карты удваивается"], ["Горкил", 1, 0, 0, "Победив в этом сражении заберите монеты противника в размере равному количеству войск противника на оспариваемой территории"], ["Гробок", 1, 0, 0, "Атакуя, можете перенаправить атаку на любую другую территорию противника без замка и крепости. Выбранные карты играют во втором бою"], ["Дрогот", 0, 0, 0, "Сила карты равна числу монет противника, но не больше 5. Победив, заберите все монеты противника"], ["Голлум", 0, 0, 0, "Если вы выиграли это сражение, переместитесь на вершину трека Кольца"]],
 'Мордор':[["Назгул на твари", 3, 3, 0, ""], ["Назгул на коне", 2, 0, 0, "Если вы выиграли это сражение, продвиньтесь на 1 деление вверх по треку Кольца"], ["Назгул пеший", 2, 0, 0, "Если вы выиграли это сражение, эта карта не уходит в сброс, а остаётся на руке"], ["Голос Саурона", 1, 2, 0, ""], ["Готмог", 1, 0, 0, "Один меч при атаке, один щит при обороне"], ["Гришнак", 0, 0, 0, "При поражении ваши войска могут разойтись по разным территориям"], ["Саурон", 0, 0, 0, "За каждое пройденное деление на треке Кольца, включая текущее, вы получите +1 к силе карты"]],
 'Рохан':[["Теоден", 3, 0, 0, "Получите +1 к силе войск за каждый ваш отряд всадников на оспариваемой территории"], ["Эомер", 2, 0, 0, "Вы получаете 1 знак меча за каждый ваш отряд всадников на оспариваемой территории."], ["Теодред", 2, 0, 0, "Вы получаете 1 знак щита за каждый ваш отряд всадников на оспариваемой территории."], ["Хама", 1, 1, 0, "Один знак меча. +1 к силе карты, если карта Теодена у вас на руках"], ["Гамлинг", 1, 0, 1, "Один знак щита. +1 к силе карты, если карта Теодена у вас на руках"], ["Эовин", 0, 0, 0, "Немедленно замените до двух своих пеших отрядов на оспариваемой территории отрядами всадников"], ["Ган-Бури-Ган", 0, 0, 0, "После этого сражения вы можете один раз передвинуть любые свои отряды на соседнюю свободную или вашу территорию"]],
 'Арнор':[["Элендиль", 3, 0, 0, "Вы получаете знаки меча и щита за каждый ваш отряд на оспариваемой территории"], ["Исильдур", 2, 0, 0, "Если противник выше вас на треке Кольца, получите +1 к силе карты и два знака меча"], ["Арведуи", 2, 0, 0, "Если вы выше противника на треке Палантира, получите +1 к силе войск и два знака щита"], ["Аранарт", 1, 2, 2, ""], ["Арафант", 1, 0, 0, "Если вы получили поддержку в этом сражении, получите +2 к силе войск"], ["Ундулус", 0, 0, 0, "Вы можете сбросить карту Ундулуса, чтобы воспользоваться любой картой из вашего сброса в этом сражении"], ["Мальбет", 0, 0, 0, "Немедленно снимите любой жетон приказа противника, кроме жетона приказа, с которого началось это сражение"]],
 'Ангмар':[["Король чародей", 3, 0, 0, "Вы получаете знаки меча равные знакам щита противника и игнорируете их"], ["Моргамир", 2, 0, 0, "Немедленно добавьте один пеший отряд на оспариваемую территорию"], ["Рогаш", 2, 0, 0, "Получите +1 к силе войск за каждый вражеский отряд на оспариваемой территории"], ["Халдар", 1, 1, 0, ""], ["Гольфимбул", 1, 0, 0, "Вы можете уничтожить 1 свой отряд и получить +2 к силе карты и знак меча"], ["Карш", 0, 0, 0, "Немедленно уничтожьте любого воина противника, кроме осадных орудий"], ["Гульматар", 0, 0, 0, "Вы можете уничтожить до трех своих отрядов для уничтожения войск противника, за один пожертвованный свой отряд немедленно уничтожьте один отряд противника на оспариваемой территории."]],
 'Люди Востока':[["Суладан", 3, 0, 0, "Пока карта Суладана у вас на руке, вы получаете 1 монету за каждую победу в сражении, так же учитываются сражения где вы оказали поддержку и ваш союзник одержал победу"], ["Гунбатар", 2, 0, 1, "Один знак щита. Вы можете сбросить монеты: за каждую ещё 1 знак щита"], ["Мухад", 2, 1, 0, "Один знак меча. Вы можете сбросить монеты: за каждую ещё 1 знак меча"], ["Кастамир", 1, 0, 0, "Вы получаете одну монету за каждую постройку на территории противника"], ["Салеме", 1, 0, 0, "Вы можете сбросить монеты равные силе любого отряда противника на оспариваемой территории за это его сила учитывается вам, а не противнику, не действует на осадные орудия"], ["Поландо", 0, 0, 0, "Вы можете сбросить монеты, за каждую сброшенную монету уменьшите силу войск противника на 1"], ["Алатар", 0, 0, 0, "Вы можете уничтожить свои войска на оспариваемой территории и получить золото равное их силе."]],
 'Хоббиты':[["Бандобрас Тук", 3, 1, 0, ""], ["Сэмвайз Гэмджи", 2, 0, 1, ""], ["Фармер Маггот", 2, 0, 0, "Если вы проиграли это сражение, ваши войска могут отступить на одну дополнительную территорию дальше."], ["Мериадок Брендибак", 1, 0, 0, "Уменьшите силу карты противника на 2"], ["Перегрин Тук", 1, 0, 0, "Вы можете запросить поддержку из любой территории другого игрока, даже если на ней нет приказа поддержки."], ["Бильбо Бэггинс", 0, 0, 0, "Если вы выиграли это сражение, займите первое место на любом треке"], ["Фродо Бэггинс", 0, 0, 0, "Пока карта Фродо у вас на руках, ваши карты силой 1 и 2 получают +1 к силе карты"]]
};



// 7 приказов у каждой фракции, по одному каждого вида
const ORD = {
 A1:{t:'A',b:1,label:'Атака +1',ic:'⚔+1'}, A0:{t:'A',b:0,label:'Атака 0',ic:'⚔0'}, Am:{t:'A',b:0,label:'Атака 0',ic:'⚔0'},
 D2:{t:'D',b:2,label:'Защита +2',ic:'🛡+2'}, D1:{t:'D',b:1,label:'Защита +1',ic:'🛡+1'},
 S1:{t:'S',b:1,label:'Поддержка +1',ic:'✚+1'}, S0:{t:'S',b:0,label:'Поддержка 0',ic:'✚0'},
};
const COST = { 'п':1, 'о':1, up:1, mine:1, barracks:1, fort:3 };

// ===== Состояние =====
let G=null; const LS='ringgame_v3';
function lsKey(){ return (typeof NET!=='undefined'&&NET.on)?'ringgame_room_'+NET.room:LS; }
function save(){ try{ localStorage.setItem(lsKey(), JSON.stringify(G)); }catch(e){} }
function load(){ try{ const s=localStorage.getItem(lsKey()); const g=s?JSON.parse(s):null; return g&&g.units&&g.units.length===N?g:null; /* сохранение от другой карты не открываем */ }catch(e){ return null; } }

function newGame(fnames){
  const players=fnames.map(f=>({f, coins:3, hand:HEROES[f].map((_,i)=>i), discard:[], alive:true, home:T(FACTIONS[f].home)}));
  const units=Array(N).fill(null).map(()=>[]), owner=Array(N).fill(-1), bld=Array(N).fill(null).map(()=>({}));
  players.forEach((p,pi)=>{ units[p.home]=['п']; owner[p.home]=pi; });
  const ord=k=>[...players.keys()].sort((a,b)=>TRACK_START[k].indexOf(players[a].f)-TRACK_START[k].indexOf(players[b].f));
  G={players,units,owner,bld,orders:Array(N).fill(null),round:1,phase:'build',arken:ord('arken'),palantir:ord('palantir'),ring:ord('ring'),
     ringUsed:false,idx:0,log:['Игра началась. Раунд 1.'],battle:null,sel:null,winner:null,gate:null,cur:null};
  startPlan();
}

const P=i=>G.players[i]; const fc=i=>FACTIONS[P(i).f].c;
function log(s){ G.log.push(s); if(G.log.length>300) G.log.shift(); }
function teamOf(pi){ const T=G&&G.solo&&G.solo.team; return T?(T[pi]||0):0; }
function allied(a,b){ if(a===b) return true; const t=teamOf(a); return !!t&&t===teamOf(b); }
function teamName(t){ return 'Команда '+t; }
function declareWin(alive){ G.winner=alive[0]; G.phase='over'; G.gate=null; const t=teamOf(alive[0]); if(alive.length>1&&t){ G.winTeam=t; log(`${teamName(t)} (${alive.map(i=>P(i).f).join(', ')}) захватывает Средиземье — победа!`); } else log(`${P(alive[0]).f} захватывает Средиземье — победа!`); }
function alivePlayers(){ return G.arken.filter(pi=>P(pi).alive); }
function hasWalls(t){ return CASTLE.has(t) || !!G.bld[t].fort; }
function canRecruitAt(t){ return hasWalls(t) || !!G.bld[t].barracks; }
function count(pi,u){ let c=0; for(let t=0;t<N;t++) if(G.owner[t]===pi) for(const x of G.units[t]) if(x===u) c++; return c; }
function terrCount(pi){ return G.owner.filter(o=>o===pi).length; }
function hasFort(pi){ for(let t=0;t<N;t++) if(G.owner[t]===pi&&G.bld[t].fort) return true; return false; }
function hasBuildings(t){ const b=G.bld[t]; return !!(b.mine||b.barracks||b.fort); }
function income(pi){ let c=0; for(let t=0;t<N;t++) if(G.owner[t]===pi){ if(G.bld[t].mine) c++; if(CASTLE.has(t)) c++; if(G.bld[t].fort) c++; } if(G.arken[0]===pi) c++; return c; }
function gate(pi,msg){ G.gate={pi,msg}; G.cur=pi; save(); }
function strength(list,vsWalls){ return list.reduce((s,u)=>s+unitStr(u,vsWalls),0); }

// ===== Фаза владычества: доход и строительство =====
function simul(){ return !!(G&&G.online); }
function planEligible(pi){ return P(pi).alive&&G.owner.some((o,t)=>o===pi&&(G.units[t].length||hasBuildings(t))); }
function decUsed(pi){ return (G.dec&&G.dec[pi])||0; }
function startBuild(withIncome){
  G.phase='build'; G.idx=0; G.dec={}; G.ready={}; G.hist={};
  if(withIncome) for(const pi of alivePlayers()){ const inc=income(pi); P(pi).coins+=inc; log(`${P(pi).f}: доход +${inc}.`); }
  if(simul()){ G.cur=null; G.gate=null; return; }
  nextBuilder();
}
function nextBuilder(){
  const list=alivePlayers();
  if(G.idx<list.length){ const pi=list[G.idx]; G.dec=G.dec||{}; G.dec[pi]=0; G.hist={}; return gate(pi,'Владычество: нанимайте войска и стройте постройки. Монет: '+P(pi).coins+', указов: '+decreeLimit(pi)+'.'); }
  startPlan();
}
function decreeLimit(pi){ return 5; }
function buildDone(pi){ if(simul()){ if(pi==null||!P(pi).alive) return; G.ready[pi]=true; G.hist[pi]=[]; log(`${P(pi).f} закончила владычество.`); if(alivePlayers().every(q=>G.ready[q])) startPlan(); return; }
  G.idx++; nextBuilder(); }
function buyAt(t,what,pi){
  if(pi==null) pi=G.cur; const p=P(pi), u=G.units[t], b=G.bld[t];
  if(G.phase!=='build') return 'Сейчас не владычество';
  if(G.ready&&G.ready[pi]) return 'Вы уже закончили владычество';
  if(G.owner[t]!==pi) return 'Это не ваша территория';
  const snap={kind:'buy',t,units:[...u],bld:{...b},owner:G.owner[t],coins:p.coins,dec:decUsed(pi),logLen:G.log.length};
  const pay=c=>{ if(p.coins<c) throw 'Не хватает монет'; p.coins-=c; };
  try{
    if(decUsed(pi)>=decreeLimit(pi)) throw 'Указы на этот ход закончились';
    if(what==='п'||what==='о'){ if(!canRecruitAt(t)) throw 'Нанимать можно только в замке, крепости или где есть казарма'; if(u.length>=CAP) throw 'На территории уже '+CAP+' отряда'; if(count(pi,what)>=UNIT[what].lim) throw 'Лимит: '+UNIT[what].name+' — не больше '+UNIT[what].lim; pay(COST[what]); u.push(what); log(`${p.f}: ${UNIT[what].name.toLowerCase()} в «${D.names[t]}».`); }
    else if(what==='up_к'||what==='up_э'){ if(!canRecruitAt(t)) throw 'Улучшать можно только в замке, крепости или где есть казарма'; const from=what==='up_к'?'п':'к', to=what==='up_к'?'к':'э'; const i=u.indexOf(from); if(i<0) throw 'Нет отряда для улучшения'; if(count(pi,to)>=UNIT[to].lim) throw 'Лимит: '+UNIT[to].name+' — не больше '+UNIT[to].lim; pay(COST.up); u[i]=to; log(`${p.f}: ${UNIT[from].name.toLowerCase()} → ${UNIT[to].name.toLowerCase()} в «${D.names[t]}».`); }
    else if(what==='mine'||what==='barracks'){ if(hasWalls(t)) throw 'В замке и крепости рудник и казарма уже есть'; if(b[what]) throw 'Уже построено'; pay(COST[what]); b[what]=true; log(`${p.f}: ${what==='mine'?'рудник':'казарма'} в «${D.names[t]}».`); }
    else if(what==='fort'){ if(CASTLE.has(t)) throw 'Здесь уже замок'; if(b.fort) throw 'Уже есть крепость'; if(hasFort(pi)) throw 'Крепость у фракции может быть только одна'; pay(COST.fort); b.fort=true; delete b.mine; delete b.barracks; log(`${p.f}: крепость в «${D.names[t]}».`); }
    else if(what.startsWith('disband_')){ const u2=what.slice(8); const i=u.indexOf(u2); if(i<0) throw 'Нет такого отряда'; u.splice(i,1); log(`${p.f} распускает: ${UNIT[u2].name.toLowerCase()} в «${D.names[t]}».`); if(!u.length) leaveOrigin(t,pi); }
    else if(what==='destroyFort'){ if(!b.fort) throw 'Нет крепости'; delete b.fort; log(`${p.f} разрушает свою крепость в «${D.names[t]}».`); }
  }catch(e){ return String(e); }
  G.dec=G.dec||{}; G.dec[pi]=decUsed(pi)+1; snap.line=G.log[G.log.length-1];
  G.hist=G.hist||{}; (G.hist[pi]=G.hist[pi]||[]).push(snap);
  return null;
}

// ===== Фаза замыслов =====
function startPlan(){ G.phase='plan'; G.idx=0; G.orders=Array(N).fill(null); G.ready={}; G.hist={};
  if(simul()){ G.cur=null; G.gate=null; for(const pi of alivePlayers()) if(!planEligible(pi)) G.ready[pi]=true; if(alivePlayers().every(q=>G.ready[q])) revealOrders(); return; }
  nextPlanner(); }
function nextPlanner(){
  const list=alivePlayers();
  while(G.idx<list.length){ const pi=list[G.idx]; if(G.owner.some((o,t)=>o===pi&&(G.units[t].length||hasBuildings(t)))) return gate(pi,'Замыслы: поставьте приказы (у вас 7 приказов, каждый — один раз).'); G.idx++; }
  revealOrders(); }
function revealOrders(){
  G.hist={}; log('Приказы раскрыты.');
  const top=G.palantir.find(pi=>P(pi).alive);
  G.phase='palantir'; gate(top,'Палантир: вы можете заменить один свой приказ любым неиспользованным.');
}
function planDone(pi){ if(simul()){ if(pi==null||!P(pi).alive||G.phase!=='plan') return; G.ready[pi]=true; G.hist[pi]=[]; log(`${P(pi).f} расставила приказы.`); if(alivePlayers().every(q=>G.ready[q])) revealOrders(); return; }
  G.idx++; nextPlanner(); }
function usedOrders(pi){ const s=new Set(); G.orders.forEach(o=>{ if(o&&o.p===pi) s.add(o.k); }); return s; }
function setOrder(t,k,pi,noHist){ if(pi==null) pi=G.cur; if(G.phase==='plan'&&G.ready&&G.ready[pi]) return; const prev=G.orders[t]; if(G.owner[t]!==pi||!(G.units[t].length||hasBuildings(t))) return; if(k&&ORD[k].t!=='D'&&!G.units[t].length) return; if(k&&usedOrders(pi).has(k)&&!(G.orders[t]&&G.orders[t].k===k)) return; G.orders[t]=k?{p:pi,k}:null; if(!noHist&&G.phase==='plan'){ G.hist=G.hist||{}; (G.hist[pi]=G.hist[pi]||[]).push({kind:'order',t,prev}); } }
function palantirDone(){ startAttacks(); }
function canUndo(pi){ return pi!=null&&G&&['plan','build'].includes(G.phase)&&!(G.ready&&G.ready[pi])&&!!(G.hist&&G.hist[pi]&&G.hist[pi].length); }
function undoAct(pi){ if(!canUndo(pi)) return 'Нечего отменять'; const s=G.hist[pi].pop();
  if(s.kind==='order'){ G.orders[s.t]=s.prev; return null; }
  if(s.kind==='buy'){ G.units[s.t]=s.units; G.bld[s.t]=s.bld; G.owner[s.t]=s.owner; P(pi).coins=s.coins; G.dec[pi]=s.dec; const i=G.log.lastIndexOf(s.line); if(i>=0) G.log.splice(i,1); return null; }
  return null; }
// действия игрока: в сетевой игре гость отправляет их хосту, хост применяет
function applyAct(a,args,pi){
  if(a==='order') return setOrder(args[0],args[1],pi)||null;
  if(a==='buy') return buyAt(args[0],args[1],pi);
  if(a==='plandone') return planDone(pi)||null;
  if(a==='builddone') return buildDone(pi)||null;
  if(a==='undo') return undoAct(pi);
  return null; }

// ===== Фаза приказов (атаки) =====
function startAttacks(){ G.phase='attack'; G.arrived={}; G.ringUsed=false; G.idx=0; nextAttacker(); }
function attacksLeft(pi){ return G.orders.some((o,t)=>o&&o.p===pi&&ORD[o.k].t==='A'); }
function nextAttacker(){
  const list=alivePlayers();
  while(G.idx<list.length){ const pi=list[G.idx]; if(attacksLeft(pi)){ G.sel={stage:'from'}; return gate(pi,'Приказы: выполните свои приказы атаки.'); } G.idx++; }
  endRound();
}
function movable(t){ const a=(G.arrived&&G.arrived[t])||0; return Math.max(0,G.units[t].length-a); }
function attackPickFrom(t){ const o=G.orders[t]; if(!o||o.p!==G.cur||ORD[o.k].t!=='A') return; const m=movable(t); G.sel={stage:'to',from:t,k:o.k,take:G.units[t].map((_,i)=>i<m)}; }
function attackPickTo(t){ if(!ADJ[G.sel.from].has(t)) return; if(G.owner[t]>=0&&G.owner[t]!==G.cur&&allied(G.cur,G.owner[t])) return 'Это территория союзника'; G.sel.to=t; G.sel.stage='units'; }
// пустая территория без построек становится ничьей (родовая земля возвращается своей фракции)
function normalizeOwners(){ for(let t=0;t<N;t++){ if(G.owner[t]>=0&&!G.units[t].length) leaveOrigin(t,G.owner[t]); } }
function afterAttackStep(){ normalizeOwners(); if(attacksLeft(G.cur)){ G.sel={stage:'from'}; } else { G.sel=null; G.idx++; nextAttacker(); } }
function attackCancelOrder(){ G.orders[G.sel.from]=null; log(`${P(G.cur).f} снимает приказ атаки в «${D.names[G.sel.from]}».`); afterAttackStep(); }
function homeOwner(t){ const i=G.players.findIndex(p=>p.home===t&&p.alive); return i; }
function leaveOrigin(from,pi){ if(!G.units[from].length){ const h=homeOwner(from); if(h>=0) G.owner[from]=h; else if(hasBuildings(from)) G.owner[from]=pi; else G.owner[from]=-1; if(!G.orders[from]||G.orders[from].p!==G.owner[from]||ORD[G.orders[from].k].t!=='D') G.orders[from]=null; } }
function attackGo(){
  const s=G.sel, from=s.from, to=s.to, pi=G.cur;
  const m=movable(from); s.take=s.take.map((v,i)=>v&&i<m);
  const moving=G.units[from].filter((_,i)=>s.take[i]), staying=G.units[from].filter((_,i)=>!s.take[i]);
  if(G.arrived&&G.arrived[from]) G.arrived[from]=Math.min(G.arrived[from],staying.length);
  if(!moving.length) return 'Выберите хотя бы один отряд';
  const def=G.owner[to];
  if(def>=0&&def!==pi&&allied(pi,def)) return 'Это территория союзника';
  const enemy = def!==-1 && def!==pi && (G.units[to].length || hasBuildings(to) || homeOwner(to)===def);
  if(!enemy){
    const total=(def===pi?G.units[to]:[]).concat(moving);
    if(total.length>CAP) return 'На территории может быть не больше '+CAP+' отрядов';
    G.orders[from]=null; G.units[from]=staying; G.units[to]=total; G.arrived[to]=((def===pi&&G.arrived[to])||0)+moving.length;
    if(def!==-1&&def!==pi) log(`${P(pi).f} занимает «${D.names[to]}».`); else log(`${P(pi).f}: поход «${D.names[from]}» → «${D.names[to]}».`);
    if(def!==pi && G.orders[to]) G.orders[to]=null;
    G.owner[to]=pi; leaveOrigin(from,pi); afterAttackStep(); return null;
  }
  G.orders[from]=null; G.units[from]=staying;
  log(`${P(pi).f} атакует «${D.names[to]}» (${P(def).f}).`);
  newBattle(from,to,pi,def,moving,s.k); return null;
}
function killN(list,k){ list=[...list]; const order=['о','п','к','э']; for(let i=0;i<k&&list.length;i++){ let j=-1; for(const u of order){ j=list.indexOf(u); if(j>=0) break; } list.splice(j,1); } return list; }
function checkElims(){
  G.players.forEach((p,pi)=>{ if(p.alive && terrCount(pi)===0){ p.alive=false; log(`${p.f} выбывает из игры.`); } });
  const alive=G.players.map((p,i)=>i).filter(i=>P(i).alive);
  if(alive.length&&alive.every(i=>allied(i,alive[0]))) declareWin(alive);
}
function surrender(pi){
  if(!G||G.phase==='over'||!P(pi).alive) return 'Сейчас нельзя';
  if(G.battle) return 'Сдаться можно после окончания боя';
  const list=alivePlayers(), pos=list.indexOf(pi), wasCur=G.cur===pi;
  for(let t=0;t<N;t++){ if(G.owner[t]===pi){ G.owner[t]=-1; G.units[t]=[]; G.bld[t]={}; } if(G.orders[t]&&G.orders[t].p===pi) G.orders[t]=null; }
  P(pi).alive=false; P(pi).coins=0; log(`${P(pi).f} сдаётся и выбывает из игры. Её земли становятся ничьими.`);
  const alive=G.players.map((p,i)=>i).filter(i=>P(i).alive);
  if(alive.length&&alive.every(i=>allied(i,alive[0]))){ declareWin(alive); return null; }
  if(['build','plan','attack'].includes(G.phase)){
    if(pos<G.idx) G.idx--;
    else if(pos===G.idx&&wasCur){ G.sel=null; G.gate=null; if(G.phase==='build') nextBuilder(); else if(G.phase==='plan') nextPlanner(); else nextAttacker(); }
  } else if(G.phase==='palantir'&&wasCur){ G.gate=null; palantirDone(); }
  return null;
}
function endRound(){
  G.orders=Array(N).fill(null); normalizeOwners(); checkElims(); if(G.phase==='over') return;
  G.round++; log(`Раунд ${G.round}.`); startBuild(true);
}
