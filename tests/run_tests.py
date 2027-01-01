#!/usr/bin/env python3
"""Автотесты игры. Запуск: python3 tests/run_tests.py  (нужен playwright с chromium).
Поднимает локальный сервер, открывает страницы в headless-браузере и проверяет правила, ботов, редактор и книгу.
Код выхода 0 — всё в порядке, 1 — есть падения."""
import os, sys, json, threading, http.server, socketserver, functools, time, subprocess, shutil
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QUICK = '--quick' in sys.argv

def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Quiet, directory=ROOT)
    s = socketserver.ThreadingTCPServer(('127.0.0.1', 0), h); s.daemon_threads = True
    s.handle_error = lambda *a: None  # браузер закрыл соединение раньше времени — это не ошибка теста
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, f'http://127.0.0.1:{s.server_address[1]}/'

results = []
def check(name, ok, info=''):
    results.append((name, bool(ok), info)); print(('  ok  ' if ok else ' FAIL ') + name + (('  — ' + str(info)) if info and not ok else ''))

def open_page(br, url, errs):
    pg = br.new_page(viewport={'width': 1300, 'height': 760})
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.route('**/*', lambda r: r.abort() if not r.request.url.startswith('http://127.0.0.1') else r.continue_())
    # сборка только что сменила версию: автообновление не должно перезагружать страницу посреди проверок
    pg.route('**/version.json*', lambda r: r.abort())
    pg.goto(url); pg.wait_for_timeout(900)
    return pg

