#!/usr/bin/env python3
"""Перерисовать готовые картинки карт героев (ui/cards/*.webp) так, как их рисует редактор героев.

Берёт данные игры (data/heroes.js) и раскладку карт (ui/hed/layout.json), открывает
redaktor.html в браузере и снимает каждую карту. Сохраняет без потерь (WebP lossless),
шириной как у остальных карт (480 px), пропорции не меняются.

    python3 tools/render_cards.py 'Нуменор|Амандиль' 'Нуменор|Кирьятур'
    python3 tools/render_cards.py --faction Нуменор
    python3 tools/render_cards.py --check 'Нуменор|Ар-Фаразон Золотой'   # сравнить с тем, что уже лежит
"""
import argparse, functools, http.server, io, os, re, socketserver, sys, threading

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WIDTH = 480  # ширина картинок в ui/cards
SCALE = 2  # рисуем вдвое крупнее и уменьшаем — края букв ровнее


def card_ids():
    src = open(os.path.join(ROOT, 'data/cards.js'), encoding='utf-8').read()
    return dict(re.findall(r'"([^"|]+\|[^"]+)": "([^"]+)"', src.split('const CARDIMG=')[1].split(';')[0]))


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    handler = functools.partial(Quiet, directory=ROOT)

    class Server(socketserver.ThreadingTCPServer):
        allow_reuse_address = True

    srv = Server(('127.0.0.1', 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def render(keys):
    """Вернуть {ключ «Фракция|Герой»: картинка PIL} для каждой карты."""
    srv = serve()
    out = {}
    try:
        with sync_playwright() as p:
            br = p.chromium.launch()
            pg = br.new_page(viewport={'width': 1400, 'height': 1000}, device_scale_factor=SCALE)
            pg.add_init_script("localStorage.clear()")  # без черновиков редактора
            pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/redaktor.html')
            pg.wait_for_function('typeof hedLoad === "function"')
            pg.evaluate('async () => { await hedLoad(); await hedLayout(); }')
            pg.evaluate('document.fonts.load("40px Tk")')
            for key in keys:
                f, name = key.split('|', 1)
                i = pg.evaluate('([f, n]) => HED.base[f].findIndex(c => c[0] === n)', [f, name])
                if i < 0:
                    sys.exit(f'нет карты {key}')
                box = pg.evaluate(
                    """([f, i]) => {
                      let rc = document.getElementById('rc');
                      if (!rc) {
                        rc = document.createElement('div');
                        rc.id = 'rc';
                        rc.style.cssText = 'position:fixed;left:0;top:0;z-index:99999';
                        document.body.appendChild(rc);
                      }
                      rc.innerHTML = cstage(f, i, 1, false);
                      const F = HED.L.fac[f];
                      return [F.W, F.H];
                    }""",
                    [f, i],
                )
                pg.wait_for_function("[...document.images].every(im => im.complete && im.naturalWidth)")
                pg.evaluate('document.fonts.ready')
                pg.wait_for_timeout(200)
                png = pg.screenshot(clip={'x': 0, 'y': 0, 'width': box[0], 'height': box[1]})
                im = Image.open(io.BytesIO(png)).convert('RGB')
                h = round(box[1] * WIDTH / box[0])
                out[key] = im.resize((WIDTH, h), Image.LANCZOS)
            br.close()
    finally:
        srv.shutdown()
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('keys', nargs='*', help='карты в виде «Фракция|Герой»')
    ap.add_argument('--faction', help='все карты фракции')
    ap.add_argument('--check', action='store_true', help='не сохранять, а сравнить с ui/cards')
    a = ap.parse_args()
    ids = card_ids()
    keys = list(a.keys) + [k for k in ids if a.faction and k.startswith(a.faction + '|')]
    if not keys:
        ap.error('укажите карты или --faction')
    for key, im in render(keys).items():
        path = os.path.join(ROOT, 'ui/cards', ids[key] + '.webp')
        if a.check:
            old = Image.open(path).convert('RGB')
            if old.size != im.size:
                print(f'{key}: размер {old.size} ≠ {im.size}')
                continue
            diff = ImageChops.difference(old, im).convert('L')
            mean = sum(i * n for i, n in enumerate(diff.histogram())) / (im.size[0] * im.size[1])
            print(f'{key}: средняя разница {mean:.2f} из 255')
        else:
            im.save(path, 'WEBP', lossless=True, method=6)
            print(f'{key} → {os.path.relpath(path, ROOT)}')


if __name__ == '__main__':
    main()
