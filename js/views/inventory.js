import { getProducts, getProductById, getStockStatus } from '../services/products.js';
import { adjustStock, setLowStockThreshold, getInventorySummary } from '../services/inventory.js';
import { getAdjustments } from '../services/stockHistory.js';
import { escapeHtml, formatDateTime, debounce } from '../utils.js';
import { emptyState } from '../ui/states.js';
import { field, openFormModal } from '../ui/form.js';

const filters = { search: '', status: '', histProduct: '' }; // survives navigation
const STATUS = { ok: ['In stock', 'badge-ok'], low: ['Low stock', 'badge-warn'], out: ['Out of stock', 'badge-danger'] };
const RANK = { out: 0, low: 1, ok: 2 };
const STATUS_FILTERS = [['', 'All statuses'], ['attention', 'Needs attention'], ['low', 'Low stock'], ['out', 'Out of stock'], ['ok', 'In stock']];
const TYPE_LABEL = { initial: 'Initial stock', increase: 'Increase', decrease: 'Decrease', order: 'Order placed', order_cancel: 'Order cancelled' };
const REASONS = ['Restock', 'Damaged goods', 'Customer return', 'Stock count correction', 'Lost or expired'];

export function renderInventory(outlet) {
  outlet.innerHTML = `
    <div id="i-summary"></div>
    <div class="toolbar">
      <input type="search" id="i-search" placeholder="Search name or SKU" aria-label="Search inventory" value="${escapeHtml(filters.search)}">
      <select id="i-status" aria-label="Filter by stock status">
        ${STATUS_FILTERS.map(([v, l]) => `<option value="${v}"${v === filters.status ? ' selected' : ''}>${l}</option>`).join('')}
      </select>
    </div>
    <div id="i-list"></div>
    <h2 class="section-title">Adjustment history</h2>
    <div class="toolbar"><select id="i-hist" aria-label="Filter history by product"></select></div>
    <div id="i-history"></div>`;
  const $ = (sel) => outlet.querySelector(sel);

  function renderSummary() {
    const s = getInventorySummary();
    $('#i-summary').innerHTML = `
      ${s.low + s.out ? `<div class="banner" role="status"><span><strong>${s.out}</strong> out of stock, <strong>${s.low}</strong> running low.</span>
        <button class="btn" data-action="attention">Show these products</button></div>` : ''}
      <dl class="stats">
        <div><dt>Products</dt><dd>${s.total}</dd></div><div><dt>In stock</dt><dd>${s.ok}</dd></div>
        <div><dt>Low stock</dt><dd>${s.low}</dd></div><div><dt>Out of stock</dt><dd>${s.out}</dd></div>
      </dl>`;
  }

  function renderList() {
    const q = filters.search.trim().toLowerCase();
    const matches = (p) => {
      const s = getStockStatus(p);
      const statusOk = !filters.status || (filters.status === 'attention' ? s !== 'ok' : s === filters.status);
      return statusOk && (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
    };
    const rows = getProducts().filter(matches)
      .sort((a, b) => RANK[getStockStatus(a)] - RANK[getStockStatus(b)] || a.name.localeCompare(b.name));
    if (!rows.length) {
      $('#i-list').innerHTML = getProducts().length
        ? emptyState('No products match these filters', 'Try another search or status.')
        : emptyState('No products to track', 'Add products first, then manage their stock here.');
      return;
    }
    $('#i-list').innerHTML = `<div class="table-wrap"><table class="table">
      <thead><tr><th>Product</th><th class="num">Stock</th><th class="num">Threshold</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>${rows.map((p) => {
        const [label, cls] = STATUS[getStockStatus(p)];
        return `<tr>
          <td data-label="Product"><strong>${escapeHtml(p.name)}</strong><br><span class="muted">${escapeHtml(p.sku)}</span></td>
          <td data-label="Stock" class="num">${p.stock}</td>
          <td data-label="Threshold" class="num">${p.lowStockThreshold}</td>
          <td data-label="Status"><span class="badge ${cls}">${label}</span></td>
          <td data-label="Actions" class="actions">
            <button class="btn" data-action="adjust" data-id="${p.id}" aria-label="Adjust stock of ${escapeHtml(p.name)}">Adjust stock</button>
            <button class="btn" data-action="threshold" data-id="${p.id}" aria-label="Set threshold for ${escapeHtml(p.name)}">Threshold</button>
          </td></tr>`;
      }).join('')}</tbody></table></div>`;
  }

  function renderHistory() {
    const products = getProducts();
    if (!products.some((p) => p.id === filters.histProduct)) filters.histProduct = '';
    $('#i-hist').innerHTML = `<option value="">All products</option>` + products
      .map((p) => `<option value="${p.id}"${p.id === filters.histProduct ? ' selected' : ''}>${escapeHtml(p.name)}</option>`).join('');
    const rows = getAdjustments({ productId: filters.histProduct, limit: 50 });
    if (!rows.length) {
      $('#i-history').innerHTML = emptyState('No adjustments yet', 'Stock changes made here and by orders will be listed here.');
      return;
    }
    $('#i-history').innerHTML = `<div class="table-wrap"><table class="table">
      <thead><tr><th>When</th><th>Product</th><th>Type</th><th class="num">Change</th><th class="num">Before</th><th class="num">After</th><th>Reason</th></tr></thead>
      <tbody>${rows.map((a) => `<tr>
        <td data-label="When">${formatDateTime(a.timestamp)}</td>
        <td data-label="Product">${escapeHtml(a.productName)}<br><span class="muted">${escapeHtml(a.sku)}</span></td>
        <td data-label="Type">${TYPE_LABEL[a.type] ?? escapeHtml(a.type)}</td>
        <td data-label="Change" class="num ${a.change > 0 ? 'change-pos' : 'change-neg'}">${a.change > 0 ? '+' : ''}${a.change}</td>
        <td data-label="Before" class="num">${a.previousStock}</td>
        <td data-label="After" class="num">${a.newStock}</td>
        <td data-label="Reason">${escapeHtml(a.reason)}</td></tr>`).join('')}</tbody></table></div>
      <p class="muted">Showing the latest ${rows.length} entries.</p>`;
  }

  function refreshAll() { renderSummary(); renderList(); renderHistory(); }

  function openAdjust(id) {
    const p = getProductById(id);
    if (!p) return;
    openFormModal({
      title: 'Adjust stock',
      submitLabel: 'Save adjustment',
      html: `<p><strong>${escapeHtml(p.name)}</strong> <span class="muted">${escapeHtml(p.sku)}</span><br>Current stock: <strong>${p.stock}</strong></p>
        <fieldset class="field"><legend>Action</legend>
          <label class="radio"><input type="radio" name="direction" value="increase" checked> Increase</label>
          <label class="radio"><input type="radio" name="direction" value="decrease"> Decrease</label>
          <p class="error" id="e-direction" role="alert"></p></fieldset>
        ${field('quantity', 'Quantity', 'type="number" step="1" min="1" required')}
        ${field('reason', 'Reason', 'type="text" maxlength="100" list="i-reasons" required')}
        <datalist id="i-reasons">${REASONS.map((r) => `<option value="${r}">`).join('')}</datalist>
        <p class="preview" id="i-preview" aria-live="polite"></p>`,
      onMount: (form) => {
        const update = () => {
          const q = Number(form.elements.quantity.value);
          const out = form.querySelector('#i-preview');
          if (!Number.isInteger(q) || q <= 0) { out.textContent = ''; return; }
          const next = p.stock + (form.elements.direction.value === 'increase' ? q : -q);
          out.textContent = next < 0 ? `Not possible: only ${p.stock} in stock.` : `New stock will be ${next}.`;
        };
        form.addEventListener('input', update);
      },
      onSubmit: (data) => { const u = adjustStock(id, data); return `"${u.name}" now has ${u.stock} in stock`; },
      onSuccess: refreshAll,
    });
  }

  function openThreshold(id) {
    const p = getProductById(id);
    if (!p) return;
    openFormModal({
      title: 'Low-stock threshold',
      submitLabel: 'Save threshold',
      html: `<p><strong>${escapeHtml(p.name)}</strong> <span class="muted">${escapeHtml(p.sku)}</span><br>Current stock: <strong>${p.stock}</strong></p>
        ${field('lowStockThreshold', 'Flag as low stock at or below', 'type="number" step="1" min="0" required', p.lowStockThreshold)}`,
      onSubmit: (data) => { setLowStockThreshold(id, data.lowStockThreshold); return `Threshold updated for "${p.name}"`; },
      onSuccess: refreshAll,
    });
  }

  $('#i-search').addEventListener('input', debounce((e) => { filters.search = e.target.value; renderList(); }, 200));
  $('#i-status').addEventListener('change', (e) => { filters.status = e.target.value; renderList(); });
  $('#i-hist').addEventListener('change', (e) => { filters.histProduct = e.target.value; renderHistory(); });
  outlet.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const { action, id } = btn.dataset;
    if (action === 'adjust') openAdjust(id);
    else if (action === 'threshold') openThreshold(id);
    else if (action === 'attention') { filters.status = 'attention'; $('#i-status').value = 'attention'; renderList(); }
  });

  refreshAll();
}