def game_tests(pg, errs):
    ev = pg.evaluate
    check('страница игры загружается без ошибок', not errs, errs[:2])
    check('основная версия играет в своих комнатах', ev("ROOM_SCOPE==='main'&&!window.TEST_BUILD"))
    ver = json.load(open(os.path.join(ROOT, 'version.json')))['v']
    check('номер сборки на странице совпадает с version.json (иначе страница всё время «обновляется»)',
          ev("BUILD") == ver, (ev("BUILD"), ver))
    check('17 фракций', ev("Object.keys(FACTIONS).length") == 17)
    check('у каждой фракции 7 героев', ev("Object.values(HEROES).every(h=>h.length===7)"))
    check('у каждого героя есть картинка карты', ev("Object.entries(HEROES).every(([f,h])=>h.every(x=>CARDIMG[f+'|'+x[0]]))"))
    check('родовые земли фракций есть на карте', ev("Object.values(FACTIONS).every(f=>T(f.home)>=0)"))
    check('соседства симметричны', ev("ADJ.every((s,t)=>[...s].every(n=>ADJ[n].has(t)))"))
    check('Нуменор: соседи — Минхириат, Серые Гавани, Умбар', sorted(ev("[...ADJ[T('Нуменор')]].map(t=>D.names[t])")) == sorted(['Минхириат', 'Серые Гавани', 'Умбар']))
    missing = ev("""(()=>{ const all=new Set(Object.values(HEROES).flat().map(x=>x[0]));
        const names=Object.keys(HERO_FX).concat(CONFLICTS.flatMap(([k,l])=>[k,...l])); return names.filter(n=>!all.has(n)); })()""")
    check('реестр свойств: все имена героев есть в колодах', not missing, missing)
    check('на треках все фракции', ev("['arken','palantir','ring'].every(k=>Object.keys(FACTIONS).every(f=>TRACK_START_ALL[k].includes(f)))"))
    # доход: крепость золота не даёт
    r = ev("""(()=>{ newGame(['Гондор','Мордор']); const t=[...ADJ[T('Минас Тирит')]].find(x=>G.owner[x]<0&&!CASTLE.has(x)); G.owner[t]=0; G.units[t]=['п'];
       const a=income(0); G.bld[t].fort=true; const b=income(0); G.bld[t].mine=true; const c=income(0); return [a,b,c]; })()""")
    check('крепость не даёт золото, рудник даёт', r[0] == r[1] and r[2] == r[1] + 1, r)
    # колода событий: без повторов до конца колоды
    for n in (2, 4, 7):
        seq = ev("""(n)=>{ newGame(Object.keys(FACTIONS).slice(0,n)); const c0=G.nextEv; const s=[c0.t==='r'?'R'+c0.i:c0.id];
           for(let k=0;k<60;k++){ const c=evDraw(n); s.push(c.t==='r'?'R'+c.i:c.id); } return s; }""", n)
        size = 12 + (3 * (n - 1) if n < 6 else 15)
        check(f'события без повторов ({n} игрока)', len(set(seq[:size])) == size and len(set(seq[size:2 * size])) == size)
    order = ev("""(()=>{ newGame(Object.keys(FACTIONS).slice(0,6)); const o=[]; let c=G.nextEv; for(let k=0;k<40;k++){ if(c.t==='r') o.push(RELICS[c.i].k); c=evDraw(6); } return o; })()""")
    check('карты треков идут по кругу Палантир → Аркенстон → Кольцо', all(order[i] == ['palantir', 'arken', 'ring'][i % 3] for i in range(len(order))), order[:6])
    # карта события на весь экран — только когда выпала, не при смене раунда
    ev_show = ev("""(()=>{ newGame(['Гондор','Мордор']); EV_SEEN=null; G.evN=1; G.relic=null; G.event=EVENTS[0].id; render();
       const w=!!document.getElementById('evfull'); roundSplashEnd(); const a=!!document.getElementById('evfull'); evFullHide(true);
       G.round++; render(); roundSplashEnd(); const b=!!document.getElementById('evfull');
       G.evN++; G.event=EVENTS[1].id; render(); const c=!!document.getElementById('evfull'); evFullHide(true);
       return [w,a,b,c]; })()""")
    check('событие на весь экран: ждёт номер раунда, потом при выпаде — да, при смене раунда — нет, при новой карте — да', ev_show == [False, True, False, True], ev_show)
    watch = ev("""(()=>{ newGame(['Гондор','Мордор']); botSetup({0:'easy',1:'easy'}, null, null, true); EV_SEEN=null; G.evN=1; G.event=EVENTS[0].id; render();
       const a=!!document.getElementById('evfull'); resetGame(); return a; })()""")
    check('событие на весь экран не всплывает в режиме наблюдателя', watch is False, watch)
    # окно настроек не пересоздаётся на каждом ходу
    same = ev("""(()=>{ newGame(['Гондор','Мордор']); psTab='set'; renderHud(); const a=document.querySelector('#pw .pwb');
       render(); render(); const b=document.querySelector('#pw .pwb'); psTab=null; renderHud(); resetGame(); return a===b && !!a; })()""")
    check('окно настроек не дёргается при ходах в фоне', same is True, same)
    # скорость партии наблюдателя: настройка видна только в режиме наблюдателя и меняет паузы ботов
    spd = ev("""(()=>{ newGame(['Гондор','Мордор']); const plain=watchSpeedHtml();
       botSetup({0:'easy',1:'easy'}, null, null, true); setWatchSpeed(4); const html=watchSpeedHtml();
       const r=[plain==='', html.includes('×5') && html.includes('selected>×4'), watchSpeed()===4];
       localStorage.removeItem('ring_wspd'); resetGame(); return r; })()""")
    check('наблюдатель: скорость партии от ×1 до ×20', spd == [True, True, True], spd)
    # быстрый просмотр: эффекты выключаются сами, экран обновляется пачками, партия идёт
    fast = ev("""async ()=>{ newGame(['Гондор','Мордор','Рохан']); botSetup({0:'easy',1:'easy',2:'easy'}, null, null, true);
       localStorage.setItem('ring_wspd','20'); let renders=0; const r0=render; render=function(){renders++; return r0.apply(this, arguments)};
       const v0=G.v||0, log0=G.log.length; r0(); await new Promise(r=>setTimeout(r,2500));
       const fx=document.body.classList.contains('fastfx'), steps=G.log.length-log0; render=r0;
       localStorage.removeItem('ring_wspd'); resetGame(); return {fx, steps, renders, gone:!document.body.classList.contains('fastfx')}; }""")
    check('наблюдатель ×20: эффекты выключены, ходов больше, чем перерисовок', fast['fx'] and fast['gone'] and fast['steps'] > 20 and fast['renders'] < fast['steps'], fast)
    # окна журнала и игроков: пока боты ходят, кнопки остаются теми же элементами (их можно нажать)
    keep = ev("""(()=>{ newGame(['Гондор','Мордор','Рохан']); botSetup({0:'easy',1:'easy',2:'easy'}, null, null, true);
       const r={}; for (const tab of ['log','players','set']) { psTab=tab; renderHud(); const btns=[...document.querySelectorAll('#pw button')];
         for (let n=0;n<30;n++) botStep(); render(); renderHud();
         r[tab]=btns.length>0 && btns.every(b=>document.body.contains(b)); psTab=null; renderHud(); }
       resetGame(); return r; })()""")
    check('окна журнала, игроков и настроек: кнопки не пересоздаются при ходах ботов', keep == {'log': True, 'players': True, 'set': True}, keep)
    # кнопка «Настройки» не пересоздаётся на ходу, Escape открывает и закрывает настройки
    esc_ = ev("""(()=>{ newGame(['Гондор','Мордор']); render(); const b1=document.querySelector('#l2left .l2set');
       render(); render(); const b2=document.querySelector('#l2left .l2set');
       document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); const open=psTab==='set';
       document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); const closed=psTab===null;
       resetGame(); return [!!b1 && b1===b2, open, closed]; })()""")
    check('кнопка настроек не пересоздаётся, Escape открывает и закрывает настройки', esc_ == [True, True, True], esc_)
    # наблюдатель может закончить партию из настроек
    endw = ev("""(()=>{ newGame(['Гондор','Мордор']); botSetup({0:'easy',1:'easy'}, null, null, true); psTab='set'; renderHud();
       const has=[...document.querySelectorAll('#pw button')].some(b=>b.textContent==='Закончить игру'); askEndWatch(); askAns(true);
       return [has, !G]; })()""")
    check('наблюдатель: «Закончить игру» в настройках останавливает и убирает партию', endw == [True, True], endw)
    # наблюдатель видит золото всех фракций
    gold = ev("""(()=>{ newGame(['Гондор','Мордор']); botSetup({0:'easy',1:'easy'}, null, null, true); G.players[1].coins=7; psTab='players'; renderHud();
       const t=document.getElementById('pw').innerText; psTab=null; renderHud(); resetGame(); return t.includes('7') && !t.includes('?'); })()""")
    check('наблюдатель видит, у кого сколько золота', gold is True, gold)
    # команды видны на панели игроков
    tms = ev("""(()=>{ newGame(['Гондор','Рохан','Мордор','Харадрим']); botSetup({0:'easy',1:'easy',2:'easy',3:'easy'}, null, [1,1,2,2], true); render();
       const g=[...document.querySelectorAll('#l2right .crs .tm')].map(e=>e.querySelectorAll('img').length); resetGame(); return g; })()""")
    check('команды видны на панели «Игроки»', tms == [2, 2], tms)
    # карта «вокруг фракций» для случайных фракций в игре с ботами
    am = ev("""(()=>{ MSEL.steps=2; mselAuto(); BS.watch=true; BS.me={f:'?',t:0,lv:'easy'}; BS.bots=[{lv:'easy',f:'?',t:0},{lv:'easy',f:'?',t:0}]; startBot();
       const homes=G.players.map(p=>homeT(p.f)); const r=[G.off.length>0, homes.every(h=>!isOff(h)), /вокруг фракций/.test(mapRowHtml('bots'))];
       BS.watch=false; MSEL.auto=null; mselSave(); resetGame(); return r; })()""")
    check('случайные фракции: карта вокруг выпавших фракций строится при старте', am == [True, True, True], am)
    # морские пути Нуменора на карте: видны, если обе территории в партии
    sea = ev("""(()=>{ newGame(['Нуменор','Линдон']); render(); const all=document.querySelectorAll('#sea .searoute').length;
       resetGame(); newGame(['Нуменор','Линдон'], [T('Умбар')]); render(); const less=document.querySelectorAll('#sea .searoute').length;
       resetGame(); return [all, less]; })()""")
    check('морские пути Нуменора: три пути, выключенная гавань прячет свой', sea == [3, 2], sea)
    # номер раунда на весь экран в начале замыслов; подсказка к треку при наведении
    rs = ev("""(()=>{ newGame(['Гондор','Мордор']); setRoundWin(true); render(); const el=document.getElementById('rsplash');
       const r=[!!el && el.classList.contains('on'), el ? el.textContent : ''];
       showTrackTip('palantir', document.body); const tip=document.getElementById('trktip').textContent; hideTrackTip(); resetGame(); return [r[0], r[1], tip]; })()""")
    check('раунд на весь экран и подсказка к треку', rs[0] and 'Раунд 1' in rs[1] and 'из 30' in rs[1] and 'последним' in rs[2], rs)
    # просьбы боту-союзнику из чата
    ask = ev("""(()=>{ newGame(['Гондор','Рохан','Мордор','Харадрим']); botSetup({1:'normal',2:'normal',3:'normal'},0,[1,1,2,2]);
       const ally=botAskHtml(0,1), foe=botAskHtml(0,2); L2CHAT_TO=1; BOTASK={k:'coins',t:null}; botAskSend();
       const r=[ally.includes('Попросить'), foe==='', G.chat.some(m=>m.p===0&&m.to===1&&m.tx==='Копи монеты'), G.chat.some(m=>m.p===1&&m.to===0&&m.tx.startsWith('Хорошо'))];
       L2CHAT_TO=-1; resetGame(); return r; })()""")
    check('чат: просьбы можно отправить только боту-союзнику, бот отвечает', ask == [True, True, True, True], ask)
    # случайная фракция
    rr = ev("resolveRandom(['?','?','Гондор'],[])")
    check('случайная фракция: без повторов', len(set(rr)) == 3 and '?' not in rr and rr[2] == 'Гондор', rr)
    # партии ботов всех уровней
    games = 1 if QUICK else 2  # полные партии ботов в движке проверяют эталонные партии (tests/engine), здесь — что страница не падает
    for g in range(games):
        e0 = len(errs)
        r = ev("""(g)=>{ const F=Object.keys(FACTIONS); const pick=[]; const pool=[...F]; for(let i=0;i<5;i++) pick.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
           newGame(pick); const lv=['easy','normal','hard']; const bots={}; pick.forEach((_,i)=>bots[i]=lv[(i+g)%3]); botSetup(bots,99,null);
           let n=0; while(G.phase!=='over'&&G.round<=10&&n<60000){ botStep(); n++; } return {round:G.round,n,phase:G.phase}; }""", g)
        check(f'партия ботов #{g + 1} доходит до 10-го раунда', (r['round'] > 10 or r['phase'] == 'over') and len(errs) == e0, (r, errs[e0:e0 + 2]))
    # режим наблюдателя: играют 6 ботов, человек только смотрит
    e0 = len(errs)
    r = ev("""()=>{ MSEL.off=new Set(); BS.watch=true; BS.me={f:'?',t:0,lv:'easy'};
       BS.bots=[1,2,3,4,5].map(()=>({lv:'easy',f:'?',t:0})); startBot();
       const allBots=G.players.every((_,i)=>isBot(i));
       uiPause(); const pausedBy=G.paused&&G.paused.pi; const shown=document.getElementById('pauseov').style.display; uiUnpause();
       let n=0; while(G.phase!=='over'&&G.round<=3&&n<30000){ botStep(); if(n%200===0) render(); n++; }
       const res={players:G.players.length,allBots,human:G.solo.human,pausedBy,shown,unpaused:!G.paused,round:G.round,phase:G.phase};
       BS.watch=false; resetGame(); return res; }""")
    check('наблюдатель: 6 ботов играют без человека', r['players'] == 6 and r['allBots'] and r['human'] is None
          and (r['round'] > 3 or r['phase'] == 'over') and len(errs) == e0, (r, errs[e0:e0 + 2]))
    check('наблюдатель может поставить и снять паузу', r['pausedBy'] == -1 and r['shown'] == 'flex' and r['unpaused'], r)
    # «Показывать бои между ботами» выключено — окно боя двух ботов не появляется
    r = ev("""()=>{ const F=Object.keys(FACTIONS).slice(0,4); newGame(F); const bots={}; F.forEach((_,i)=>bots[i]='easy'); botSetup(bots,99,null);
       const seen={on:false, off:false}; let n=0;
       while(n<40000 && !(seen.on&&seen.off) && G.phase!=='over'){ botStep(); n++;
         if(G.battle && G.phase==='attack'){ localStorage.setItem('ring_skipbb','1'); render();
           if(document.getElementById('battle').style.display==='flex') return {bad:'показано при выключенном'};
           seen.on=true; localStorage.setItem('ring_skipbb','0'); render();
           if(document.getElementById('battle').style.display==='flex') seen.off=true; } }
       localStorage.removeItem('ring_skipbb'); resetGame(); return seen; }""")
    check('бои ботов: при «не показывать» окна боя нет, при «показывать» — есть', r == {'on': True, 'off': True}, r)
    # автообновление: сохранение вида
    ev("newGame(['Гондор','Мордор']); save(); render(); s=3; tx=-2000; ty=-1500; clamp(); applyCam(); uiSnap();")
    pg.reload(); pg.wait_for_timeout(1500)
    check('после обновления страницы камера на том же месте', ev("[s,tx,ty]") == [3, -2000, -1500])

