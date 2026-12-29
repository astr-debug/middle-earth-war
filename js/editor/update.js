// Автообновление редактора
// ===== Автообновление: сравниваем версию страницы с version.json на сайте =====
const BUILD = '20261230001527';
(function () {
  let shown = false;
  function inGame() {
    try {
      return (
        typeof G !== 'undefined' &&
        G &&
        G.phase &&
        G.phase !== 'over' &&
        !(
          document.getElementById('menu') &&
          getComputedStyle(document.getElementById('menu')).display !== 'none'
        )
      );
    } catch (e) {
      return false;
    }
  }
  function go(v) {
    try {
      sessionStorage.setItem(
        'red_resume',
        JSON.stringify({ f: (window.HED && HED.f) || null, t: Date.now() })
      );
    } catch (e) {}
    const u = new URL(location.href);
    if (u.searchParams.get('v') === v) {
      banner(v);
      return;
    }
    u.searchParams.set('v', v);
    location.replace(u.toString());
  }
  function banner(v) {
    if (shown) return;
    shown = true;
    const d = document.createElement('div');
    d.id = 'updbar';
    d.style.cssText =
      'position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:99990;background:#3d2e09;border:1px solid #d9b800;color:#fff3c4;font:600 14px Georgia,serif;padding:8px 14px;border-radius:10px;box-shadow:0 4px 14px rgba(0,0,0,.6);display:flex;gap:10px;align-items:center';
    d.innerHTML =
      'Вышло обновление игры <button style="font:600 14px Georgia,serif;padding:4px 12px;border-radius:8px;border:1px solid #d9b800;background:#6b5212;color:#fff;cursor:pointer">Обновить</button><span style="cursor:pointer;opacity:.7">✕</span>';
    d.querySelector('button').onclick = () => {
      try {
        if (typeof save === 'function') save();
      } catch (e) {}
      go(v);
    };
    d.querySelector('span').onclick = () => d.remove();
    document.body.appendChild(d);
  }
  async function check() {
    try {
      const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return;
      const j = await r.json();
      if (j && j.v && j.v !== BUILD) {
        banner(j.v);
      }
    } catch (e) {}
  }
  window.addEventListener('load', () => setTimeout(check, 1500));
  setInterval(check, 3 * 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) check();
  });
})();
