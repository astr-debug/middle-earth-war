// Запуск мелких проверок правил и сервера: node tests/engine/run.mjs [--update-golden]
// Вывод: строки «ok/FAIL имя», в конце строка JSON с итогом (её читает tests/run_tests.py).
import { runAll } from './harness.mjs';
import './heroes.test.mjs';
import './fairness.test.mjs';
import './secrets.test.mjs';
import './ask.test.mjs';
import './victory.test.mjs';
import './golden.test.mjs';
import './room.test.mjs';
import './game-room.test.mjs';

const res = await runAll();
for (const [name, good, info] of res)
  console.log((good ? '  ok  ' : ' FAIL ') + name + (good ? '' : '  — ' + info));
console.log('RESULT ' + JSON.stringify(res));
process.exit(res.every(r => r[1]) ? 0 : 1);
