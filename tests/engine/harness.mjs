// Маленькая система проверок без сторонних библиотек: test(имя, функция), ok(условие, пояснение)
import { makeEngine } from '../../relay/src/engine.gen.js';

export const results = [];
const queue = [];
export function test(name, fn) {
  queue.push({ name, fn });
}
export function ok(cond, info) {
  if (!cond) throw new Error(typeof info === 'string' ? info : JSON.stringify(info));
}
export function eq(a, b, what) {
  const x = JSON.stringify(a),
    y = JSON.stringify(b);
  if (x !== y) throw new Error(`${what || 'значение'}: ожидалось ${y}, получилось ${x}`);
}
export async function runAll() {
  for (const t of queue) {
    try {
      await t.fn();
      results.push([t.name, true, '']);
    } catch (e) {
      if (process.env.STACK) console.log(e.stack);
      results.push([t.name, false, e.message]);
    }
  }
  return results;
}

// Новая копия правил
export function engine() {
  return makeEngine();
}

// Повторяемые случайные числа: одинаковое зерно — одинаковая партия
export function seedRandom(seed) {
  let s = seed % 2147483647 || 1;
  Math.random = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
// Часы, которые не идут сами: боты не зависят от скорости компьютера
export function freezeClock() {
  let t = 0;
  globalThis.performance = { now: () => (t += 0.001) };
}
