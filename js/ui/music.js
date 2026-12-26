// Музыка
// ===== музыка: файлы из папки music/, громкость и «без звука» в настройках =====
const MUSIC = ['music/tema.ogg', 'music/shir.ogg', 'music/bitva.ogg']; // запасной список; основной — music/list.txt // сюда добавляются имена файлов, например 'music/track1.mp3'
const MUS = {
  a: null,
  i: 0,
  vol: (() => {
    const v = parseFloat(localStorage.getItem('ring_vol'));
    return isNaN(v) ? 0.4 : v;
  })(),
  mute: localStorage.getItem('ring_mute') === '1',
  started: false
};
function musApply() {
  if (MUS.a) {
    MUS.a.volume = MUS.vol;
    MUS.a.muted = MUS.mute;
  }
  try {
    localStorage.setItem('ring_vol', MUS.vol);
    localStorage.setItem('ring_mute', MUS.mute ? '1' : '0');
  } catch (e) {}
}
function musNext() {
  if (!MUSIC.length) return;
  if (!MUS.a) {
    MUS.a = new Audio();
    MUS.a.addEventListener('ended', () => {
      MUS.i = (MUS.i + 1) % MUSIC.length;
      musNext();
    });
  }
  MUS.a.src = MUSIC[MUS.i];
  musApply();
  MUS.a.play().catch(() => {
    MUS.started = false;
  });
}
function musStart() {
  if (MUS.started || !MUSIC.length) return;
  MUS.started = true;
  MUS.i = Math.floor(Math.random() * MUSIC.length);
  musNext();
}
document.addEventListener('pointerdown', musStart, { capture: true });
function musVol(v) {
  MUS.vol = Math.max(0, Math.min(1, +v));
  if (MUS.vol > 0 && MUS.mute) MUS.mute = false;
  musApply();
}
function musMute() {
  MUS.mute = !MUS.mute;
  musApply();
  musStart();
  renderHud();
}
function musHtml() {
  if (!MUSIC.length) return `<label class="tmset">Музыка: <small>пока не добавлена</small></label>`;
  return (
    `<label class="tmset musset">Музыка: <button onclick="event.preventDefault();musMute()" title="${MUS.mute ? 'Включить звук' : 'Без звука'}">${MUS.mute ? '🔇' : '🔊'}</button><input type="range" min="0" max="1" step="0.05" value="${MUS.mute ? 0 : MUS.vol}" oninput="musVol(this.value)"></label>` +
    `<label class="tmset musset"><button onclick="event.preventDefault();musPick()">${MUS_OWN ? 'Своя музыка: ' + MUS_OWN + ' — заменить' : 'Своя музыка с компьютера'}</button>${MUS_OWN ? '<button onclick="event.preventDefault();musReset()">Обычная</button>' : ''}</label>`
  );
}

// своя музыка с компьютера игрока: файлы не уходят на сайт, хранятся только в этом браузере
const MDB = {
  open() {
    return new Promise((ok, no) => {
      const r = indexedDB.open('ring_music', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('t');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
  },
  async all() {
    const db = await this.open();
    return new Promise(ok => {
      const out = [],
        q = db.transaction('t').objectStore('t').openCursor();
      q.onsuccess = () => {
        const c = q.result;
        if (c) {
          out.push(c.value);
          c.continue();
        } else ok(out);
      };
      q.onerror = () => ok([]);
    });
  },
  async put(list) {
    const db = await this.open();
    return new Promise(ok => {
      const tx = db.transaction('t', 'readwrite'),
        st = tx.objectStore('t');
      st.clear();
      list.forEach((f, i) => st.put(f, i));
      tx.oncomplete = ok;
      tx.onerror = ok;
    });
  }
};
const MUSIC_DEF = MUSIC.slice();
let MUS_OWN = 0;
// список треков сайта: файл music/list.txt, одно имя файла на строку
fetch('music/list.txt', { cache: 'no-cache' })
  .then(r => (r.ok ? r.text() : ''))
  .then(t => {
    const L = t
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(s => s && !s.startsWith('#'))
      .map(s => 'music/' + encodeURIComponent(s));
    if (!L.length) return;
    MUSIC_DEF.length = 0;
    L.forEach(x => MUSIC_DEF.push(x));
    if (!MUS_OWN) {
      MUSIC.length = 0;
      L.forEach(x => MUSIC.push(x));
    }
  })
  .catch(() => {});
function musUse(blobs) {
  MUSIC.length = 0;
  if (blobs.length) {
    blobs.forEach(b => MUSIC.push(URL.createObjectURL(b)));
    MUS_OWN = blobs.length;
  } else {
    MUSIC_DEF.forEach(x => MUSIC.push(x));
    MUS_OWN = 0;
  }
  if (MUS.a) {
    MUS.a.pause();
    MUS.started = false;
  }
}
(async () => {
  try {
    const b = await MDB.all();
    if (b.length) musUse(b);
  } catch (e) {}
})();
function musPick() {
  const i = document.createElement('input');
  i.type = 'file';
  i.multiple = true;
  i.accept = 'audio/*';
  i.onchange = async () => {
    const fs = [...i.files];
    if (!fs.length) return;
    try {
      await MDB.put(fs);
    } catch (e) {}
    musUse(fs);
    musStart();
    renderHud();
  };
  i.click();
}
async function musReset() {
  try {
    await MDB.put([]);
  } catch (e) {}
  musUse([]);
  musStart();
  renderHud();
}
