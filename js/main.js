// Запуск: восстановление вида после автообновления, загрузка партии, показ после загрузки картинок. Подключается последним.
// ---- при автообновлении сохраняем, что было открыто у игрока, и возвращаем после перезагрузки ----
function uiSnap() {
  const bo = document.getElementById('bookov');
  const st = {
    MENU,
    psTab,
    focus,
    battleMin,
    LOGFULL,
    L2Z,
    view: [s, tx, ty],
    book: !!(bo && bo.style.display !== 'none'),
    t: Date.now()
  };
  try {
    sessionStorage.setItem('ui_resume', JSON.stringify(st));
  } catch (e) {}
}
function uiRestore() {
  let st = null;
  try {
    st = JSON.parse(sessionStorage.getItem('ui_resume'));
    sessionStorage.removeItem('ui_resume');
  } catch (e) {}
  if (!st || Date.now() - st.t > 120000) return;
  if (st.view) {
    [s, tx, ty] = st.view;
    window._viewRestored = true;
  }
  for (const f of [
    () => {
      MENU = st.MENU ?? MENU;
    },
    () => {
      psTab = st.psTab ?? psTab;
    },
    () => {
      focus = st.focus ?? focus;
    },
    () => {
      battleMin = !!st.battleMin;
    }
  ])
    try {
      f();
    } catch (e) {}
  setTimeout(() => {
    try {
      LOGFULL = !!st.LOGFULL;
    } catch (e) {}
    try {
      L2Z = st.L2Z ?? null;
    } catch (e) {}
    try {
      render();
    } catch (e) {}
  }, 0);
  if (st.book)
    setTimeout(() => {
      try {
        openBook();
      } catch (e) {}
    }, 50);
}
(function boot() {
  const m = location.hash.match(/room=([A-Z0-9]+)/i);
  if (m) {
    const room = m[1].toUpperCase();
    if (lsGet('ring_role') === 'host' && lsGet('ring_room') === room) {
      NET.on = true;
      NET.room = room;
      G = load();
      if (G && G.round === 1 && G.phase === 'build') startPlan();
      hostRoom(room);
    } else {
      NET.on = true;
      NET.room = room;
      G = load();
      joinRoom(room);
    }
  } else {
    G = load();
  }
  // старые сохранения: первый раунд начинался с покупок — переводим сразу в приказы
  if (G && G.round === 1 && G.phase === 'build' && (!NET.on || NET.host)) startPlan();
  uiRestore();
  render();
})();
// хост пишет ссылку в адресную строку
const _hostRoom = hostRoom;
hostRoom = function (r) {
  _hostRoom(r);
  if (!location.hash.includes(NET.room)) history.replaceState(null, '', '#room=' + NET.room);
};

// ---- показываем всё разом: ждём карту, рамки, значки и шрифты ----
(function waitAssets() {
  // для показа ждём только лёгкую карту, рамки (svg) и шрифты; остальные картинки догружаются в фоне,
  // полная карта подменяет лёгкую, как только скачается — вид после загрузки тот же
  const urls = new Set(),
    rest = new Set();
  const add = u => {
    if (!u || u.startsWith('data:') || u.startsWith('#')) return;
    (/\.svg$/.test(u) ? urls : rest).add(u);
  };
  // картинки из стилей (css/game.css): пути считаем относительно файла стилей
  for (const ss of document.styleSheets) {
    let rules = [];
    try {
      rules = [...ss.cssRules];
    } catch (e) {
      continue;
    }
    const base = ss.href || location.href;
    for (const r of rules) {
      (r.cssText.match(/url\("?([^)"]+)"?\)/g) || []).forEach(u => {
        const p = u.replace(/^url\("?|"?\)$/g, '');
        if (p.startsWith('#') || p.startsWith('data:')) return;
        const abs = new URL(p, base);
        if (abs.origin !== location.origin) return;
        add(abs.pathname.replace(/^.*?\/(ui\/)/, '$1').replace(/^\//, '') + abs.search);
      });
    }
  }
  document.querySelectorAll('img[src]').forEach(i => add(i.getAttribute('src')));
  document.querySelectorAll('image').forEach(i => add(i.getAttribute('href')));
  urls.add('map_lo.jpg?v=83942157');
  const one = u =>
    new Promise(r => {
      const im = new Image();
      im.onload = () => {
        (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(r);
      };
      im.onerror = r;
      im.src = u;
    });
  const all = [...urls].map(one);
  if (document.fonts && document.fonts.ready)
    all.push(Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]));
  const full = () => {
    const im = new Image();
    im.onload = () => {
      (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => {
        const m = document.getElementById('mapimg');
        m && m.setAttribute('href', 'map.jpg?v=a1d1c87f');
      });
    };
    im.src = 'map.jpg?v=a1d1c87f';
  };
  let done = false;
  const show = () => {
    if (done) return;
    done = true;
    document.body.classList.add('ready');
    try {
      const tb = document.getElementById('tban');
      tb && tb.remove();
      if (G && !G.gate && !G.battle) {
        lastTurnKey = '';
        turnBanner();
      }
    } catch (e) {}
    setTimeout(() => {
      const b = document.getElementById('boot');
      b && b.remove();
    }, 600);
    full();
    [...rest].forEach(u => {
      const im = new Image();
      im.src = u;
    });
  };
  Promise.all(all).then(show);
  setTimeout(show, 4000);
  // сетевая библиотека — в фоне, после показа
  setTimeout(() => loadPeer(), 300);
})();