def editor_tests(br, base):
    errs = []; pg = open_page(br, base + 'redaktor.html', errs)
    check('редактор карты загружается', not errs and pg.evaluate("S.terr.length") >= 100, errs[:2])
    # морские пути в редакторе карты: видны, точку можно утащить мышью, путь попадает в файл карты
    sea = pg.evaluate("""(()=>{ help(false); setMode('sea'); seaSelect(0); view={x:0,y:1300,w:3400,h:2700}; setVB(); renderAll();
       const c=document.querySelector('#gS .seapt[data-pt="1"]').getBoundingClientRect();
       return [document.querySelectorAll('#gS .searoute').length, c.x+c.width/2, c.y+c.height/2, S.sea[0].path[1].join()]; })()""")
    pg.mouse.move(sea[1], sea[2]); pg.mouse.down(); pg.mouse.move(sea[1] + 40, sea[2] + 30, steps=5); pg.mouse.up()
    out = pg.evaluate("(()=>{ const r=exportData().seaRoutes; return [r.length, r[0].a, r[0].b, r[0].path[1].join(), r[0].ends[1].ship]; })()")
    check('редактор: морские пути видны, точку можно утащить, путь уходит в файл карты',
          sea[0] == 3 and out[:3] == [3, 'Нуменор', 'Серые Гавани'] and out[3] != sea[3] and out[4] == 'ship_elf', (sea, out))
    pg.evaluate("undo(); setMode('sel')")
    pg.evaluate("localStorage.removeItem('ring_hero_edits')"); pg.click('#hswitch'); pg.wait_for_timeout(2500)
    ok = pg.evaluate("!!HED.base&&Object.keys(HED.base).length===17")
    check('редактор героев загружает данные игры', ok and not errs, errs[:2])
    html = pg.evaluate("cstage('Нуменор',0,1,false)")
    check('редактор рисует карту героя', 'Эльрос' in html)
    # треки: перетаскивание мышью и пальцем, отдельное скачивание, возврат к картам
    pg.evaluate("HED.f='Гондор';hedRender();HED.f='__trk';hedRender()")
    def row_box(k, i):
        return pg.evaluate(f"(()=>{{const b=document.querySelector('#hedG .r[data-k=\"{k}\"][data-i=\"{i}\"] span').getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]}})()")
    before = pg.evaluate("trkGet().ring.slice()")
    x0, y0 = row_box('ring', 0); x3, y3 = row_box('ring', 3)
    pg.mouse.move(x0, y0); pg.mouse.down(); pg.mouse.move(x0, y0 + 10, steps=2); pg.mouse.move(x3, y3 + 6, steps=8); pg.mouse.up()
    after = pg.evaluate("trkGet().ring.slice()")
    check('треки: фракцию можно перетащить мышью', after[3] == before[0] and after[:3] == before[1:4], (before[:4], after[:4]))
    moved = pg.evaluate("""async () => {
      const row = i => document.querySelector('#hedG .r[data-k="arken"][data-i="'+i+'"] span');
      const pt = (el, dy) => { const b = el.getBoundingClientRect(); return {x: b.x + b.width / 2, y: b.y + b.height / 2 + (dy || 0)}; };
      const fire = (type, el, p) => { const t = new Touch({identifier: 1, target: el, clientX: p.x, clientY: p.y});
        el.dispatchEvent(new TouchEvent(type, {bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [t], changedTouches: [t]})); };
      const was = trkGet().arken.slice(), a = row(4), p0 = pt(a), p1 = pt(row(1), -6);
      fire('touchstart', a, p0); await new Promise(r => setTimeout(r, 300));
      fire('touchmove', a, {x: p0.x, y: (p0.y + p1.y) / 2}); fire('touchmove', a, p1); fire('touchend', a, p1);
      return [was, trkGet().arken.slice()]; }""")
    check('треки: фракцию можно перетащить пальцем', moved[1][1] == moved[0][4], [m[:5] for m in moved])
    quick = pg.evaluate("""() => { const was = trkGet().palantir.slice(), a = document.querySelector('#hedG .r[data-k="palantir"][data-i="2"] span');
      const b = a.getBoundingClientRect(), t = (y) => new Touch({identifier: 2, target: a, clientX: b.x + 5, clientY: y});
      a.dispatchEvent(new TouchEvent('touchstart', {bubbles: true, touches: [t(b.y + 5)], changedTouches: [t(b.y + 5)]}));
      a.dispatchEvent(new TouchEvent('touchmove', {bubbles: true, cancelable: true, touches: [t(b.y + 80)], changedTouches: [t(b.y + 80)]}));
      a.dispatchEvent(new TouchEvent('touchend', {bubbles: true, touches: [], changedTouches: [t(b.y + 80)]}));
      return trkGet().palantir.join() === was.join(); }""")
    check('треки: быстрое движение пальцем — прокрутка, порядок не меняется', quick)
    with pg.expect_download() as dl:
        pg.click('text=Скачать расположение треков')
    d = json.loads(open(dl.value.path()).read())
    check('треки скачиваются отдельным файлом', dl.value.suggested_filename.startswith('treki-') and d['type'] == 'heroes'
          and d['changes'] == [] and d['tracks']['ring'] == after, dl.value.suggested_filename)
    pg.click('text=К картам героев')
    check('из треков можно вернуться к картам героев', pg.evaluate("HED.f") == 'Гондор' and pg.locator('#hedG .hc').count() == 7)
    check('редактор треков без ошибок', not errs, errs[:2])
    pg.evaluate("trkSet(null)")
    # новый портрет хранится как есть (без JPEG и уменьшения), переживает перезагрузку и попадает в файл
    import base64
    # большая картинка, нарисованная самим браузером (без сторонних библиотек — на GitHub их нет)
    png = base64.b64decode(pg.evaluate("""(()=>{ const c=document.createElement('canvas'); c.width=2400; c.height=3200;
       const x=c.getContext('2d'); x.fillStyle='#783c1e'; x.fillRect(0,0,2400,3200); return c.toDataURL('image/png').split(',')[1]; })()"""))
    pg.evaluate("HED.f='Гондор';hedRender()")
    pg.set_input_files('#hc0 input[type=file]', files=[{'name': 'big.png', 'mimeType': 'image/png', 'buffer': png}])
    pg.wait_for_timeout(1500)
    url = 'data:image/png;base64,' + base64.b64encode(png).decode()
    check('новый портрет хранится без пережатия', pg.evaluate("hedCur('Гондор',0).img") == url)
    pg.reload(); pg.wait_for_function('HED.base && HED.pics', timeout=15000); pg.wait_for_timeout(500)  # редактор героев откроется сам (#heroes)
    check('новый портрет сохраняется после перезагрузки', pg.evaluate("hedCur('Гондор',0).img") == url and pg.evaluate("typeof HED.edits['Гондор'][0].img") == 'number')
    with pg.expect_download() as dl:
        pg.evaluate("hedExport()")
    d = json.loads(open(dl.value.path()).read())
    ch = [c for c in d['changes'] if c['faction'] == 'Гондор' and c['index'] == 0]
    check('новый портрет попадает в файл героев как есть', ch and ch[0]['portrait'] == url and ch[0]['card']['pw'] > 0)
    pg.evaluate("hedReset()"); pg.wait_for_timeout(300)
    check('сброс правок убирает и портрет', pg.evaluate("hedCur('Гондор',0).img") is None)
    check('портреты без ошибок', not errs, errs[:2])
    pg.close()

