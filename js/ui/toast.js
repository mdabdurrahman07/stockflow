export function showToast(message, type = 'info', duration = 3500) {
  const root = document.getElementById('toast-root');
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.textContent = message; // textContent, never innerHTML
  root.appendChild(el);
  setTimeout(() => el.remove(), duration);
}
