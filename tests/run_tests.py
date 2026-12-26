#!/usr/bin/env python3
"""Автотесты игры. Запуск: python3 tests/run_tests.py  (нужен playwright с chromium).
Поднимает локальный сервер, открывает страницы в headless-браузере и проверяет правила, ботов, редактор и книгу.
Код выхода 0 — всё в порядке, 1 — есть падения."""
import os, sys, json, threading, http.server, socketserver, functools, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QUICK = '--quick' in sys.argv

def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Quiet, directory=ROOT)
    s = socketserver.ThreadingTCPServer(('127.0.0.1', 0), h); s.daemon_threads = True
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
    check('основная версия играет в своих комнатах', ev("PEER_PREFIX==='me-war-ring-'&&!window.TEST_BUILD"))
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
    # случайная фракция
    rr = ev("resolveRandom(['?','?','Гондор'],[])")
    check('случайная фракция: без повторов', len(set(rr)) == 3 and '?' not in rr and rr[2] == 'Гондор', rr)
    # партии ботов всех уровней
    games = 2 if QUICK else 5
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
    # автообновление: сохранение вида
    ev("newGame(['Гондор','Мордор']); save(); render(); s=3; tx=-2000; ty=-1500; clamp(); applyCam(); uiSnap();")
    pg.reload(); pg.wait_for_timeout(1500)
    check('после обновления страницы камера на том же месте', ev("[s,tx,ty]") == [3, -2000, -1500])

def editor_tests(br, base):
    errs = []; pg = open_page(br, base + 'redaktor.html', errs)
    check('редактор карты загружается', not errs and pg.evaluate("S.terr.length") >= 100, errs[:2])
    pg.evaluate("localStorage.removeItem('ring_hero_edits')"); pg.click('#hswitch'); pg.wait_for_timeout(2500)
    ok = pg.evaluate("!!HED.base&&Object.keys(HED.base).length===17")
    check('редактор героев загружает данные игры', ok and not errs, errs[:2])
    html = pg.evaluate("cstage('Нуменор',0,1,false)")
    check('редактор рисует карту героя', 'Эльрос' in html)
    pg.close()

def book_tests(br, base):
    errs = []; pg = open_page(br, base + 'rules/index.html', errs)
    n = pg.evaluate("document.querySelectorAll('.pw iframe').length")
    check('книга правил: 44 страницы', n == 44, n); check('книга правил без ошибок', not errs, errs[:2]); pg.close()

def main():
    srv, base = serve(); t0 = time.time()
    with sync_playwright() as p:
        br = p.chromium.launch(); errs = []
        print('Игра'); pg = open_page(br, base + 'igra.html', errs); game_tests(pg, errs); pg.close()
        print('Тестовая копия'); e2 = []; pg = open_page(br, base + 'test/index.html', e2)
        check('тестовая копия открывается', not e2 and pg.evaluate("typeof newGame==='function'"), e2[:2])
        check('тестовая копия: пароль и отдельные комнаты', pg.evaluate("!!document.getElementById('devgate')&&PEER_PREFIX==='me-war-test-'")); pg.close()
        print('Редактор'); editor_tests(br, base)
        print('Книга правил'); book_tests(br, base)
        br.close()
    srv.shutdown(); bad = [r for r in results if not r[1]]
    print(f'\nИтого: {len(results) - len(bad)} из {len(results)} проверок прошли за {time.time() - t0:.0f} с.')
    sys.exit(1 if bad else 0)

if __name__ == '__main__': main()
