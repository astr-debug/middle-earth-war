// Новые портреты героев в редакторе хранятся как есть — исходный файл, без пережатия.
// Такие файлы бывают по несколько мегабайт и не помещаются в localStorage,
// поэтому лежат в базе браузера (IndexedDB). В памяти — HED.pics: {'Фракция|номер': data URL}.
// В правках (HED.edits) у карты остаётся только отметка img: 1.

const PIC_DB = 'ring_hero_pics',
  PIC_STORE = 'pics';

function picKey(f, i) {
  return f + '|' + i;
}

function picDb() {
  return new Promise((ok, fail) => {
    const rq = indexedDB.open(PIC_DB, 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore(PIC_STORE);
    rq.onsuccess = () => ok(rq.result);
    rq.onerror = () => fail(rq.error);
  });
}

// Одно действие с хранилищем портретов; work(store) возвращает запрос или ничего
async function picTx(mode, work) {
  const db = await picDb();
  return new Promise((ok, fail) => {
    const tx = db.transaction(PIC_STORE, mode);
    const rq = work(tx.objectStore(PIC_STORE));
    tx.oncomplete = () => {
      db.close();
      ok(rq && rq.result);
    };
    tx.onerror = () => {
      db.close();
      fail(tx.error);
    };
  });
}

// Загрузить все портреты в HED.pics. Старые черновики, где портрет лежал прямо в правках,
// переносятся в базу.
async function picLoadAll() {
  HED.pics = {};
  try {
    const keys = (await picTx('readonly', s => s.getAllKeys())) || [];
    const vals = (await picTx('readonly', s => s.getAll())) || [];
    keys.forEach((k, n) => (HED.pics[k] = vals[n]));
  } catch (e) {
    hedToast('Не удалось открыть сохранённые портреты');
  }
  let moved = false;
  for (const f in HED.edits)
    for (const i in HED.edits[f] || {}) {
      const e = HED.edits[f][i];
      if (e && typeof e.img === 'string') {
        picSet(f, i, e.img);
        moved = true;
      }
    }
  if (moved) hedSave();
}

// Запомнить (или убрать при пустом src) портрет карты
function picSet(f, i, src) {
  const k = picKey(f, i);
  HED.edits[f] = HED.edits[f] || {};
  const e = (HED.edits[f][i] = HED.edits[f][i] || {});
  if (src) {
    HED.pics[k] = src;
    e.img = 1;
    picTx('readwrite', s => s.put(src, k)).catch(() => hedToast('Не хватает места в браузере для портрета'));
  } else {
    delete HED.pics[k];
    delete e.img;
    picTx('readwrite', s => s.delete(k)).catch(() => {});
  }
}

function picGet(f, i) {
  return (HED.pics || {})[picKey(f, i)] || null;
}

function picClear() {
  HED.pics = {};
  picTx('readwrite', s => s.clear()).catch(() => {});
}
