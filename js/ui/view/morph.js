// Бережное обновление окна: вместо замены всего содержимого меняются только те узлы,
// которые действительно стали другими. Кнопки, списки и ползунки, которые не поменялись,
// остаются теми же элементами — их можно спокойно нажимать, пока в фоне ходят боты.

function morphHtml(el, html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  morphChildren(el, tpl.content);
}

function morphChildren(dst, src) {
  const want = [...src.childNodes];
  for (let i = 0; i < want.length; i++) {
    const have = dst.childNodes[i];
    if (!have) dst.appendChild(want[i]);
    else if (!sameKind(have, want[i])) dst.replaceChild(want[i], have);
    else morphNode(have, want[i]);
  }
  while (dst.childNodes.length > want.length) dst.removeChild(dst.lastChild);
}

function sameKind(a, b) {
  return a.nodeType === b.nodeType && a.nodeName === b.nodeName;
}

function morphNode(have, want) {
  if (have.nodeType !== 1) {
    if (have.nodeValue !== want.nodeValue) have.nodeValue = want.nodeValue;
    return;
  }
  // элемент, у которого сейчас фокус (поле ввода, список), не трогаем — не сбивать ввод
  if (have === document.activeElement && /^(INPUT|SELECT|TEXTAREA)$/.test(have.tagName)) return;
  for (const a of [...have.attributes]) if (!want.hasAttribute(a.name)) have.removeAttribute(a.name);
  for (const a of [...want.attributes])
    if (have.getAttribute(a.name) !== a.value) have.setAttribute(a.name, a.value);
  if (have.tagName === 'INPUT' && have.type === 'checkbox') have.checked = want.hasAttribute('checked');
  if (have.innerHTML !== want.innerHTML) morphChildren(have, want);
}
