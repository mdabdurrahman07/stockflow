import { seedIfEmpty } from './seed.js';
import { registerRoute, startRouter } from './router.js';
import { showToast } from './ui/toast.js';
import { renderProducts } from './views/products.js';
import { renderInventory } from './views/inventory.js';
import { renderOrders } from './views/orders.js';
import { renderDashboard } from './views/dashboard.js';
import { renderActivity } from './views/activity.js';
import { initTheme } from './ui/theme.js';
import * as storage from './storage.js';
import * as activity from './services/activity.js';

registerRoute('/dashboard', 'Dashboard', renderDashboard);
registerRoute('/products', 'Products', renderProducts);
registerRoute('/inventory', 'Inventory', renderInventory);
registerRoute('/orders', 'Orders', renderOrders);
registerRoute('/activity', 'Activity log', renderActivity);

// Mobile menu
const menuBtn = document.getElementById('menu-btn');
const scrim = document.getElementById('scrim');
function setNav(open) {
  document.body.classList.toggle('nav-open', open);
  menuBtn.setAttribute('aria-expanded', String(open));
  scrim.hidden = !open;
}
menuBtn.addEventListener('click', () => setNav(!document.body.classList.contains('nav-open')));
scrim.addEventListener('click', () => setNav(false));
window.addEventListener('hashchange', () => setNav(false));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.body.classList.contains('nav-open')) { setNav(false); menuBtn.focus(); }
});

initTheme(document.getElementById('theme-btn'));
if (seedIfEmpty()) showToast('Sample data loaded', 'success');

startRouter({ outletEl: document.getElementById('main'), titleElement: document.getElementById('page-title') });

// Dev helper for testing in the browser console: StockFlow.getActivities()
window.StockFlow = { ...storage, ...activity, showToast };
