// Редактор героев: данные, правки, экспорт
// ===== редактор героев: данные берутся из файлов игры (data/factions.js, data/heroes.js, data/cards.js), правки — в этом браузере, итог — файл .json =====
const HED = { base: null, img: null, crest: {}, edits: {}, f: null };
const HED_KEY = 'ring_hero_edits';
try {
  HED.edits = JSON.parse(localStorage.getItem(HED_KEY) || '{}') || {};
} catch (e) {
  HED.edits = {};
}
function hedSave() {
  try {
    localStorage.setItem(HED_KEY, JSON.stringify(HED.edits));
  } catch (e) {
    hedToast('Не хватает места в браузере: уменьшите портреты');
  }
}
function hedToast(t) {
  const e = document.getElementById('hedToast');
  e.textContent = t;
  e.style.display = 'block';
  clearTimeout(e._t);
  e._t = setTimeout(() => (e.style.display = 'none'), 2600);
}
function hedEsc(s) {
  return String(s == null ? '' : s).replace(
    /[&<>"]/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]
  );
}
function hedGrab(src, name) {
  const i = src.indexOf('const ' + name);
  if (i < 0) return null;
  const j = src.indexOf('{', i);
  let d = 0,
    k = j,
    q = null;
  for (; k < src.length; k++) {
    const c = src[k];
    if (q) {
      if (c === '\\') {
        k++;
        continue;
      }
      if (c === q) q = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      q = c;
      continue;
    }
    if (c === '{') d++;
    else if (c === '}') {
      d--;
      if (!d) break;
    }
  }
  return new Function('return (' + src.slice(j, k + 1) + ')')();
}
const HED_THUMB_W = 120; // ширина картинки карты в списке, px
async function hedLoad() {
  if (HED.base) return true;
  try {
    const t = (
      await Promise.all(
        ['data/factions.js', 'data/heroes.js', 'data/cards.js'].map(f =>
          fetch(f + '?t=' + Date.now(), { cache: 'no-store' }).then(x => x.text())
        )
      )
    ).join('\n');
    HED.base = hedGrab(t, 'HEROES');
    HED.img = hedGrab(t, 'CARDIMG='.replace('=', '')) || {};
    HED.trk0 = hedGrab(t, 'TRACK_START_ALL');
    const fx = hedGrab(t, 'FACTIONS');
    const ck = hedGrab(t, 'CK');
    if (ck) for (const f in ck) HED.crest[f] = 'ui/crest_' + ck[f] + '.png';
    HED.fac = fx;
    return !!HED.base;
  } catch (e) {
    hedToast('Не удалось загрузить данные игры');
    return false;
  }
}
function hedCur(f, i) {
  const b = HED.base[f][i],
    e = (HED.edits[f] || {})[i] || {};
  return {
    name: e.name ?? b[0],
    str: e.str ?? b[1],
    sw: e.sw ?? b[2],
    sh: e.sh ?? b[3],
    text: e.text ?? b[4],
    img: e.img || null
  };
}
function hedChanged(f, i) {
  const e = (HED.edits[f] || {})[i];
  if (!e) return false;
  const b = HED.base[f][i];
  return (
    (e.name != null && e.name !== b[0]) ||
    (e.str != null && +e.str !== b[1]) ||
    (e.sw != null && +e.sw !== b[2]) ||
    (e.sh != null && +e.sh !== b[3]) ||
    (e.text != null && e.text !== b[4]) ||
    !!e.img ||
    !!e.card
  );
}
function hedSet(f, i, k, v) {
  HED.edits[f] = HED.edits[f] || {};
  const e = (HED.edits[f][i] = HED.edits[f][i] || {});
  e[k] = k === 'str' || k === 'sw' || k === 'sh' ? Math.max(0, Math.min(9, parseInt(v) || 0)) : v;
  hedSave();
  const c = document.getElementById('hc' + i);
  if (c) {
    c.classList.toggle('chg', hedChanged(f, i));
    const t = c.querySelector('.thumb');
    if (t && HED.L && k !== 'img') t.outerHTML = cthumb(f, i, HED_THUMB_W);
  }
  hedFL();
}
function hedFL() {
  const L = Object.keys(HED.base).sort((a, b) => a.localeCompare(b, 'ru'));
  document.getElementById('hedF').innerHTML = L.map(f => {
    const n = HED.base[f].filter((_, i) => hedChanged(f, i)).length;
    return `<button class="${f === HED.f ? 'on' : ''}" onclick="HED.f='${f}';hedRender()">${HED.crest[f] ? `<img src="${HED.crest[f]}" alt="">` : ''}${hedEsc(f)}${n ? `<span class="ch">изм. ${n}</span>` : ''}</button>`;
  }).join('');
}
function hedRender() {
  if (!HED.base) return;
  if (!HED.f) HED.f = Object.keys(HED.base).sort((a, b) => a.localeCompare(b, 'ru'))[0];
  hedFL();
  const f = HED.f;
  const tb = document.getElementById('trkBtn');
  if (tb) {
    tb.classList.toggle('main', f === '__trk');
    tb.innerHTML = '🏁 Стартовые места на треках' + (trkChanged() ? ' · изменено' : '');
  }
  if (f === '__trk') {
    trkRender();
    return;
  }
  HED.lastF = f; // куда вернуться из треков
  document.getElementById('hedT').innerHTML =
    `<h2 style="font-size:20px;color:#f0c96a;text-transform:none;margin:0 0 12px">${HED.crest[f] ? `<img src="${HED.crest[f]}" style="width:30px;vertical-align:middle;margin-right:8px">` : ''}${hedEsc(f)}</h2>`;
  document.getElementById('hedG').innerHTML = HED.base[f]
    .map((b, i) => {
      const c = hedCur(f, i);
      return `<div class="hc${hedChanged(f, i) ? ' chg' : ''}" id="hc${i}"><div class="im">${cthumb(f, i, HED_THUMB_W)}${c.img ? '<span class="np">новый портрет</span>' : ''}<button class="btn sm" onclick="cedOpen('${f}',${i})">✎ Открыть карту</button><label class="btn sm">🖼 Новый портрет<input type="file" accept="image/*" onchange="if(this.files[0]) cImg('${f}',${i},this.files[0],hedRender); this.value=''"></label>${c.img ? `<button class="btn sm" onclick="hedSet('${f}',${i},'img',null);cput('${f}',${i},{px:null,py:null,pw:null,ph:null,ps:null});hedRender()">убрать портрет</button>` : ''}</div>
    <div class="f"><label>Имя<input value="${hedEsc(c.name)}" oninput="hedSet('${f}',${i},'name',this.value)"></label>
    <div class="nums"><label>Сила<input type="number" min="0" max="9" value="${c.str}" oninput="hedSet('${f}',${i},'str',this.value)"></label><label>Мечи<input type="number" min="0" max="9" value="${c.sw}" oninput="hedSet('${f}',${i},'sw',this.value)"></label><label>Щиты<input type="number" min="0" max="9" value="${c.sh}" oninput="hedSet('${f}',${i},'sh',this.value)"></label></div>
    <label>Свойство<textarea oninput="hedSet('${f}',${i},'text',this.value)">${hedEsc(c.text)}</textarea></label>
    ${hedChanged(f, i) ? `<button class="btn sm" onclick="delete (HED.edits['${f}']||{})[${i}];hedSave();hedRender()">↺ вернуть как было</button>` : ''}</div></div>`;
    })
    .join('');
}
function hedImg(f, i, file) {
  const rd = new FileReader();
  rd.onload = () => {
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1024 / Math.max(im.width, im.height));
      const c = document.createElement('canvas');
      c.width = Math.round(im.width * k);
      c.height = Math.round(im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      hedSet(f, i, 'img', c.toDataURL('image/jpeg', 0.86));
      hedRender();
    };
    im.src = rd.result;
  };
  rd.readAsDataURL(file);
}
function hedExport() {
  const out = { type: 'heroes', game: 'Битва за Средиземье', date: new Date().toISOString(), changes: [] };
  for (const f of Object.keys(HED.base))
    HED.base[f].forEach((b, i) => {
      if (!hedChanged(f, i)) return;
      const c = hedCur(f, i);
      out.changes.push({
        faction: f,
        index: i,
        was: { name: b[0], str: b[1], sw: b[2], sh: b[3], text: b[4] },
        now: { name: c.name, str: +c.str, sw: +c.sw, sh: +c.sh, text: c.text },
        card: ((HED.edits[f] || {})[i] || {}).card || undefined,
        portrait: c.img || undefined
      });
    });
  if (trkChanged()) out.tracks = trkGet();
  if (!out.changes.length && !out.tracks) {
    hedToast('Правок пока нет');
    return;
  }
  hedDownload(out, 'geroi');
  hedToast('Файл скачан: правок ' + out.changes.length + (out.tracks ? ' + треки' : ''));
}
// Сохранить объект файлом <prefix>-<дата>.json
function hedDownload(obj, prefix) {
  const bl = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(bl);
  a.download = prefix + '-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}
// Отдельный файл только с расположением треков (весь порядок, даже без правок).
// Формат тот же, что у файла героев, поэтому его открывает «Загрузить файл героев».
function trkExport() {
  const out = {
    type: 'heroes',
    game: 'Битва за Средиземье',
    date: new Date().toISOString(),
    changes: [],
    tracks: trkGet()
  };
  hedDownload(out, 'treki');
  hedToast('Расположение треков скачано');
}
function hedImport(file) {
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const j = JSON.parse(rd.result);
      if (j.type !== 'heroes' || !Array.isArray(j.changes)) throw 0;
      for (const ch of j.changes) {
        if (!HED.base[ch.faction]) continue;
        HED.edits[ch.faction] = HED.edits[ch.faction] || {};
        HED.edits[ch.faction][ch.index] = { ...ch.now, img: ch.portrait || null };
        if (ch.card) HED.edits[ch.faction][ch.index].card = ch.card;
      }
      if (j.tracks) trkSet(j.tracks);
      hedSave();
      hedRender();
      hedToast('Загружено правок: ' + j.changes.length + (j.tracks ? ' + треки' : ''));
    } catch (e) {
      hedToast('Это не файл героев');
    }
  };
  rd.readAsText(file);
}
// Убрать черновик карт из этого браузера и заново загрузить карты из игры.
// Нужна, когда в редакторе видны старые правки, а в игре карты уже новые. Треки не трогает.
async function hedFromGame() {
  const n = Object.values(HED.edits).reduce((s, e) => s + Object.keys(e || {}).length, 0);
  const ask = n
    ? 'В этом браузере есть черновик правок карт (' +
      n +
      '). Он пропадёт, и карты станут такими, как сейчас в игре. Если правки нужны — сначала нажмите «Скачать файл героев». Продолжить?'
    : 'Загрузить карты заново из игры?';
  if (!confirm(ask)) return;
  HED.edits = {};
  hedSave();
  HED.base = null;
  HED.L = null;
  if (!(await hedLoad())) return;
  await hedLayout();
  if (HED.f !== '__trk' && !HED.base[HED.f]) HED.f = null;
  hedRender();
  hedToast('Карты взяты из игры');
}
function hedReset() {
  HED.edits = {};
  hedSave();
  trkSet(null);
  hedRender();
}
// ---- стартовые места на треках ----
const TRK_KEY = 'ring_track_edits',
  TRK_NM = { arken: 'Аркенстона', palantir: 'Палантира', ring: 'Кольца' };
