export function stampHanko(container, label = '合格') {
  const el = document.createElement('div');
  el.className = 'hanko';
  el.textContent = label;
  container.appendChild(el);
  el.addEventListener('animationend', () => el.remove(), { once: true });
  return el;
}