# «Человек» в сетевом тесте: ставит приказ атаки у границы, нападает, отвечает на вопросы боя.
# Всё — обычными функциями интерфейса, которые в сетевой игре уходят командами на сервер.
DRIVE_JS = """() => {
  if (!G || G.phase === 'over' || NET.you == null || !P(NET.you).alive) return;
  const me = NET.you, b = G.battle, d = decider();
  const enemy = n => G.owner[n] >= 0 && G.owner[n] !== me && !allied(me, G.owner[n]);
  if (G.phase === 'plan' && !b && G.ready && !G.ready[me]) {
    const t = G.units.findIndex((u, t) => G.owner[t] === me && u.length && [...ADJ[t]].some(enemy));
    const any = G.units.findIndex((u, t) => G.owner[t] === me && u.length);
    if (t >= 0 || any >= 0) doAct('order', [t >= 0 ? t : any, 'A1']);
    doAct('plandone');
    return;
  }
  if (G.phase === 'attack' && !b && G.cur === me && G.sel) {
    if (G.sel.stage === 'from') {
      const t = G.orders.findIndex((o, t) => o && o.p === me && atkOrd(t, me));
      if (t >= 0) attackPickFrom(t);
    } else if (G.sel.stage === 'to') {
      const adj = [...ADJ[G.sel.from]];
      const tg = adj.find(enemy) ?? adj.find(n => G.owner[n] !== me && G.owner[n] < 0);
      if (tg != null) attackPickTo(tg); else attackCancelOrder();
    } else if (G.sel.stage === 'units') attackGo();
    return;
  }
  if (!b || d !== me) return;
  if (b.stage === 'kill') killAnswer([...Array(b.ask.n).keys()]);
  else if (b.stage === 'retreat') retreatAnswer(b.ask.opts[0]);
  else if (b.stage === 'post') postAnswer(null);
  else if (b.stage === 'choice') answer(null);
  else if (b.stage === 'reveal' && b.att === me) battleResolve();
}"""