function trkGet() {
  let e = null;
  try {
    e = JSON.parse(localStorage.getItem(TRK_KEY));
  } catch (_) {}
  const b = HED.trk0 || {},
    out = {};
  for (const k of ['arken', 'palantir', 'ring']) {
    const base = (b[k] || []).slice();
    let cur = e && Array.isArray(e[k]) ? e[k].filter(f => base.includes(f)) : base;
    base.forEach(f => {
      if (!cur.includes(f)) cur.push(f);
    });
    out[k] = cur;
  }
  return out;
}
function trkSet(v) {
  try {
    if (v) localStorage.setItem(TRK_KEY, JSON.stringify(v));
    else localStorage.removeItem(TRK_KEY);
  } catch (_) {}
}
function trkChanged() {
  if (!HED.trk0) return false;
  const c = trkGet();
  return ['arken', 'palantir', 'ring'].some(k => c[k].join('|') !== (HED.trk0[k] || []).join('|'));
}
function trkMove(k, from, to) {
  const c = trkGet();
  const a = c[k];
  if (to < 0 || to >= a.length || from === to) return;
  const [x] = a.splice(from, 1);
  a.splice(to, 0, x);
  trkSet(c);
  hedRender();
}
// Из треков — обратно к картам той фракции, что была открыта до этого
function trkBack() {
  HED.f = HED.lastF || Object.keys(HED.base).sort((a, b) => a.localeCompare(b, 'ru'))[0];
  hedRender();
}
function trkResetOne(k) {
  const c = trkGet();
  c[k] = (HED.trk0[k] || []).slice();
  trkSet(c);
  hedRender();
}
function trkRender() {
  const c = trkGet(),
    b = HED.trk0 || {};
  document.getElementById('hedT').innerHTML =
    '<h2 style="font-size:20px;color:#f0c96a;text-transform:none;margin:0 0 6px">🏁 Стартовые места на треках</h2><p class="note" style="margin:0 0 12px">Перетащите фракцию мышью, а на телефоне — коснитесь, чуть подержите и тяните. Вверху — 1-е место. Фракции, которых нет в партии, пропускаются, остальные сдвигаются вверх. Изменения попадут и в «Скачать файл героев».</p><button class="btn" style="display:inline-block;width:auto;margin:0 8px 12px 0" onclick="trkBack()">← К картам героев</button><button class="btn main" style="display:inline-block;width:auto;margin:0 0 12px" onclick="trkExport()">💾 Скачать расположение треков</button>';
  document.getElementById('hedG').innerHTML =
    '<div class="tk" style="grid-column:1/-1">' +
    ['arken', 'palantir', 'ring']
      .map(
        k =>
          `<div class="col"><h3>Трек ${TRK_NM[k]}${c[k].join('|') !== (b[k] || []).join('|') ? ` <button class="btn sm" style="display:inline-block;width:auto;margin:0 0 0 6px;padding:2px 8px;font-size:12px" onclick="trkResetOne('${k}')">↺ как было</button>` : ''}</h3>` +
          c[k]
            .map(
              (f, i) =>
                `<div class="r${(b[k] || []).indexOf(f) !== i ? ' chg' : ''}" data-k="${k}" data-i="${i}"><b>${i + 1}</b>${HED.crest[f] ? `<img src="${HED.crest[f]}" alt="" draggable="false">` : ''}<span>${hedEsc(f)}</span><button title="Выше" onclick="trkMove('${k}',${i},${i - 1})">▲</button><button title="Ниже" onclick="trkMove('${k}',${i},${i + 1})">▼</button></div>`
            )
            .join('') +
          '</div>'
      )
      .join('') +
    '</div>';
}
async function hedShow(on) {
  const e = document.getElementById('hed');
  if (!on) {
    e.classList.remove('on');
    location.hash = '';
    return;
  }
  if (!(await hedLoad())) return;
  await hedLayout();
  e.classList.add('on');
  location.hash = 'heroes';
  try {
    const st = JSON.parse(sessionStorage.getItem('red_resume'));
    sessionStorage.removeItem('red_resume');
    if (st && st.f && Date.now() - st.t < 120000 && (st.f === '__trk' || HED.base[st.f])) HED.f = st.f;
  } catch (_) {}
  hedRender();
}
if (location.hash === '#heroes') setTimeout(() => hedShow(true), 300);
