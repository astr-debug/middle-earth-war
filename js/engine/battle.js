// Бой: подсчёт силы, свойства героев, поддержка, потери и отступление
// ===== Бой со свойствами героев (автоматически) =====
const OTH = s => s==='a'?'d':'a';
function bp(side){ const b=G.battle; return side==='a'?b.att:b.def; }
function cardOf(side){ const c=G.battle.card[side]; return c?HEROES[c.f][c.i]:null; }
function cname(side){ const c=cardOf(side); return c?c[0]:''; }
// Галадриэль: все текстовые свойства карты противника не действуют (документ 20.12); знаки мечей и щитов на карте остаются
function fname(side){ return P(bp(side)).f; }
const T3='Торин III Каменный Шлем';
function effName(side){ const b=G.battle, n=cname(side); return (n===T3&&b.t3&&b.t3[side])||n; }
function galProt(side){ const b=G.battle; return effName(side)==='Галадриэль' && !(b.blocked&&b.blocked[side]) && !b.cancelled; }
function galNote(side,nm){ const b=G.battle; b.galN=b.galN||{}; if(b.galN[nm]) return; b.galN[nm]=1; b.notes.push(`Галадриэль: свойство «${nm}» на ${fname(side)} не действует.`); }
const GAL_HOSTILE=new Set(['Поландо','Мериадок','Гиль-галад','Гилдор','Пенголод','Оин']);
function active(side,name){ const b=G.battle; return effName(side)===name && !b.disabled[side] && !(b.blocked&&b.blocked[side]) && !b.cancelled && !(name!=='Галадриэль'&&galProt(OTH(side))&&!b.disabled[OTH(side)]); }
// Палантир: если свойства двух карт противоречат друг другу, действует только свойство того, кто выше на треке Палантира.
// Знаки мечей и щитов на картах это не затрагивает. Если свойства не противоречат — работают оба.
const CONFLICTS=[
 ['Том Бомбадил',['Карш','Сирен','Гульматар','Саруман']],     // войска не несут потерь ↔ уничтожить/переманить отряд
 ['Грима',['Эрестор','Ундулус','Голос Саурона']],                      // сыграть чужую карту ↔ заменить свою карту
 ['Радагаст',['Гробок','Грима','Мальбет']],            // отменить атаку ↔ свойства атакующего до боя
];
function applyPalantirConflicts(){
  const b=G.battle; b.blocked={}; const na=cname('a'), nd=cname('d'); if(!na||!nd) return;
  const clash=(x,y)=>CONFLICTS.some(([k,list])=>(k===x&&list.includes(y))||(k===y&&list.includes(x)));
  if(!clash(na,nd)) return;
  const lo=palRank('a')<palRank('d')?'d':'a', hi=OTH(lo);
  b.blocked[lo]=true;
  b.notes.push(`Палантир: свойство «${cname(lo)}» не действует — оно противоречит «${cname(hi)}», а ${P(bp(hi)).f} выше на треке Палантира.`);
}
// рука опустела: в руку возвращаются все карты из сброса, кроме последней сыгранной — она остаётся в сбросе
function refillHand(p){ const fro=p.hand.filter(i=>HEROES[p.f]&&HEROES[p.f][i]&&HEROES[p.f][i][0]==='Фродо'); if(p.hand.length>fro.length) return; if(fro.length){ if(!p.discard.length) return; p.hand=[]; refillHand(p); p.hand=p.hand.concat(fro); return; } if(p.discard.length<=1){ p.hand=p.discard; p.discard=[]; return; } const last=p.discard[p.discard.length-1]; p.hand=p.discard.slice(0,-1); p.discard=[last]; }
function sideUnits(side){ const b=G.battle; return side==='a'?b.moving:G.units[b.to]; }
function setSideUnits(side,list){ const b=G.battle; if(side==='a') b.moving=list; else G.units[b.to]=list; }
function palRank(side){ return G.palantir.indexOf(bp(side)); }
function ringRank(pi){ return G.ring.indexOf(pi); }
function aliveCount(){ return G.players.filter(p=>p.alive).length; }

function newBattle(from,to,att,def,moving,ok){
  G.lastFight=G.round;
  const _u0=[att,def].reduce((x,pi)=>x+G.units.reduce((y,L,t)=>y+(G.owner[t]===pi?L.length:0),0),0)+moving.length;
  G.battle={u0:_u0,added:0,from,to,att,def,moving,ok,sup:{},supQ:[],card:{},last:{},disabled:{},cancelled:false,q:[],pending:[],
    salemeUnit:null,drogot:{},gulmatar:{},lostFoot:{a:0,d:0},ring:null,stage:'support',notes:[],coinsUsed:{},golf:{},xsup:{}};
  for(const n of ADJ[to]){ const o=G.orders[n]; if(o&&ORD[o.k].t==='S'&&G.units[n].length) G.battle.supQ.push(n); }
  if(NUM_T>=0&&!ADJ[to].has(NUM_T)&&NUM_T!==to){ const o=G.orders[NUM_T]; if(o&&ORD[o.k].t==='S'&&G.units[NUM_T].length&&(o.p===att||o.p===def)&&inHand(o.p,'Тар-Альдарион')) G.battle.supQ.push(NUM_T); }
  nextSupport();
}
function nextSupport(){
  const b=G.battle;
  if(b.supQ.length){ const n=b.supQ[0]; return gate(G.orders[n].p,`Поддержка из «${D.names[n]}»: кого поддержать в бою за «${D.names[b.to]}»?`); }
  for(const pi of [b.att,b.def]) refillHand(P(pi));
  b.stage='cardA'; gate(b.att,'Бой: выберите карту героя (атака).');
}
function supportChoose(side){ const b=G.battle; const n=b.supQ.shift(); if(side&&G.orders[n]&&!supOK(G.orders[n].p,side)) side=null; if(side) b.sup[n]=side; nextSupport(); }
function takeFromHand(pi,i){ const p=P(pi); const wasLast=p.hand.length===1; p.hand=p.hand.filter(x=>x!==i); return wasLast; }
function pickCard(i){
  const b=G.battle; { const who=b.stage==='cardA'?b.att:b.stage==='cardD'?b.def:b.stage==='repick'?bp(b.repickSide):null; if(who!=null&&evCardBanned(who,i)){ const H=HEROES[P(who).f]; const alt=P(who).hand.filter(j=>!evCardBanned(who,j)).sort((x,y)=>H[x][1]-H[y][1]); if(!alt.length) return; i=alt[0]; } }
  if(b.stage==='cardA'){ b.last.a=takeFromHand(b.att,i); b.card.a={f:P(b.att).f,i,own:b.att}; b.stage='cardD'; return gate(b.def,'Бой: выберите карту героя (оборона).'); }
  if(b.stage==='cardD'){ b.last.d=takeFromHand(b.def,i); b.card.d={f:P(b.def).f,i,own:b.def}; b.notes.push(`Карты: ${cname('a')} против ${cname('d')}.`); startPre(); return; }
  if(b.stage==='repick'){ const side=b.repickSide; b.last[side]=takeFromHand(bp(side),i); b.card[side]={f:P(bp(side)).f,i,own:bp(side)}; b.notes.push(`${P(bp(side)).f} выбирает новую карту: ${cname(side)}.`); b.stage='pre'; b.pending.push(side); runPre(); }
}
// --- свойства до подсчёта (в порядке трека Палантира) ---
function addPrev(side,c,lbl){ const b=G.battle; if(!c) return; b.prev=b.prev||{a:[],d:[]}; b.prev[side].push({f:c.f,i:c.i,lbl}); }
function startPre(){ const b=G.battle; applyPalantirConflicts(); b.stage='pre'; b.pending=['a','d'].sort((x,y)=>palRank(x)-palRank(y));
  const od=G.orders[b.to]; if(b.defAsked==null&&od&&od.p===b.def&&(ORD[od.k].t==='D'||(ORD[od.k].t==='A'&&thrOn(b.def)))){ b.defAsked=true; return ask('d','defuse',`Задействовать в этом бою приказ «${ORD[od.k].label}» на «${D.names[b.to]}»? Если задействуете, после боя он будет снят; если нет — останется на месте.`); }
  runPre(); }
