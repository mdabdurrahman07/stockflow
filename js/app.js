import { seedIfEmpty } from './seed.js';
import { registerRoute, startRouter } from './router.js';
import { emptyState } from './ui/states.js';
import { showToast } from './ui/toast.js';
import * as storage from './storage.js';
import * as activity from './services/activity.js';
import { renderProducts } from './views/products.js';
import { renderInventory } from './views/inventory.js';
import { renderOrders } from './views/orders.js';

// Placeholder until each module's real view replaces it.
const comingIn = (name, moduleNo) => (outlet) => {
  outlet.innerHTML = emptyState(`${name} is built in Module ${moduleNo}`, 'Navigation, storage and the activity log are ready.');
};

registerRoute('/dashboard', 'Dashboard', comingIn('Dashboard', 6));
registerRoute('/products', 'Products', renderProducts);
registerRoute('/inventory', 'Inventory', renderInventory);
registerRoute('/orders', 'Orders', renderOrders);
registerRoute('/activity', 'Activity log', comingIn('Activity log', 6));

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

if (seedIfEmpty()) showToast('Sample data loaded', 'success');

startRouter({ outletEl: document.getElementById('main'), titleElement: document.getElementById('page-title') });

// Dev helper for testing in the browser console: StockFlow.getActivities()
window.StockFlow = { ...storage, ...activity, showToast };
