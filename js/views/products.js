import {
  getProducts, queryProducts, getCategories, getProductById, createProduct, updateProduct,
  deleteProduct, getStockStatus, ValidationError, SORT_OPTIONS,
} from '../services/products.js';
import { escapeHtml, formatCurrency, debounce } from '../utils.js';
import { emptyState } from '../ui/states.js';
import { openModal, confirmDialog } from '../ui/modal.js';
import { showToast } from '../ui/toast.js';

const filters = { search: '', category: '', sort: 'name-asc' }; // survives navigation
const STATUS = { ok: ['In stock', 'badge-ok'], low: ['Low stock', 'badge-warn'], out: ['Out of stock', 'badge-danger'] };

export function renderProducts(outlet) {
  outlet.innerHTML = `
    <div class="toolbar">
      <input type="search" id="p-search" placeholder="Search name or SKU" aria-label="Search products" value="${escapeHtml(filters.search)}">
      <select id="p-category" aria-label="Filter by category"></select>
      <select id="p-sort" aria-label="Sort products">
        ${SORT_OPTIONS.map(([v, l]) => `<option value="${v}"${v === filters.sort ? ' selected' : ''}>${l}</option>`).join('')}
      </select>
      <button class="btn btn-primary" id="p-add">Add product</button>
    </div>
    <div id="p-list"></div>`;
  const $ = (sel) => outlet.querySelector(sel);

  function refreshCategories() {
    const cats = getCategories();
    if (!cats.includes(filters.category)) filters.category = '';
    $('#p-category').innerHTML = `<option value="">All categories</option>` +
      cats.map((c) => `<option value="${escapeHtml(c)}"${c === filters.category ? ' selected' : ''}>${escapeHtml(c)}</option>`).join('');
  }

  function renderList() {
    const rows = queryProducts(filters);
    if (!rows.length) {
      $('#p-list').innerHTML = getProducts().length
        ? emptyState('No products match your search', 'Try a different keyword or clear the category filter.')
        : emptyState('No products yet', 'Select "Add product" to create your first one.');
      return;
    }
    $('#p-list').innerHTML = `<div class="table-wrap"><table class="table">
      <thead><tr><th>Product</th><th>Category</th><th class="num">Price</th><th class="num">Stock</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>${rows.map((p) => {
        const [label, cls] = STATUS[getStockStatus(p)];
        return `<tr>
          <td data-label="Product"><strong>${escapeHtml(p.name)}</strong><br><span class="muted">${escapeHtml(p.sku)}</span></td>
          <td data-label="Category">${escapeHtml(p.category)}</td>
          <td data-label="Price" class="num">${formatCurrency(p.price)}</td>
          <td data-label="Stock" class="num">${p.stock}</td>
          <td data-label="Status"><span class="badge ${cls}">${label}</span></td>
          <td data-label="Actions" class="actions">
            <button class="btn" data-action="edit" data-id="${p.id}" aria-label="Edit ${escapeHtml(p.name)}">Edit</button>
            <button class="btn btn-danger-outline" data-action="delete" data-id="${p.id}" aria-label="Delete ${escapeHtml(p.name)}">Delete</button>
          </td></tr>`;
      }).join('')}</tbody></table></div>`;
  }

  const field = (name, label, attrs, value, hint = '') => `
    <div class="field"><label for="f-${name}">${label}</label>
      <input id="f-${name}" name="${name}" ${attrs} value="${escapeHtml(value)}">
      ${hint ? `<p class="hint">${hint}</p>` : ''}<p class="error" id="e-${name}" role="alert"></p></div>`;

  function openForm(product = null) {
    const isEdit = Boolean(product);
    const v = product ?? { name: '', sku: '', category: '', price: '', stock: 0, lowStockThreshold: 10 };
    const modal = openModal(isEdit ? 'Edit product' : 'Add product');
    modal.body.innerHTML = `<form novalidate>
      ${field('name', 'Name', 'type="text" maxlength="80" required', v.name)}
      ${field('sku', 'SKU', 'type="text" maxlength="30" required', v.sku, 'Letters, numbers and hyphens. Must be unique.')}
      ${field('category', 'Category', 'type="text" list="p-cats" required', v.category)}
      <datalist id="p-cats">${getCategories().map((c) => `<option value="${escapeHtml(c)}">`).join('')}</datalist>
      ${field('price', 'Price (USD)', 'type="number" step="0.01" min="0" inputmode="decimal" required', v.price)}
      ${isEdit
        ? `<p class="muted">Current stock: <strong>${v.stock}</strong>. Change stock from the Inventory page.</p>`
        : field('stock', 'Starting stock', 'type="number" step="1" min="0" required', v.stock)}
      ${field('lowStockThreshold', 'Low-stock threshold', 'type="number" step="1" min="0" required', v.lowStockThreshold, 'Flagged as low stock at this number or below.')}
      <div class="modal-actions"><button type="button" class="btn" data-close>Cancel</button>
      <button type="submit" class="btn btn-primary">${isEdit ? 'Save changes' : 'Add product'}</button></div></form>`;

    const form = modal.body.querySelector('form');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      form.querySelectorAll('.error').forEach((p) => { p.textContent = ''; });
      form.querySelectorAll('[aria-invalid]').forEach((i) => i.removeAttribute('aria-invalid'));
      try {
        const saved = isEdit ? updateProduct(product.id, Object.fromEntries(new FormData(form)))
                             : createProduct(Object.fromEntries(new FormData(form)));
        modal.close();
        showToast(isEdit ? `Saved changes to "${saved.name}"` : `Added "${saved.name}"`, 'success');
        refreshCategories();
        renderList();
      } catch (err) {
        if (!(err instanceof ValidationError)) { console.error(err); showToast(err.message, 'error'); return; }
        Object.entries(err.errors).forEach(([name, msg]) => {
          form.querySelector(`#e-${name}`).textContent = msg;
          form.querySelector(`#f-${name}`).setAttribute('aria-invalid', 'true');
        });
        form.querySelector('[aria-invalid]')?.focus();
      }
    });
  }

  async function handleDelete(id) {
    const p = getProductById(id);
    if (!p) return;
    const ok = await confirmDialog({
      title: 'Delete this product?',
      message: `"${p.name}" (${p.sku}) will be permanently removed. This cannot be undone.`,
      confirmLabel: 'Delete product',
    });
    if (!ok) return;
    try {
      deleteProduct(id);
      showToast(`Deleted "${p.name}"`, 'success');
      refreshCategories();
      renderList();
    } catch (err) { console.error(err); showToast(err.message, 'error'); }
  }

  $('#p-search').addEventListener('input', debounce((e) => { filters.search = e.target.value; renderList(); }, 200));
  $('#p-category').addEventListener('change', (e) => { filters.category = e.target.value; renderList(); });
  $('#p-sort').addEventListener('change', (e) => { filters.sort = e.target.value; renderList(); });
  $('#p-add').addEventListener('click', () => openForm());
  $('#p-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    if (btn.dataset.action === 'edit') openForm(getProductById(btn.dataset.id));
    else handleDelete(btn.dataset.id);
  });

  refreshCategories();
  renderList();
}