function ask(side,kind,msg,extra){ const b=G.battle; b.stage='choice'; b.ask=Object.assign({side,kind,msg},extra||{}); gate(bp(side),msg); }
function runPre(){
  const b=G.battle;
  while(b.pending.length){
    const s=b.pending.shift(), o=OTH(s), me=bp(s), en=bp(o);
    if(b.disabled[s]||(b.blocked&&b.blocked[s])){ continue; }
    if(cname(s)===T3&&!(b.t3&&s in b.t3)){ return ask(s,'t3','Торин III: выберите карту своей колоды — будет применено только её свойство.',{opts:HEROES[P(me).f].map((c,i)=>i).filter(i=>HEROES[P(me).f][i][0]!==T3)}); }
    const nm=effName(s);
    if(nm==='Галадриэль'){ }
    else if(galProt(o)&&!b.disabled[o]&&nm){ galNote(o,nm); }
    else if(nm==='Грима'){ addPrev(s,b.card[s],'Сыграл Гриму'); addPrev(o,b.card[o],'Забрал Грима'); b.stolen={side:s,card:b.card[o]}; b.card[s]=b.card[o]; b.card[o]=null; b.grimaCard={f:P(me).f,i:HEROES[P(me).f].findIndex(c=>c[0]==='Грима'),own:me}; b.notes.push(`Грима забирает карту ${HEROES[b.stolen.card.f][b.stolen.card.i][0]}.`);
      if(P(en).hand.length){ b.stage='repick'; b.repickSide=o; return gate(en,'Грима забрал вашу карту. Выберите другую карту героя.'); } }
    else if(nm==='Голос Саурона'&&b.card[o]&&!b.voiceDone){ b.voiceDone=true; addPrev(o,b.card[o],'Сброшена Голосом Саурона'); P(en).discard.push(b.card[o].i); b.notes.push(`Голос Саурона сбрасывает карту ${HEROES[b.card[o].f][b.card[o].i][0]}.`); b.card[o]=null;
      if(P(en).hand.length){ b.stage='repick'; b.repickSide=o; return gate(en,'Голос Саурона сбросил вашу карту. Выберите другую карту героя.'); } }
    else if(nm==='Эрестор'&&P(me).hand.length){ return ask(s,'erestor',`Эрестор: противник сыграл «${cname(o)}». Заменить Эрестора другой картой?`); }
    else if(nm==='Ундулус'&&P(me).discard.length){ return ask(s,'undulus','Ундулус: сбросить Ундулуса и сыграть карту из сброса?'); }
    else if(nm==='Мальбет'){ const opts=[]; G.orders.forEach((od,t)=>{ if(od&&od.p===en&&t!==b.from) opts.push(t); }); if(opts.length) return ask(s,'malbeth','Мальбет: снимите один приказ противника.',{opts}); }
    else if(nm==='Радагаст'&&s==='a'&&!b.radaA){ b.radaA=true; if(G.orders[b.to]&&G.orders[b.to].p===b.def) G.orders[b.to]=null; b.notes.push('Радагаст: защитник должен немедленно отступить, его приказ снят, карта героя возвращается на руку.'); }
    else if(nm==='Радагаст'&&s==='d'){ b.cancelled=true; b.notes.push('Радагаст отменяет атаку.'); return finishCancelled(); }
    else if(nm==='Гробок'&&s==='a'){ const opts=[]; for(let t=0;t<N;t++) if(t!==b.to&&G.owner[t]===b.def&&!hasWalls(t)) opts.push(t); if(opts.length) return ask(s,'grobok','Гробок: перенаправить атаку на другую территорию противника (без замка и крепости)?',{opts}); }
    else if((nm==='Мухад'||nm==='Гунбатар'||nm==='Поландо')&&P(me).coins>0&&!b.coinsUsed[s]){ const w={'Мухад':'знак меча','Гунбатар':'знак щита','Поландо':'−1 к силе войск противника'}[nm]; return ask(s,'coins',`${nm}: сколько монет сбросить? За каждую — ${w}. У вас ${P(me).coins}.`); }
    else if(nm==='Гольфимбул'&&sideUnits(s).length&&!b.golf[s]){ return ask(s,'golf','Гольфимбул: уничтожить 1 свой отряд и получить +2 к силе карты и знак меча?'); }
    else if((nm==='Дэнетор'||nm==='Перегрин'||nm==='Дрозд Эребора')&&!b.reqDone&&!active(o,'Галдор')){ b.reqDone=true; const opts=[]; for(let t=0;t<N;t++){ const ow=G.owner[t]; if(!G.units[t].length||t===b.to||t===b.from||b.sup[t]||ow===en||ow<0) continue; if(nm==='Дэнетор'&&ADJ[b.to].has(t)) opts.push(t); if(nm==='Перегрин'&&ow!==me) opts.push(t); if(nm==='Дрозд Эребора'&&ow===me) opts.push(t); } if(opts.length) return ask(s,'supreq',`${nm}: запросите поддержку из территории.`,{opts}); }
    else if(nm==='Салеме'){ const opts=sideUnits(o).map((u,i)=>[u,i]).filter(([u])=>u!=='о'&&UNIT[u].str<=P(me).coins); if(opts.length) return ask(s,'saleme','Салеме: заплатить монеты и забрать силу отряда противника?',{opts}); }
    else if(nm==='Гульматар'&&sideUnits(s).length&&sideUnits(o).length){ return ask(s,'gulmatar','Гульматар: выберите до трёх своих отрядов для жертвы и столько же отрядов противника — они будут уничтожены.'); }
    else if(nm==='Саруман'&&sideUnits(o).some(u=>u!=='о')){ return ask(s,'saruman','Саруман: выберите отряд противника, который перейдёт на вашу сторону (кроме осадных орудий).'); }
    else if(nm==='Карш'&&sideUnits(o).some(u=>u!=='о')){ return ask(s,'karsh','Карш: выберите воина противника, которого уничтожить (кроме осадных орудий).'); }
    else if(nm==='Ори'&&!b.oriDone){ b.oriDone=true; const p=P(me); if(b.last[s]&&p.discard.length){ const n=p.discard.length; p.hand=p.hand.concat(p.discard); p.discard=[]; b.notes.push(`Ори: это была последняя карта — все карты (${n}) возвращаются на руку.`); } else if(p.discard.length) return ask(s,'ori','Ори: верните на руку одну карту из своего сброса.'); }
    else { applyAuto(s); if(b.stage==='choice'&&b.ask) return; }
  }
  b.stage='reveal'; G.gate=null; G.cur=b.att;
}
function applyAuto(s){
  const b=G.battle, o=OTH(s), me=bp(s), en=bp(o), nm=cname(s);
  if(nm==='Сирен'){ const L=sideUnits(o); let bi=-1; L.forEach((u,i)=>{ if(bi<0||UNIT[u].str>UNIT[L[bi]].str) bi=i; }); if(bi>=0){ b.sirenUnit={side:o,idx:bi,u:L[bi],by:s}; b.notes.push(`Сирен: сила отряда противника (${UNIT[L[bi]].name.toLowerCase()}) не учитывается; при победе он будет уничтожен.`); } }
  else if(nm==='Саруман'){ const L=[...sideUnits(o)]; const mine=[...sideUnits(s)]; for(const u of ['э','к','п']){ const i=L.indexOf(u); if(i>=0&&mine.length<CAP&&count(me,u)<UNIT[u].lim){ L.splice(i,1); mine.push(u); setSideUnits(o,L); setSideUnits(s,mine); b.notes.push(`Саруман переманивает отряд: ${UNIT[u].name.toLowerCase()}.`); break; } } }
  else if(nm==='Моргамир'){ const mine=[...sideUnits(s)]; if(mine.length<CAP&&count(me,'п')<UNIT['п'].lim){ mine.push('п'); b.added=(b.added||0)+1; setSideUnits(s,mine); b.notes.push('Моргамир добавляет пеший отряд.'); } }
  else if(nm==='Эовин'){ const mine=[...sideUnits(s)]; let k=0; for(let j=0;j<mine.length&&k<3;j++){ if(mine[j]==='п'&&count(me,'к')+k<UNIT['к'].lim){ mine[j]='к'; k++; } } if(k){ setSideUnits(s,mine); b.notes.push(`Эовин: ${k} пеш${k>1?'их отряда становятся':'ий отряд становится'} всадниками.`); } }
  else if(nm==='Келебримбор'&&!b.celebDone){ b.celebDone=true; const mine=sideUnits(s); const opts=[];
    const can=v=>count(me,v)<UNIT[v].lim;
    if(mine.includes('п')&&can('к')) opts.push(['п','к']);
    if(mine.includes('к')&&can('э')) opts.push(['к','э']);
    if(can('о')) for(const u of ['п','к','э']) if(mine.includes(u)) opts.push([u,'о']);
    if(opts.length) return ask(s,'celeb','Келебримбор: замените один свой отряд на оспариваемой территории',{opts}); }
  else if(nm==='Вульфгар'&&G.owner[b.to]===en&&hasBuildings(b.to)){ G.bld[b.to]={}; b.notes.push('Вульфгар разрушает постройки противника.'); }
  else if(nm==='Тар-Палантир'&&!b.tpDone){ b.tpDone=true; trackUp('palantir',me,1); b.notes.push('Тар-Палантир: +1 деление на треке Палантира.'); }
  else if(nm==='Кастамир'&&G.owner[b.to]===en){ const k=['mine','barracks','fort'].filter(x=>G.bld[b.to][x]).length+(CASTLE.has(b.to)?1:0); if(k){ P(me).coins+=k; b.notes.push(`Кастамир: +${k} монет.`); } }
}
function answer(v){
  const b=G.battle, a=b.ask, s=a.side, o=OTH(s), me=bp(s), en=bp(o);
  b.ask=null; b.stage='pre';
  if(a.kind==='erestor'&&v!=null){ addPrev(s,b.card[s],'Заменён Эрестор'); const p=P(me); p.discard.push(b.card[s].i); p.hand=p.hand.filter(x=>x!==v); b.card[s]={f:p.f,i:v,own:me}; b.notes.push(`Эрестор заменён на ${cname(s)}.`); b.pending.unshift(s); }
  else if(a.kind==='undulus'&&v!=null){ addPrev(s,b.card[s],'Сброшен Ундулус'); const p=P(me); p.discard=p.discard.filter(x=>x!==v); p.discard.push(b.card[s].i); b.card[s]={f:p.f,i:v,own:me}; b.notes.push(`Ундулус: из сброса сыграна карта ${cname(s)}.`); b.pending.unshift(s); }
  else if(a.kind==='t3'){ b.t3=b.t3||{}; if(v!=null&&HEROES[P(me).f][v]){ b.t3[s]=HEROES[P(me).f][v][0]; b.t3i=b.t3i||{}; b.t3i[s]=v; b.notes.push(`Торин III применяет свойство карты «${b.t3[s]}».`); } else b.t3[s]=''; b.pending.unshift(s); }
  else if(a.kind==='celeb'){ const o=v!=null&&a.opts[v]; if(o){ const mine=[...sideUnits(s)]; const j=mine.indexOf(o[0]); if(j>=0&&count(me,o[1])<UNIT[o[1]].lim){ mine[j]=o[1]; setSideUnits(s,mine); b.notes.push(`Келебримбор: ${UNIT[o[0]].name.toLowerCase()} → ${UNIT[o[1]].name.toLowerCase()}.`); } } }
  else if(a.kind==='ori'){ const p=P(me); if(v!=null&&p.discard.includes(v)){ p.discard=p.discard.filter(x=>x!==v); p.hand.push(v); b.notes.push(`Ори возвращает на руку карту «${HEROES[p.f][v][0]}».`); } }
  else if(a.kind==='defuse'){ b.defOff=!v; b.notes.push(v?`${fname('d')} задействует приказ защиты.`:`${fname('d')} не задействует приказ защиты — он сохранится.`); }
  else if(a.kind==='thranduil'&&v!=null){ G.orders[b.to]={p:me,k:v}; b.notes.push(`Трандуил меняет приказ на «${ORD[v].label}».`); }
  else if(a.kind==='malbeth'&&v!=null){ G.orders[v]=null; delete b.sup[v]; b.notes.push(`Мальбет снимает приказ в «${D.names[v]}».`); }
  else if(a.kind==='grobok'&&v!=null){  b.to=v; for(const n of Object.keys(b.sup)) if(!ADJ[v].has(+n)) delete b.sup[n]; b.notes.push(`Гробок перенаправляет атаку на «${D.names[v]}».`); }
  else if(a.kind==='coins'){ const n=Math.max(0,Math.min(P(me).coins,v|0)); P(me).coins-=n; b.coinsUsed[s]=n; if(n) b.notes.push(`${cname(s)}: сброшено ${n} монет.`); }
  else if(a.kind==='golf'&&v!=null){ const L=[...sideUnits(s)]; const u=L.splice(v,1)[0]; setSideUnits(s,L); b.golf[s]=true; b.notes.push(`Гольфимбул жертвует отряд (${UNIT[u].name.toLowerCase()}): +2 к силе карты и меч.`); }
  else if(a.kind==='bilbo'&&v){ trackUp(v,me,1); b.notes.push(`Бильбо: ${P(me).f} поднимается на 1 деление по треку ${{arken:'Аркенстона',palantir:'Палантира',ring:'Кольца'}[v]}.`); }
  else if(a.kind==='supreq'&&v!=null){ const ow=G.owner[v]; if(ow!==me&&teamOf(ow)&&!allied(ow,me)){ b.notes.push(`${P(ow).f} из другой команды — поддержка невозможна.`); }
    else if(ow===me){ b.xsup[v]=s; b.notes.push(`${cname(s)}: поддержка из «${D.names[v]}».`); } else { b.ask={side:s,kind:'consent',t:v,who:ow,msg:`${P(me).f} (${cname(s)}) просит поддержку из «${D.names[v]}». Согласны?`}; b.stage='choice'; return gate(ow,b.ask.msg); } }
  else if(a.kind==='consent'){ if(v){ b.xsup[a.t]=s; b.notes.push(`${P(a.who).f} поддерживает из «${D.names[a.t]}».`); } else b.notes.push(`${P(a.who).f} отказывает в поддержке.`); }
  else if(a.kind==='saleme'&&v!=null){ const u=sideUnits(o)[v]; P(me).coins-=UNIT[u].str; b.salemeUnit={side:s,idx:v,str:UNIT[u].str}; b.notes.push(`Салеме забирает силу отряда: ${UNIT[u].name.toLowerCase()}.`); }
  else if(a.kind==='gulmatar'&&v&&typeof v==='object'){ const A=sideUnits(s), B=sideUnits(o); const own=[...new Set(v.own)].filter(i=>i>=0&&i<A.length).slice(0,3), en=[...new Set(v.en)].filter(i=>i>=0&&i<B.length).slice(0,own.length); const n=Math.min(own.length,en.length);
    if(n){ const ko=own.slice(0,n), ke=en.slice(0,n); const dO=ko.map(i=>UNIT[A[i]].name.toLowerCase()), dE=ke.map(i=>UNIT[B[i]].name.toLowerCase()); setSideUnits(s,A.filter((_,i)=>!ko.includes(i))); setSideUnits(o,B.filter((_,i)=>!ke.includes(i))); b.notes.push(`Гульматар жертвует: ${dO.join(', ')}; уничтожено у противника: ${dE.join(', ')}.`); } }
  else if(a.kind==='gulmatar'){ const n=Math.max(0,Math.min(3,v|0,sideUnits(s).length)); if(n){ setSideUnits(s,killN(sideUnits(s),n)); setSideUnits(o,killN(sideUnits(o),n)); b.notes.push(`Гульматар: пожертвовано ${n}, уничтожено ${n}.`); } }
  else if(a.kind==='saruman'&&v!=null){ const L=[...sideUnits(o)], u=L[v]; if(u&&u!=='о'){ const mine=[...sideUnits(s)];
      if(mine.length<CAP&&count(me,u)<UNIT[u].lim){ L.splice(v,1); mine.push(u); setSideUnits(o,L); setSideUnits(s,mine); b.notes.push(`Саруман переманивает отряд: ${UNIT[u].name.toLowerCase()}.`); }
      else { b.sarUnit={side:s,idx:v,str:UNIT[u].str}; b.notes.push(`Саруман: ${UNIT[u].name.toLowerCase()} сражается за ${fname(s)} в этом бою (лимит отрядов), после боя вернётся к владельцу.`); } } }
  else if(a.kind==='karsh'&&v!=null){ const L=[...sideUnits(o)]; if(L[v]&&L[v]!=='о'){ const u=L.splice(v,1)[0]; setSideUnits(o,L); b.notes.push(`Карш уничтожает отряд: ${UNIT[u].name.toLowerCase()}.`); } }
  else if(a.kind==='alatar'&&v&&v.length){ const set=new Set(v), L=sideUnits(s); const dead=L.filter((_,i)=>set.has(i)); setSideUnits(s,L.filter((_,i)=>!set.has(i))); const g=dead.reduce((x,u)=>x+UNIT[u].str,0); P(me).coins+=g; b.notes.push(`Алатар: уничтожено своих отрядов ${dead.length}, +${g} монет.`); }
  runPre();
}
function finishCancelled(){
  const b=G.battle;
  const back=G.units[b.from].concat(b.moving).slice(0,CAP); G.units[b.from]=back; if(back.length) G.owner[b.from]=b.att;
  const pa=P(b.att); pa.hand.push(b.card.a.i); // атакующий не теряет карту
  discardCard('d',b.card.d);
  for(const pi of [b.att,b.def]) refillHand(P(pi));
  log(b.notes.join(' ')+` Атака ${pa.f} на «${D.names[b.to]}» отменена.`);
  endBattle();
}
// --- подсчёт ---
function calcCore(){
  const b=G.battle; const walls=hasWalls(b.to);
  const res={};
  const supCount={a:0,d:0};
  const noSup={a:active('d','Галдор'), d:active('a','Галдор')};
  for(const [n,side] of Object.entries(b.sup)) if(G.orders[n]&&!noSup[side]) supCount[side]++;
  for(const [n,side] of Object.entries(b.xsup||{})) if(!noSup[side]) supCount[side]++;
  for(const s of ['a','d']){
    const o=OTH(s), me=bp(s), c=cardOf(s), nm=cname(s), on=x=>active(s,x), en=x=>active(o,x);
    const oin=en('Оин')&&o==='d';
    const unitVal=(u,mine,vsW)=>{ const v=u==='о' ? (vsW?4:0) : UNIT[u].str; return (oin&&mine)?Math.max(0,v-1):v; };
    let units=0; sideUnits(s).forEach((u,i)=>{ if(b.sirenUnit&&b.sirenUnit.side===s&&b.sirenUnit.idx===i) return; if(b.salemeUnit&&b.salemeUnit.side===o&&b.salemeUnit.idx===i) return; if(b.sarUnit&&b.sarUnit.side===o&&b.sarUnit.idx===i) return; units+=unitVal(u,true,s==='a'&&walls); });
    if(b.salemeUnit&&b.salemeUnit.side===s) units+=b.salemeUnit.str;
    if(b.sarUnit&&b.sarUnit.side===s) units+=b.sarUnit.str;
    const hfx=[];
    if(supCount[s]>0&&inHand(me,'Гэндальф')){ units+=2; hfx.push('Гэндальф (на руке): +2 к силе войск за поддержку'); }
    if(en('Поландо')) units=Math.max(0,units-(b.coinsUsed[o]||0));
    const ordK = s==='a' ? b.ok : (!b.defOff&&G.orders[b.to]&&G.orders[b.to].p===b.def&&(ORD[G.orders[b.to].k].t==='D'||(ORD[G.orders[b.to].k].t==='A'&&thrOn(b.def))) ? G.orders[b.to].k : null);
    let order = ordK?ORD[ordK].b+evOrdMod(ORD[ordK].t):0; if(on('Имрахиль')||on('Азог')) order*=2;
    let support=0; for(const [n,side] of Object.entries(b.sup)){ if(side!==s||noSup[s]) continue; const od=G.orders[n]; if(!od) continue; let v=0; G.units[n].forEach(u=>v+=unitVal(u,false,s==='a'&&walls)); let ob=ORD[od.k].b+evOrdMod('S'); if(on('Азог')) ob*=2; support+=v+ob; }
    for(const [n,side] of Object.entries(b.xsup||{})){ if(side!==s||noSup[s]) continue; let v=0; G.units[n].forEach(u=>v+=unitVal(u,false,s==='a'&&walls)); const od=G.orders[n]; let ob=(od&&ORD[od.k].t==='S')?ORD[od.k].b+evOrdMod('S'):0; if(on('Азог')) ob*=2; support+=v+ob; }
    let wallsV=0; if(s==='d'){ const home=homeOwner(b.to)===b.def; wallsV = G.units[b.to].length?(walls?3:0):(hasWalls(b.to)?3:(home?1:0)); }
    let card=c?c[1]:0;
    if((on('Хама')||on('Гамлинг'))&&inHand(me,'Теоден')) card+=1;
    if(on('Беорн')&&b.last[s]) card+=2;
    const twin=on('Орофин')?'Румил':on('Румил')?'Орофин':null;
    if(twin&&inDiscard(me,twin)) card+=1;
    if(on('Саурон')) card+= G.players.length-ringRank(me);  // считаются все места трека, и выбывших тоже
    if(on('Бурдур')&&s==='a'&&!(G.orders[b.to]&&ORD[G.orders[b.to].k].t==='D')) card*=2;
    if(on('Дрогот')) card=P(bp(o)).coins;
    if(on('Исильдур')&&ringRank(bp(o))<ringRank(me)) card+=1;
    if(b.golf[s]) card+=2;
    if(on('Древобород')&&s==='a'){ if(walls) card+=3; else card+=(G.bld[b.to].mine?1:0)+(G.bld[b.to].barracks?1:0); }
    if(on('Драр')&&sideUnits(s).includes('о')&&!(s==='a'&&walls)) card+=4;
    if(on('Кирдан')&&s==='d') card+=2;
    if(s==='d'&&inHand(me,'Арвен')&&c){ card+=1; hfx.push('Арвен (на руке): +1 к силе карты при обороне'); }
    if(en('Мериадок')) card=Math.max(0,card-2);
    let extra=0;
    if(on('Нарин')&&s==='a') extra+=1;
    if(on('Мурин')&&s==='d') extra+=1;
    if(on('Траин II')&&s==='a') extra+=2;
    if(on('Двалин')&&inHand(me,'Бифур, Бофур, Бомбур')) extra+=1;
    if(on('Бифур, Бофур, Бомбур')&&inHand(me,'Двалин')) extra+=3;
    if(on('Арведуи')&&G.palantir.indexOf(me)<G.palantir.indexOf(bp(o))) extra+=1;
    if(on('Арафант')&&supCount[s]>0) extra+=2;
    if(on('Рогаш')&&s==='a') extra+=sideUnits(o).length;
    if(on('Кирьятур')) extra+=sideUnits(s).filter(u=>u==='п').length;
    if(en('Тар-Палантир')){ const k=Math.max(0,G.palantir.length-1-G.palantir.indexOf(bp(o))); if(k&&units){ const was=units; units=Math.max(0,units-k); hfx.push(`Тар-Палантир противника: −${was-units} к силе войск`); } }
    if(on('Эльрос Тар-Миньятур')&&s==='d'&&hasWalls(b.to)) wallsV*=2;
    const cav=sideUnits(s).filter(u=>u==='к').length;
    if(on('Теоден')) extra+=cav;
    const ring = b.ring===s?1:0;
    let sw = c&&!b.disabled[s]?c[2]:0, sh = c&&!b.disabled[s]?c[3]:0;
    if(cname(s)===T3&&b.t3i&&b.t3i[s]!=null&&!b.disabled[s]){ const t=HEROES[P(me).f][b.t3i[s]]; sw+=t[2]; sh+=t[3]; }
    if(on('Грор')&&ordK) sw+=Math.max(0,ORD[ordK].b);
    if(on('Фрор')&&ordK) sh+=Math.max(0,ORD[ordK].b);
    if(on('Нарин')&&s==='a') sw+=1;
    if(on('Мурин')&&s==='d') sh+=1;
    if(s==='a'&&inHand(me,'Гилдор')){ sw+=1; hfx.push('Гилдор (на руке): +1 меч при атаке'); }
    if(s==='d'&&inHand(me,'Аранвион')){ sh+=1; hfx.push('Аранвион (на руке): +1 щит при обороне'); }
    if(on('Аранвион')) sh+=1; if(on('Гилдор')) sw+=1;
    if(on('Фили')&&inHand(me,'Кили')) sw+=1;
    if(on('Кили')&&inHand(me,'Фили')) sh+=1;
    if(on('Двалин')&&inDiscard(me,'Бифур, Бофур, Бомбур')) sw+=2;
    if(on('Бифур, Бофур, Бомбур')&&inDiscard(me,'Двалин')) sh+=1;
    if(on('Даин II Железностоп')){ sw+=Math.floor(P(me).discard.length/2); sh+=Math.floor(P(me).hand.length/2); }
    if(on('Боромир')){ if(supCount[s]===0) sw+=2; else sh+=2; }
    if(on('Готмог')){ if(s==='a') sw+=1; else sh+=1; }
    if(on('Шарку')&&s==='a') sw+=1;
    if(on('Ар-Фаразон Золотой')&&s==='a') sw+=3;
    if(on('Элендиль')){ sw+=sideUnits(s).length; sh+=sideUnits(o).length; }
    if(on('Исильдур')) sw+=1;
    if(b.golf[s]) sw+=1;
    if(on('Мухад')) sw+=b.coinsUsed[s]||0;
    if(on('Гунбатар')) sh+=b.coinsUsed[s]||0;
    if(on('Элрохир')&&s==='a') sw+=2;
    if(on('Элладан')&&s==='d') sh+=2;
    if(on('Халдир')){ if(s==='a') sw+=2; else sh+=2; }
    if(on('Эомер')) sw+=cav; if(on('Теодред')) sh+=cav;
    if(twin==='Румил'){ if(inDiscard(me,twin)) sw+=2; else if(inHand(me,twin)) sh+=2; }
    if(twin==='Орофин'){ if(inDiscard(me,twin)) sh+=2; else if(inHand(me,twin)) sw+=2; }
    if(on('Арведуи')) sh+=1;
    if(on('Беорн')&&b.last[s]) sw+=2;
    if(evFacBonus(me)){ extra+=1; hfx.push('Событие: +1 к силе'); }
    res[s]={units,order,walls:wallsV,support,card,extra,ring,sw,sh,hfx};
    res[s].total=units+order+wallsV+support+card+extra+ring;
  }
  for(const s of ['a','d']) if(active(s,'Гиль-галад')&&res[s].card<res[OTH(s)].card){ const d=res[OTH(s)].card-res[s].card; res[s].card+=d; res[s].total+=d; }
  for(const s of ['a','d']) if(active(s,'Король чародей')&&!galProt(OTH(s))){ res[s].sw+=res[OTH(s)].sh; res[OTH(s)].sh=0; }
  return res;
}
// подсчёт силы + понятные пояснения, что дало каждое свойство героя
function battleCalc(){
  const b=G.battle, res=calcCore(); res.fx=[];
  const F={units:'к силе войск',order:'к приказу',walls:'к защите замка',support:'к поддержке',card:'к силе карты',extra:'к силе',sw:'меч',sh:'щит'};
  const word=(k,d)=>{ if(k==='sw'||k==='sh'){ const n=Math.abs(d), w=k==='sw'?(n===1?'меч':n<5?'меча':'мечей'):(n===1?'щит':n<5?'щита':'щитов'); return (d>0?'+':'−')+n+' '+w; } return (d>0?'+':'−')+Math.abs(d)+' '+F[k]; };
  for(const s of ['a','d']){
    const c=cardOf(s); if(!c||!c[4]||b.disabled[s]||b.cancelled) continue;
    b.disabled[s]=true; let alt; try{ alt=calcCore(); } finally { b.disabled[s]=false; }
    const parts=[];
    for(const t of [s,OTH(s)]) for(const k of Object.keys(F)){ const d=res[t][k]-alt[t][k]; if(d) parts.push((t===s?'':'противнику ')+word(k,d)); }
    if(parts.length) res.fx.push(`«${c[0]}» (${P(bp(s)).f}): ${parts.join(', ')}`);
  }
  for(const s of ['a','d']) for(const x of res[s].hfx) res.fx.push(`${x} (${P(bp(s)).f})`);
  return res;
}
function inHand(pi,name){ const p=P(pi); return p.hand.some(i=>HEROES[p.f][i]&&HEROES[p.f][i][0]===name); }
function inDiscard(pi,name){ const p=P(pi); return p.discard.some(i=>HEROES[p.f][i]&&HEROES[p.f][i][0]===name); }
function discardCard(side,c,won){ if(!c) return; const p=P(c.own); if(HEROES[c.f][c.i][0]==='Ори'&&G.battle&&G.battle.oriDone&&!G.battle.disabled[side]){ p.hand.push(c.i); return; } if(won&&HEROES[c.f][c.i][0]==='Назгул пеший'&&!(G.battle&&G.battle.disabled[side])){ p.hand.push(c.i); return; } if(HEROES[c.f][c.i][0]==='Фродо'&&!(G.battle&&G.battle.disabled[side])){ p.hand.push(c.i); return; } p.discard.push(c.i); }
function trackDown(key,pi,steps){ const a=G[key]; let i=a.indexOf(pi); for(let k=0;k<steps&&i>=0&&i<a.length-1&&P(a[i+1]).alive;k++,i++){ [a[i+1],a[i]]=[a[i],a[i+1]]; } }
function trackUp(key,pi,steps){ const a=G[key]; let i=a.indexOf(pi); for(let k=0;k<steps&&i>0;k++,i--){ [a[i-1],a[i]]=[a[i],a[i-1]]; } }
function battleResolve(){
  const b=G.battle, r=battleCalc(); for(const x of r.fx) b.notes.push(x+'.');
  let tieA = ringRank(b.att)<ringRank(b.def);
  if(active('a','Арагорн')) tieA=true; if(active('d','Арагорн')) tieA=false;
  const attWins = b.radaA ? true : (r.a.total>r.d.total || (r.a.total===r.d.total && tieA));
  const W=attWins?'a':'d', L=OTH(W);
  let loss=Math.max(0,r[W].sw-r[L].sh); if(active(L,'Том Бомбадил')||b.radaA) loss=0;
  b.res={attWins,W,L,ta:r.a.total,td:r.d.total,killed:0,lostFoot:0,before:sideUnits(L).length};
  const victims=sideUnits(L);
  loss=Math.min(loss,victims.length);
  if(loss>0){ b.stage='kill'; b.ask={side:L,kind:'kill',n:loss}; return gate(bp(L),`Поражение. Мечи противника: выберите ${loss} своих отряд(а), которые погибнут.`); }
  resolve2();
}
function killAnswer(idx){
  const b=G.battle, L=b.res.L; const list=sideUnits(L); const set=new Set(idx);
  const dead=list.filter((_,i)=>set.has(i)); setSideUnits(L,list.filter((_,i)=>!set.has(i)));
  b.res.killed=dead.length; b.res.lostFoot=dead.filter(u=>u==='п').length; b.res.lost=dead; b.ask=null; resolve2();
}
function resolve2(){
  const b=G.battle, R=b.res, fA=P(b.att).f, fD=P(b.def).f;
  if(R.attWins){
    let surv=G.units[b.to].filter(u=>u!=='о'); surv=sirenKill(surv,'a');
    { const u=taurielPick('d'); if(u&&surv.length<CAP){ surv.push(u); b.added=(b.added||0)+1; R.notes_t='Тауриэль восстанавливает отряд: '+UNIT[u].name.toLowerCase()+'.'; } }
    G.units[b.to]=[];
    R.notes=[`Победа ${fA} в «${D.names[b.to]}» (${R.ta}:${R.td}). ${fD}: потери ${R.killed}.`];
    let dests=retreatOptions(b.to,b.def,b.from);
    if(active('a','Келеборн')&&!galProt('d')){ const f2=far2(b.to,b.def,b.from); if(f2.length){ dests=f2; R.notes.push('Келеборн отбрасывает противника на две территории дальше.'); } }
    G.bld[b.to]={}; G.units[b.to]=b.moving; G.arrived[b.to]=b.moving.length; G.owner[b.to]=b.att; G.orders[b.to]=null;
    if(surv.length&&dests.length){ b.surv=surv; b.stage='retreat'; b.ask={side:'d',kind:'retreat',opts:dests,scatter:active('d','Гришнак')}; return gate(b.def,`Поражение. Куда отступают выжившие (${surv.map(u=>UNIT[u].name.toLowerCase()).join(', ')})?`); }
    if(surv.length) R.notes.push('Отступать некуда — выжившие погибли.');
  } else {
    let surv=b.moving.filter(u=>u!=='о'); surv=sirenKill(surv,'d');
    { const u=taurielPick('a'); if(u){ surv.push(u); b.added=(b.added||0)+1; R.notes_t='Тауриэль восстанавливает отряд: '+UNIT[u].name.toLowerCase()+'.'; } }
    if(active('d','Келеборн')&&!galProt('a')&&surv.length){ const f2=far2(b.to,b.att,-1).filter(t=>t!==b.from); if(f2.length){ R.notes=[`${fD} отбивает атаку на «${D.names[b.to]}» (${R.ta}:${R.td}). ${fA}: потери ${R.killed}. Келеборн отбрасывает противника на две территории дальше.`]; b.surv=surv; b.stage='retreat'; b.ask={side:'a',kind:'retreat',opts:f2,scatter:active('a','Гришнак')}; if(!G.units[b.from].length) leaveOrigin(b.from,b.att); return gate(b.att,'Келеборн отбрасывает ваши войска. Куда отступают выжившие?'); } }
    const back=G.units[b.from].concat(surv); const fit=back.slice(0,CAP); G.units[b.from]=fit; if(fit.length) G.owner[b.from]=b.att; else leaveOrigin(b.from,b.att);
    R.notes=[`${fD} отбивает атаку на «${D.names[b.to]}» (${R.ta}:${R.td}). ${fA}: потери ${R.killed}, войска вернулись в «${D.names[b.from]}».`];
    if(active('a','Келеборн')&&!galProt('d')){ const ds=G.units[b.to].filter(u=>u!=='о'); const dests=retreatOptions(b.to,b.def,b.from); G.units[b.to]=[]; leaveOrigin(b.to,b.def); G.orders[b.to]=null;
      R.notes.push(`Келеборн: ${fD} тоже отступает, «${D.names[b.to]}» остаётся пустой.`);
      if(ds.length&&dests.length){ b.surv=ds; b.stage='retreat'; b.ask={side:'d',kind:'retreat',opts:dests,scatter:active('d','Гришнак')}; return gate(b.def,`Келеборн: ваши войска должны отступить из «${D.names[b.to]}». Куда?`); }
      if(ds.length) R.notes.push('Отступать некуда — войска погибли.'); }
  }
  resolve3();
}
function retreatAnswer(dest,perUnit){
  const b=G.battle, R=b.res; let lost=0; const rp=bp(b.ask&&b.ask.side||'d');
  const place=(u,d)=>{ if(d!=null&&G.units[d].length<CAP){ G.units[d].push(u); G.owner[d]=rp; G.arrived=G.arrived||{}; G.arrived[d]=(G.arrived[d]||0)+1; } else lost++; };
  if(perUnit) b.surv.forEach((u,i)=>place(u,perUnit[i])); else b.surv.forEach(u=>place(u,dest));
  R.notes.push(`Отступление ${P(rp).f}${dest!=null?` в «${D.names[dest]}»`:''}${lost?`, ${lost} отряд(а) не поместились и погибли`:''}.`);
  b.surv=null; b.ask=null; resolve3();
}
function resolve3(){
  const b=G.battle, R=b.res, W=R.W, L=R.L, notes=b.notes.concat(R.notes);
  if(R.attWins&&active('d','Келеборн')&&!galProt('a')){ const mv=G.units[b.to]; G.units[b.to]=[]; G.units[b.from]=G.units[b.from].concat(mv).slice(0,CAP); G.owner[b.from]=b.att; leaveOrigin(b.to,b.def); notes.push('Келеборн: армия победителя тоже отходит, территория остаётся пустой.'); }
  const winP=bp(W), loseP=bp(L);
  if(R.notes_t) notes.push(R.notes_t); if(R.notes_s) notes.push(R.notes_s);
  if(active(W,'Торин II Дубощит')){ trackUp('arken',winP,1); notes.push('Торин II Дубощит: +1 на треке Аркенстона.'); }
  if(active(W,'Назгул на коне')){ trackUp('ring',winP,1); notes.push('Назгул на коне: +1 на треке Кольца.'); }
  if(active(W,'Голлум')){ trackUp('ring',winP,99); notes.push('Голлум: вершина трека Кольца.'); }
  if(active(W,'Дрогот')&&!galProt(OTH(W))){ const n=P(loseP).coins; P(loseP).coins=0; P(winP).coins+=n; notes.push(`Дрогот забирает все монеты противника: ${n}.`); }
  G.players.forEach((p,pi)=>{ if(!p.alive||!p.hand.some(i=>HEROES[p.f][i]&&HEROES[p.f][i][0]==='Суладан')) return; const helped=Object.keys(b.sup).concat(Object.keys(b.xsup||{})).some(n=>G.owner[n]===pi); if(pi===b.att||pi===b.def||helped){ p.coins+=1; notes.push(`Суладан (на руке): ${p.f} +1 монета за участие в сражении.`); } });
  if(active('a','Горкил')){ const n=Math.min(1,P(b.def).coins); if(n){ P(b.def).coins-=n; P(b.att).coins+=n; notes.push('Горкил забирает 1 монету.'); } else notes.push('Горкил: у противника нет монет.'); }
  if(b.stolen){ const sc=b.stolen.card; if(W===b.stolen.side) P(sc.own).discard.push(sc.i); else P(sc.own).hand.push(sc.i); discardCard(b.stolen.side,b.grimaCard,W===b.stolen.side); discardCard(OTH(b.stolen.side),b.card[OTH(b.stolen.side)],W!==b.stolen.side); }
  else if(b.radaA&&b.card.d){ discardCard('a',b.card.a,true); P(b.card.d.own).hand.push(b.card.d.i); }
  else { discardCard('a',b.card.a,W==='a'); discardCard('d',b.card.d,W==='d'); }
  for(const pi of [b.att,b.def]) refillHand(P(pi));
  for(const [n,side] of Object.entries(b.sup)){ if(active(side,'Глоин')) continue; G.orders[n]=null; }
  { const od=G.orders[b.to]; if(!R.attWins&&!b.defOff&&od&&od.p===b.def&&ORD[od.k].t==='D'&&!active('d','Углук')){ G.orders[b.to]=null; notes.push('Приказ защиты использован и снят.'); } }
  if(active('a','Углук')){ if(R.attWins&&G.owner[b.to]===b.att&&G.units[b.to].length){ G.orders[b.to]={p:b.att,k:b.ok}; notes.push(`Углук: приказ переходит в «${D.names[b.to]}».`); } else if(!R.attWins&&G.units[b.from].length&&G.owner[b.from]===b.att){ G.orders[b.from]={p:b.att,k:b.ok}; notes.push('Углук: приказ остаётся.'); } }
  if(b.ring) G.ringUsed=true;
  log(notes.join(' '));
  { const cn=s=>{ const c=b.card[s]; return c&&HEROES[c.f]&&HEROES[c.f][c.i]?HEROES[c.f][c.i][0]:''; };
    G.lastBattle={id:G.round+'-'+G.log.length+'-'+b.to, to:b.to, att:b.att, def:b.def, W, ta:R.ta, td:R.td, lossA:L==='a'?R.killed:0, lossD:L==='d'?R.killed:0, cardA:cn('a'), cardD:cn('d')}; }
  { const u1=[b.att,b.def].reduce((x,pi)=>x+G.units.reduce((y,L,t)=>y+(G.owner[t]===pi?L.length:0),0),0); const dead=Math.max(0,(b.u0||0)+(b.added||0)-u1);
    for(const pi of [b.att,b.def]) if(dead&&P(pi).alive&&inHand(pi,'Алатар')){ P(pi).coins+=dead; log(`Алатар (на руке): ${P(pi).f} +${dead} монет за уничтоженные отряды.`); } }
  b.post=[];
  if(active(W,'Гвайхир')&&G.owner[b.to]===winP&&G.units[b.to].length) b.post.push({side:W,kind:'gwaihir'});
  for(const s of ['a','d']) if(active(s,'Бильбо')) b.post.push({side:s,kind:'bilbo'});
  for(const s of ['a','d']) if(active(s,'Ган-Бури-Ган')) b.post.push({side:s,kind:'ghan'});
  for(const s of ['a','d']) if(active(s,'Пенголод')&&P(bp(OTH(s))).alive) b.post.push({side:s,kind:'pengolod'});
  
  nextPost();
}
function far2(t,pi,exclude){ const ok=n=>G.owner[n]===pi||(G.owner[n]===-1&&!G.units[n].length); const out=new Set(); for(const n of ADJ[t]){ if(n===exclude||!ok(n)) continue; for(const m of ADJ[n]) if(m!==t&&m!==exclude&&!ADJ[t].has(m)&&ok(m)&&G.units[m].length<CAP) out.add(m); } return [...out]; }
function sirenKill(surv,winSide){ const b=G.battle, sr=b.sirenUnit; if(!sr||sr.by!==winSide) return surv; const i=surv.indexOf(sr.u); if(i<0) return surv; surv=surv.slice(); surv.splice(i,1); b.res.notes_s='Сирен уничтожает отряд противника: '+UNIT[sr.u].name.toLowerCase()+'.'; return surv; }
function taurielPick(side){ const b=G.battle, R=b.res; if(!active(side,'Тауриэль')||!R.lost||!R.lost.length) return null; const me=bp(side);
  for(const u of ['э','к','п']) if(u!=='о'&&R.lost.includes(u)&&count(me,u)<UNIT[u].lim) return u; return null; }
