// Имена верхнего уровня во всех файлах игры (функции, const, let) — общие для всех скриптов страницы
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

function files(dir) {
  return readdirSync(dir).flatMap(n => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.js') ? [p] : [];
  });
}
export function gameGlobals() {
  const names = new Set(['GAMEDATA']);
  const src = [...files('js'), 'data/map.js', 'data/factions.js', 'data/heroes.js', 'data/cards.js', 'data/editor-init-map.js', 'data/sea-routes.js'];
  for (const f of src) {
    const text = readFileSync(f, 'utf8');
    for (const m of text.matchAll(/^(?:async )?function\s+(\w+)/gm)) names.add(m[1]);
    for (const m of text.matchAll(/^(?:const|let|var)\s+(\w+)/gm)) names.add(m[1]);
    // let a = 1, b = 2; — имена после запятой в начале строки объявления
    for (const m of text.matchAll(/^(?:const|let|var)\s[^;]*?;/gms))
      for (const k of m[0].matchAll(/(?:^|,\s*\n?\s*)(\w+)\s*=/g)) names.add(k[1]);
  }
  return [...names];
}