SRV_STATE = """(()=>{const R=ROOMS['main:E2ETEST'].logic, G=R.G, E=R.E, b=G.battle;
  return {round:G.round, phase:G.phase, battles:!!G.lastBattle, cur:G.cur, decider:E.decider(), sel:G.sel,
    stage:b&&b.stage, ask:b&&b.ask&&b.ask.kind, online:[...R.online].length, tkey:G.tkey, turnSec:G.turnSec,
    paused:G.paused, log:G.log.slice(-3)}})()"""

# Что игрок видит лишнего прямо сейчас (должно быть пусто) и что видел скрытым (для уверенности, что проверка работала)
LEAK_JS = """() => {
  const out = { leak: [], hidOrders: 0, hidCards: 0 };
  if (!G || NET.you == null) return out;
  const me = NET.you, b = G.battle;
  if (G.phase === 'plan')
    G.orders.forEach(o => { if (!o || o.p === me || allied(o.p, me) || palSees(me)) return; if (o.hid) out.hidOrders++; else out.leak.push('приказ'); });
  if (b && ['cardA', 'cardD', 'repick'].includes(b.stage))
    for (const s of ['a', 'd']) { const c = b.card[s], own = s === 'a' ? b.att : b.def;
      if (c && own !== me && c.own !== me) { if (c.hid) out.hidCards++; else out.leak.push('карта в бою'); } }
  if (G.nextEv && !handHas(me, 'seesNextEvent')) out.leak.push('следующее событие');
  G.players.forEach((p, i) => {
    if (i === me) return;
    if (p.hand.some(x => x >= 0)) out.leak.push('чужая рука');
    if (p.discard.some(x => x >= 0)) out.leak.push('чужой сброс');
    if (p.coins != null && !allied(i, me)) out.leak.push('чужие монеты');
  });
  return out;
}"""

