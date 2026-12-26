// Сохранение партии в файл и загрузка из файла
// ===== сохранение партии в файл =====
function saveFile() {
  if (!G) return;
  const d = new Date(),
    z = n => String(n).padStart(2, '0');
  const name = `bitva-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-raund${G.round}.json`;
  const blob = new Blob([JSON.stringify({ game: 'bitva-za-sredizemye', v: 1, saved: d.toISOString(), G })], {
    type: 'application/json'
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
  msg = `Партия сохранена в файл «${name}». Открыть её можно на любом устройстве: «Загрузить партию из файла» на главном экране.`;
  renderAlert();
}
function loadFile() {
  const i = document.createElement('input');
  i.type = 'file';
  i.accept = '.json,application/json';
  i.onchange = () => {
    const f = i.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      let o = null;
      try {
        o = JSON.parse(r.result);
      } catch (e) {}
      const g = o && (o.G || o);
      if (!g || !g.units || g.units.length !== N || !g.players) {
        msg = 'Этот файл не подходит: это не сохранённая партия или она сделана на другой карте.';
        renderAlert();
        return;
      }
      g.gate = null;
      G = g;
      focus = null;
      save();
      render();
      msg = `Партия загружена: раунд ${G.round}.`;
      renderAlert();
    };
    r.readAsText(f);
  };
  i.click();
}