function retreatOptions(t,pi,exclude){ return [...ADJ[t]].filter(n=>n!==exclude&&G.units[n].length<CAP&&(G.owner[n]===pi||(G.owner[n]===-1&&!G.units[n].length))); }
function nextPost(){ const b=G.battle; if(b.post&&b.post.length){ const q=b.post[0]; b.stage='post'; b.ask=q; return gate(bp(q.side), q.kind==='elrond'?'Элронд: посмотрите следующее событие.':q.kind==='pengolod'?'Пенголод: опустите противника на 1 деление вниз по любому треку.':q.kind==='gwaihir'?'Гвайхир: можно перенести войска с оспариваемой территории на любую свою территорию.':q.kind==='bilbo'?'Бильбо: продвиньтесь на 1 деление вверх по любому треку.':'Ган-Бури-Ган: можно один раз передвинуть свои отряды на соседнюю свободную или свою территорию.'); } endBattle(); }
function postAnswer(v){
  const b=G.battle, q=b.post.shift(), me=bp(q.side);
  if(q.kind==='gwaihir'&&v!=null&&G.units[v].length+G.units[b.to].length<=CAP){ G.arrived=G.arrived||{}; G.arrived[v]=(G.arrived[v]||0)+G.units[b.to].length; G.units[v]=G.units[v].concat(G.units[b.to]); G.units[b.to]=[]; leaveOrigin(b.to,me); log(`Гвайхир переносит войска в «${D.names[v]}».`); }
  if(q.kind==='pengolod'&&v&&G[v]){ const en=bp(OTH(q.side)); trackDown(v,en,1); log(`Пенголод: ${P(en).f} опускается на 1 деление по треку ${{arken:'Аркенстона',palantir:'Палантира',ring:'Кольца'}[v]}.`); }
  if(q.kind==='elrond'&&v){ elrondBottom(); log(`Элронд: ${P(me).f} убирает следующее событие вниз колоды.`); }
  if(q.kind==='bilbo'&&v){ trackUp(v,me,1); log(`Бильбо: ${P(me).f} поднимается на 1 деление по треку ${{arken:'Аркенстона',palantir:'Палантира',ring:'Кольца'}[v]}.`); }
  if(q.kind==='ghan'&&v){ const [from,to,n0]=v; const free=CAP-G.units[to].length; const n=Math.min(free,G.units[from].length,n0||G.units[from].length); if(n>0){ const mv=G.units[from].splice(G.units[from].length-n,n); G.units[to]=G.units[to].concat(mv); G.owner[to]=me; G.arrived=G.arrived||{}; G.arrived[to]=(G.arrived[to]||0)+n; leaveOrigin(from,me); log(`Ган-Бури-Ган: ${n} отряд(а) перешли в «${D.names[to]}».`); } }
  nextPost();
}
function endBattle(){ const att=G.battle.att; G.battle=null; G.cur=att; checkElims(); if(G.phase==='over') return; afterAttackStep(); }
