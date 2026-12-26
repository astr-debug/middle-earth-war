// Перевод старых сохранений и черновиков на новые названия (Нуминор → Нуменор)
try {
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i),
      v = localStorage.getItem(k);
    if (v && v.indexOf('Нуминор') >= 0) localStorage.setItem(k, v.split('Нуминор').join('Нуменор'));
  }
} catch (e) {}
