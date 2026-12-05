import { getDashboardStats } from '../services/analytics.js';
import { escapeHtml, formatCurrency, formatDateTime } from '../utils.js';
import { emptyState } from '../ui/states.js';
import { stockBadge, orderBadge } from '../ui/badges.js';

const table = (head, rows) =>
  `<div class="table-wrap"><table class="table"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;

export function renderDashboard(outlet) {
  const s = getDashboardStats();

  const lowStock = s.lowStock.length
    ? table('<th>Product</th><th class="num">Stock</th><th>Status</th>', s.lowStock.slice(0, 6).map((p) => `<tr>
        <td data-label="Product"><strong>${escapeHtml(p.name)}</strong><br><span class="muted">${escapeHtml(p.sku)}</span></td>
        <td data-label="Stock" class="num">${p.stock}</td><td data-label="Status">${stockBadge(p)}</td></tr>`).join(''))
    : emptyState('All stocked up', 'No product is at or below its low-stock threshold.');

  const recent = s.recentOrders.length
    ? table('<th>Order</th><th>Customer</th><th class="num">Total</th><th>Status</th>', s.recentOrders.map((o) => `<tr>
        <td data-label="Order"><strong>${escapeHtml(o.number)}</strong><br><span class="muted">${formatDateTime(o.createdAt)}</span></td>
        <td data-label="Customer">${escapeHtml(o.customerName)}</td>
        <td data-label="Total" class="num">${formatCurrency(o.total)}</td><td data-label="Status">${orderBadge(o.status)}</td></tr>`).join(''))
    : emptyState('No orders yet', 'Create an order and it will show up here.');

  const top = s.topSelling.length
    ? table('<th>Product</th><th class="num">Units sold</th><th class="num">Revenue</th>', s.topSelling.map((t) => `<tr>
        <td data-label="Product"><strong>${escapeHtml(t.name)}</strong><br><span class="muted">${escapeHtml(t.sku)}</span></td>
        <td data-label="Units sold" class="num">${t.units}</td><td data-label="Revenue" class="num">${formatCurrency(t.revenue)}</td></tr>`).join(''))
    : emptyState('No sales yet', 'Top sellers appear once orders are placed.');

  outlet.innerHTML = `
    <dl class="stats">
      <div><dt>Total products</dt><dd>${s.totalProducts}</dd></div>
      <div><dt>Total orders</dt><dd>${s.totalOrders}</dd></div>
      <div><dt>Total revenue</dt><dd>${formatCurrency(s.totalRevenue)}</dd></div>
      <div><dt>Low-stock products</dt><dd>${s.lowStock.length}</dd></div>
    </dl>
    <p class="muted">Revenue and top sellers leave out cancelled orders${s.cancelledOrders ? ` (${s.cancelledOrders} so far)` : ''}.</p>
    <div class="dash-grid">
      <section aria-labelledby="d-low"><h2 class="section-title" id="d-low">Low-stock products</h2>${lowStock}
        <a class="link-more" href="#/inventory">Go to inventory</a></section>
      <section aria-labelledby="d-recent"><h2 class="section-title" id="d-recent">Recent orders</h2>${recent}
        <a class="link-more" href="#/orders">All orders</a></section>
      <section aria-labelledby="d-top"><h2 class="section-title" id="d-top">Top-selling products</h2>${top}</section>
    </div>`;
}
