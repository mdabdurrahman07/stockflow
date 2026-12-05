import { load, save, KEYS } from '../storage.js';

// Saved choice wins; otherwise follow the operating system setting.
export function initTheme(button) {
  const root = document.documentElement;
  const apply = (theme) => {
    root.dataset.theme = theme;
    button.setAttribute('aria-pressed', String(theme === 'dark'));
  };
  const stored = load(KEYS.THEME, null);
  apply(stored ?? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  button.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    apply(next);
    save(KEYS.THEME, next);
  });
}
