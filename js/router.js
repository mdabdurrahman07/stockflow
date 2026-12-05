import { loadingState, errorState } from './ui/states.js';

const routes = new Map();
let outlet, titleEl;
let firstRender = true;

// render(outlet) may be sync or async
export function registerRoute(path, title, render) {
  routes.set(path, { title, render });
}

async function resolve() {
  const path = location.hash.slice(1) || '/dashboard';
  if (!routes.has(path)) { location.replace('#/dashboard'); return; }
  const { title, render } = routes.get(path);

  document.title = `${title} - StockFlow`;
  titleEl.textContent = title;
  document.querySelectorAll('[data-route]').forEach((a) =>
    a.dataset.route === path ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));

  outlet.innerHTML = loadingState();
  try {
    await render(outlet);
  } catch (err) {
    console.error(err);
    outlet.innerHTML = errorState(err.message);
  }
  if (!firstRender) outlet.focus({ preventScroll: true }); // keyboard and screen-reader users land on the new page
  firstRender = false;
  window.scrollTo(0, 0);
}

export function startRouter({ outletEl, titleElement }) {
  outlet = outletEl;
  titleEl = titleElement;
  window.addEventListener('hashchange', resolve);
  resolve();
}