def lint_tests():
    """ESLint: необъявленные имена, мёртвый код, интерфейс не меняет партию напрямую."""
    cmd = ['eslint', '.'] if shutil.which('eslint') else ['npx', '--yes', 'eslint@10', '.']
    out = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=300)
    check('ESLint: в коде нет ошибок', out.returncode == 0, (out.stdout + out.stderr)[-600:])

def engine_start():
    """Мелкие проверки правил и сервера без браузера (tests/engine) — запускаются сразу, идут параллельно с браузером."""
    return subprocess.Popen(['node', os.path.join(ROOT, 'tests/engine/run.mjs')], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)

def engine_finish(proc):
    stdout, stderr = proc.communicate(timeout=900)
    out = subprocess.CompletedProcess(proc.args, proc.returncode, stdout, stderr)
    line = [l for l in out.stdout.splitlines() if l.startswith('RESULT ')]
    if not line:
        check('мелкие проверки запустились', False, (out.stderr or out.stdout)[-500:]); return
    for name, good, info in json.loads(line[-1][7:]): check(name, good, info)

def online_tests(br, base):
    """Сетевая игра: два человека и бот через поддельный сервер с настоящим кодом комнаты (relay/src)."""
    ctx = br.new_context(viewport={'width': 1300, 'height': 760})
    ctx.add_init_script(path=os.path.join(ROOT, 'tests/online/fake-ws.js'))
    ctx.route('**/*', lambda r: r.abort() if not r.request.url.startswith('http://127.0.0.1') or 'version.json' in r.request.url else r.continue_())
    errs = {'A': [], 'B': [], 'S': []}
    srv = ctx.new_page(); srv.on('pageerror', lambda e: errs['S'].append(str(e)[:300]))
    srv.on('console', lambda m: m.type == 'error' and errs['S'].append(m.text[:300]))
    srv.goto(base + 'tests/online/fake-server.html'); srv.wait_for_function('window.READY')
    def player(name, tok, hash_=''):
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs[name].append(str(e)[:300]))
        pg.add_init_script(f"localStorage.setItem('ring_tok','{tok}');localStorage.removeItem('ring_join');")
        pg.goto(base + 'igra.html' + hash_); pg.wait_for_timeout(700)
        return pg
    A = player('A', 'tokAndreyAAAA1')
    A.evaluate("hostRoom('E2ETEST')"); A.wait_for_timeout(300)
    A.evaluate("guestJoin('Андрей','Хоббиты')")
    B = player('B', 'tokLenaBBBBBB2', '#room=E2ETEST'); B.wait_for_timeout(300)
    B.evaluate("guestJoin('Лена','Хоббиты')"); B.wait_for_timeout(300)
    busy = B.evaluate("msg")
    B.evaluate("guestJoin('Лена','Чернолесье')")
    A.evaluate("lobbyOp('addBot',{f:'Изенгард',lv:'hard'})"); A.wait_for_timeout(300)
    lob = B.evaluate("[NET.lobby.players.length, NET.host, NET.lobby.players.filter(p=>p.tok===NET.tok).length]")
    check('сеть: лобби у второго игрока — 3 участника, он не создатель', lob == [3, False, 1], lob)
    check('сеть: занятую фракцию выбрать нельзя', 'занята' in (busy or ''), busy)
    B.evaluate("hostStart=hostStart; netRequest({t:'start'})"); B.wait_for_timeout(300)
    check('сеть: начать игру может только создатель', B.evaluate("!G") and 'создатель' in (B.evaluate("msg") or ''))
    A.evaluate("hostStart()"); A.wait_for_timeout(800)
    va = A.evaluate("[NET.you, G.players[NET.you].hand.every(i=>i>=0), G.players[1-NET.you].hand.every(i=>i===-1), G.players[1-NET.you].tok]")
    check('сеть: свои карты видны, чужие скрыты, чужой ключ скрыт', va[1] and va[2] and va[3].startswith('player-'), va)
    v0 = srv.evaluate("ROOMS['main:E2ETEST'].logic.G.v")
    B.evaluate("netSend({t:'state', G:Object.assign({}, G, {round: 99})})"); B.wait_for_timeout(300)
    rnd = srv.evaluate("ROOMS['main:E2ETEST'].logic.G.round")
    check('сеть: присланное игроком состояние партии сервер не принимает', rnd != 99, rnd)
    # чужой ход: игрок, который сейчас не ходит, не может вести поход
    B.evaluate("msg=''; netCommand('attackBack',[])"); B.wait_for_timeout(300)
    check('сеть: ход вне очереди отклонён', 'не ваш ход' in (B.evaluate("msg") or ''), B.evaluate("msg"))
    # дальше игра идёт сама: время на ход 1 секунда, боты ходят, страницы всё показывают
    A.evaluate("runUiCommand('setTurnSec',[1])")
    srv.evaluate("ROOMS['main:E2ETEST'].logic.offlineSkipMs = 1500; ROOMS['main:E2ETEST'].logic.botPace = 0.05")
    t_end = time.time() + 120
    seen = {'leak': set(), 'hidOrders': 0, 'hidCards': 0}
    while time.time() < t_end:
        for pg in (A, B):
            pg.evaluate(DRIVE_JS)
            r = pg.evaluate(LEAK_JS)
            seen['leak'] |= set(r['leak']); seen['hidOrders'] += r['hidOrders']; seen['hidCards'] += r['hidCards']
        A.wait_for_timeout(300)
        if srv.evaluate("(G => G.phase==='over' || (G.round >= 3 && !!G.lastBattle))(ROOMS['main:E2ETEST'].logic.G)"): break
    g = srv.evaluate(SRV_STATE)
    check('сеть: партия идёт (раунд 3+ или конец), были бои', (g['round'] >= 3 or g['phase'] == 'over') and g['battles'], g)
    check('сеть: секреты не утекают ни в один момент партии', not seen['leak'] and seen['hidOrders'] > 0, seen)
    check('сеть: у игроков нет ошибок на экране', not errs['A'] and not errs['B'], (errs['A'] + errs['B'])[:3])
    check('сеть: на сервере нет ошибок', not errs['S'], errs['S'][:3])
    # пауза: партия замирает, и у обоих игроков одна и та же версия партии, что и на сервере
    A.evaluate("doAct('pause')"); A.wait_for_timeout(700)
    vs = [A.evaluate("G.v"), B.evaluate("G.v"), srv.evaluate("ROOMS['main:E2ETEST'].logic.G.v")]
    paused = B.evaluate("!!G.paused")
    B.evaluate("msg=''; doAct('unpause')"); A.wait_for_timeout(300)
    only_owner = 'Снять паузу может только' in (B.evaluate("msg") or '')
    A.evaluate("doAct('unpause')"); A.wait_for_timeout(300)
    check('сеть: оба игрока видят одну и ту же партию', vs[0] == vs[1] == vs[2] and vs[0] > v0, vs)
    check('сеть: пауза видна всем, снять её может только поставивший', paused and only_owner and not A.evaluate("!!G.paused"))
    # второй игрок пропал: через 1,5 секунды (в тесте) его ход пропускается, партия не стоит
    B.close(run_before_unload=True)
    def play(ms):  # первый игрок продолжает ходить сам
        t = time.time() + ms / 1000
        while time.time() < t: A.evaluate(DRIVE_JS); A.wait_for_timeout(300)
    play(2500)
    v1 = srv.evaluate("ROOMS['main:E2ETEST'].logic.G.v"); play(3500)
    v2 = srv.evaluate("ROOMS['main:E2ETEST'].logic.G.v")
    over = srv.evaluate("ROOMS['main:E2ETEST'].logic.G.phase === 'over'")  # партия могла честно закончиться
    check('сеть: без пропавшего игрока партия продолжается', v2 > v1 or over, (v1, v2, srv.evaluate(SRV_STATE)))
    B = player('B', 'tokLenaBBBBBB2', '#room=E2ETEST'); B.wait_for_timeout(800)
    check('сеть: вернувшийся игрок снова на своём месте', B.evaluate("NET.you") == 1 - va[0] and B.evaluate("G.players[NET.you].hand.every(i=>i>=0)"))
    ctx.close()

