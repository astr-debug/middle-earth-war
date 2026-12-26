// Запуск одного файла проверок: node tests/engine/run-one.mjs heroes
import { runAll } from './harness.mjs';
await import('./' + process.argv[2] + '.test.mjs');
for (const [n, g, i] of await runAll()) console.log((g ? '  ok  ' : ' FAIL ') + n + (g ? '' : '  — ' + i));
