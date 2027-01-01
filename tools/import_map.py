#!/usr/bin/env python3
"""Ставит в игру карту из файла редактора карты (karta-*.json).
Пример:  python3 tools/import_map.py data/source/karta-vladelca-2026-12-26-2.json --rename "87=Сумеречные холмы"
Пишет: data/map.js (контуры, соседства, точки подписей), список замков в js/engine/core.js,
исходную карту редактора (INIT в data/editor-init-map.js), морские пути (data/sea-routes.js). Сохранения старой карты в игре сбросятся (другое число территорий)."""
import json, re, sys, os, argparse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIX_HOME = {'Люди Востока': 'Харадрим', 'Лихолесье': 'Чернолесье', 'Нуминор': 'Нуменор'}  # старые названия фракций в файлах редактора
FIX_NAME = {'Нуминор': 'Нуменор'}  # старые названия территорий

SEA_HEAD = open(os.path.join(ROOT, 'data/sea-routes.js'), encoding='utf-8').read().split('const SEA_ROUTES')[0]

def write_sea(routes, names):
    """Морские пути из файла редактора → data/sea-routes.js (в старом файле их нет — оставляем как есть)."""
    if routes is None: return
    routes = [r for r in routes if r['a'] in names and r['b'] in names]
    open(os.path.join(ROOT, 'data/sea-routes.js'), 'w', encoding='utf-8').write(
        SEA_HEAD + 'const SEA_ROUTES = ' + json.dumps(routes, ensure_ascii=False, indent=2) + ';\n')
    print(f'Морских путей: {len(routes)}.')

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('karta'); ap.add_argument('--rename', action='append', default=[], help='индекс=новое имя')
    a = ap.parse_args(); k = json.load(open(a.karta, encoding='utf-8'))
    T = k['territories']; nodes = k['nodes']; names = [FIX_NAME.get(t['name'].strip(), t['name'].strip()) for t in T]
    for r in a.rename: i, n = r.split('=', 1); names[int(i)] = n.strip()
    dup = {n for n in names if names.count(n) > 1}
    if dup: sys.exit('Повторяются названия: ' + ', '.join(sorted(dup)) + ' — задайте --rename')
    fmt = lambda v: str(int(round(v))) if abs(v - round(v)) < 0.05 else f'{v:.1f}'
    gd = {'names': names, 'd': ['M' + ' '.join(fmt(nodes[n][0]) + ',' + fmt(nodes[n][1]) for n in t['ring']) + 'Z' for t in T],
          'adj': [list(x) for x in sorted({(min(p, q), max(p, q)) for p, q in k['adjacency'] if p != q})], 'pt': [t['pt'] for t in T]}
    open(os.path.join(ROOT, 'data/map.js'), 'w', encoding='utf-8').write(
        '// Карта: названия территорий, контуры (SVG), соседства и точки подписей. Генерируется tools/import_map.py из ' + os.path.basename(a.karta) + '\n'
        'window.GAMEDATA=' + json.dumps(gd, ensure_ascii=False, separators=(', ', ': ')) + ';\n')
    castles = [names[i] for i, t in enumerate(T) if t['castle']]
    core = os.path.join(ROOT, 'js/engine/core.js'); s = open(core, encoding='utf-8').read()
    s = re.sub(r"const CASTLE = new Set\(\[[^\]]*\]", "const CASTLE = new Set([" + ','.join("'" + c + "'" for c in castles) + "]", s, count=1)
    open(core, 'w', encoding='utf-8').write(s)
    red = os.path.join(ROOT, 'data/editor-init-map.js'); r = open(red, encoding='utf-8').read(); i = r.find('const INIT=') + 11; e = r.find('\n', i)
    old = json.loads(r[i:e].rstrip().rstrip(';'))
    init = {'nodes': nodes, 'rings': [t['ring'] for t in T], 'orig': gd['adj'], 'names': names, 'pt': gd['pt'], 'castles': castles,
            'homes': {names[i]: FIX_HOME.get(t['home'], t['home']) for i, t in enumerate(T) if t.get('home')}, 'factions': old['factions']}
    open(red, 'w', encoding='utf-8').write(r[:i] + json.dumps(init, ensure_ascii=False, separators=(',', ':')) + ';' + r[e:])
    write_sea(k.get('seaRoutes'), names)
    print(f'Карта: {len(names)} территорий, {len(gd["adj"])} соседств, замков {len(castles)}.')
    print('Родовые земли в файле:', {names[i]: FIX_HOME.get(t['home'], t['home']) for i, t in enumerate(T) if t.get('home')})
    print('Проверьте FACTIONS[…].home в data/factions.js и прогоните тесты: python3 tests/run_tests.py')

if __name__ == '__main__': main()
