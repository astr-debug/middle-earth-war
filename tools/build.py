#!/usr/bin/env python3
"""Сборка перед выкладкой. Запуск: python3 tools/build.py
1) метки версий у картинок и файлов (?v=<хэш содержимого>) — браузер берёт новое, только когда файл изменился;
2) номер сборки BUILD и version.json — по ним у игроков само срабатывает обновление;
3) index.html и тестовая копия test/index.html собираются из igra.html (тестовая — с паролем и отдельными комнатами)."""
import re, os, time, json, hashlib, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

def rd(p): return open(p, encoding='utf-8').read()
def wr(p, s):
    if not os.path.exists(p) or rd(p) != s: open(p, 'w', encoding='utf-8').write(s)
def h(paths):
    m = hashlib.md5()
    for p in sorted(paths): m.update(p.encode()); m.update(open(p, 'rb').read())
    return m.hexdigest()[:8]

build = time.strftime('%Y%m%d%H%M%S')
assets = {'map.jpg': h(['map.jpg']), 'map_lo.jpg': h(['map_lo.jpg']), 'ui/map_blur.jpg': h(['ui/map_blur.jpg'])}
code_files = ['igra.html', 'redaktor.html', 'css/game.css'] + glob.glob('js/**/*.js', recursive=True) + glob.glob('data/*.js')

# 1. картинки с метками версий
for f in code_files:
    s = rd(f)
    for name, tag in assets.items(): s = re.sub(re.escape(name) + r'\?v=[0-9a-z]+', f'{name}?v={tag}', s)
    wr(f, s)
wr('data/cards.js', re.sub(r"const CARDV\s*=[^;]*;", f"const CARDV='{h(glob.glob('ui/cards/*'))}';", rd('data/cards.js')))

# 2. номер сборки
for f in ['js/update.js', 'js/editor/update.js', 'rules/index.html']:
    wr(f, re.sub(r"const BUILD\s*=\s*'[^']*';", f"const BUILD = '{build}';", rd(f)))
json.dump({'v': build}, open('version.json', 'w'))

# 3. метки версий у скриптов и стилей игры, страниц книги
s = rd('igra.html')
s = re.sub(r'<script src="((?:js|data)/[^"?]+)(\?v=[0-9a-z]+)?"', lambda m: f'<script src="{m.group(1)}?v={h([m.group(1)])}"', s)
s = re.sub(r'<link rel="stylesheet" href="(css/[^"?]+)(\?v=[0-9a-z]+)?"', lambda m: f'<link rel="stylesheet" href="{m.group(1)}?v={h([m.group(1)])}"', s)
wr('igra.html', s)
e = rd('redaktor.html')
e = re.sub(r'<script src="((?:js|data)/[^"?]+)(\?v=[0-9a-z]+)?"', lambda m: f'<script src="{m.group(1)}?v={h([m.group(1)])}"', e)
wr('redaktor.html', e)
r = rd('rules/index.html')
r = re.sub(r'src="p/(\d+)\.html(\?v=[0-9a-z]+)?"', lambda m: f'src="p/{m.group(1)}.html?v={h(["rules/p/" + m.group(1) + ".html"])}"', r)
wr('rules/index.html', r)

# 5. правила игры для сервера (Cloudflare): те же файлы движка, собранные в один модуль
# порядок — как в igra.html: берём все файлы движка прямо оттуда, чтобы списки не разошлись
ENGINE_FILES = ['data/map.js', 'data/factions.js', 'data/heroes.js', 'data/cards.js'] + re.findall(
    r'<script src="(js/engine/[^"?]+)', rd('igra.html'))
SERVER_API = ['startLobbyGame', 'runCommand', 'decider', 'isBot', 'botBusy', 'botStep', 'botPlan', 'botRing', 'botWaitsForMates',
              'planDone', 'simul', 'turnTimerTick', 'actorNow', 'skipFor', 'alivePlayers', 'P', 'battleCalc',
              'handHas', 'allied', 'teamOf', 'log', 'playerView', 'botBelief', 'ADJ', 'N', 'T', 'UNIT', 'COMMANDS', 'ORD', 'HEROES', 'FACTIONS', 'MAX_PLAYERS', 'BOT_LV']
body = '\n'.join(f'// ---- {f} ----\n' + rd(f) for f in ENGINE_FILES)
ALL_FNS = sorted(set(re.findall(r'^function (\w+)\(', body, re.M)))
wr('relay/src/engine.gen.js',
   '// Сгенерировано tools/build.py из файлов движка игры — не править руками.\n'
   '// makeEngine() создаёт отдельную копию правил со своим состоянием партии (G) — по одной на комнату.\n'
   'export function makeEngine() {\n'
   '  const window = {};\n'
   '  const localStorage = { getItem: () => null, setItem() {}, removeItem() {} };\n'
   + body +
   '\n  return {\n    get G() { return G; },\n    // партия, загруженная после перезапуска сервера: выключенные территории снова убираем из соседства\n    set G(v) { G = v; applyOff(); rescueOffUnits(); },\n'
   + ''.join(f'    {n},\n' for n in SERVER_API)
   # все функции правил — для мелких тестов (tests/engine)
   + '    fns: {' + ', '.join(ALL_FNS) + '}\n  };\n}\n')

# 4. копии страницы игры
wr('index.html', s)
t = s.replace('<head>', '<head>\n' + rd('tools/test-page/head.html').rstrip(), 1)
t = t.replace('<title>Битва за Средиземье</title>', '<title>[ТЕСТ] Битва за Средиземье</title>', 1)
t = t.replace('</body></html>', rd('tools/test-page/tail.html').rstrip() + '\n</body></html>', 1)
os.makedirs('test', exist_ok=True); wr('test/index.html', t)
print('Сборка', build, '— готово.')