def book_tests(br, base):
    errs = []; pg = open_page(br, base + 'rules/index.html', errs)
    n = pg.evaluate("document.querySelectorAll('.pw iframe').length")
    check('книга правил: 44 страницы', n == 44, n); check('книга правил без ошибок', not errs, errs[:2]); pg.close()

def online_part():
    """Отдельный процесс: сетевая игра в своём браузере (идёт параллельно с остальными проверками)."""
    srv, base = serve()
    with sync_playwright() as p:
        br = p.chromium.launch(); online_tests(br, base); br.close()
    srv.shutdown()
    print('RESULTS ' + json.dumps(results, ensure_ascii=False, default=str))

def online_start():
    return subprocess.Popen([sys.executable, os.path.abspath(__file__), '--part', 'online'], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)

def online_finish(proc):
    stdout, stderr = proc.communicate(timeout=600)
    print('Сетевая игра')
    line = [l for l in stdout.splitlines() if l.startswith('RESULTS ')]
    if not line:
        check('сетевая игра: проверки запустились', False, (stderr or stdout)[-800:]); return
    for name, good, info in json.loads(line[-1][8:]): check(name, good, info)

def main():
    if '--part' in sys.argv:  # служебный запуск части проверок в отдельном процессе
        return online_part()
    srv, base = serve(); t0 = time.time()
    # то, что не мешает друг другу, идёт одновременно: правила (node), сетевая игра (свой браузер) и страницы
    eng, onl = engine_start(), online_start()
    print('Проверка кода'); lint_tests()
    with sync_playwright() as p:
        br = p.chromium.launch(); errs = []
        print('Игра'); pg = open_page(br, base + 'igra.html', errs); game_tests(pg, errs); pg.close()
        print('Тестовая копия'); e2 = []; pg = open_page(br, base + 'test/index.html', e2)
        check('тестовая копия открывается', not e2 and pg.evaluate("typeof newGame==='function'"), e2[:2])
        check('тестовая копия: пароль и отдельные комнаты', pg.evaluate("!!document.getElementById('devgate')&&ROOM_SCOPE==='test'")); pg.close()
        print('Редактор'); editor_tests(br, base)
        print('Книга правил'); book_tests(br, base)
        br.close()
    print('Правила и сервер (без браузера)'); engine_finish(eng)
    online_finish(onl)
    srv.shutdown(); bad = [r for r in results if not r[1]]
    print(f'\nИтого: {len(results) - len(bad)} из {len(results)} проверок прошли за {time.time() - t0:.0f} с.')
    sys.exit(1 if bad else 0)

if __name__ == '__main__': main()
