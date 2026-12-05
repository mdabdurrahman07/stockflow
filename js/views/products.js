import {
  getProducts, queryProducts, getCategories, getProductById, createProduct, updateProduct,
  deleteProduct, SORT_OPTIONS,
} from '../services/products.js';
import { escapeHtml, formatCurrency, debounce } from '../utils.js';
import { emptyState } from '../ui/states.js';
import { confirmDialog } from '../ui/modal.js';
import { field, openFormModal } from '../ui/form.js';
import { stockBadge } from '../ui/badges.js';
import { showToast } from '../ui/toast.js';
import { downloadFile, datedName } from '../ui/download.js';
import { productsCSV } from '../services/csv.js';
import { openImportDialog } from './productImport.js';

const filters = { search: '', category: '', sort: 'name-asc' }; // survives navigation

export function renderProducts(outlet) {
  outlet.innerHTML = `
    <div class="toolbar">
      <input type="search" id="p-search" placeholder="Search name or SKU" aria-label="Search products" value="${escapeHtml(filters.search)}">
      <select id="p-category" aria-label="Filter by category"></select>
      <select id="p-sort" aria-label="Sort products">
        ${SORT_OPTIONS.map(([v, l]) => `<option value="${v}"${v === filters.sort ? ' selected' : ''}>${l}</option>`).join('')}
      </select>
      <button class="btn" id="p-import">Import CSV</button>
      <button class="btn" id="p-export">Export CSV</button>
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
      <tbody>${rows.map((p) => `<tr>
          <td data-label="Product"><strong>${escapeHtml(p.name)}</strong><br><span class="muted">${escapeHtml(p.sku)}</span></td>
          <td data-label="Category">${escapeHtml(p.category)}</td>
          <td data-label="Price" class="num">${formatCurrency(p.price)}</td>
          <td data-label="Stock" class="num">${p.stock}</td>
          <td data-label="Status">${stockBadge(p)}</td>
          <td data-label="Actions" class="actions">
            <button class="btn" data-action="edit" data-id="${p.id}" aria-label="Edit ${escapeHtml(p.name)}">Edit</button>
            <button class="btn btn-danger-outline" data-action="delete" data-id="${p.id}" aria-label="Delete ${escapeHtml(p.name)}">Delete</button>
          </td></tr>`).join('')}</tbody></table></div>`;
  }

  function openForm(product = null) {
    const isEdit = Boolean(product);
    const v = product ?? { name: '', sku: '', category: '', price: '', stock: 0, lowStockThreshold: 10 };
    openFormModal({
      title: isEdit ? 'Edit product' : 'Add product',
      submitLabel: isEdit ? 'Save changes' : 'Add product',
      html: `${field('name', 'Name', 'type="text" maxlength="80" required', v.name)}
        ${field('sku', 'SKU', 'type="text" maxlength="30" required', v.sku, 'Letters, numbers and hyphens. Must be unique.')}
        ${field('category', 'Category', 'type="text" list="p-cats" required', v.category)}
        <datalist id="p-cats">${getCategories().map((c) => `<option value="${escapeHtml(c)}">`).join('')}</datalist>
        ${field('price', 'Price (USD)', 'type="number" step="0.01" min="0" inputmode="decimal" required', v.price)}
        ${isEdit
          ? `<p class="muted">Current stock: <strong>${v.stock}</strong>. Change stock from the Inventory page.</p>`
          : field('stock', 'Starting stock', 'type="number" step="1" min="0" required', v.stock)}
        ${field('lowStockThreshold', 'Low-stock threshold', 'type="number" step="1" min="0" required', v.lowStockThreshold, 'Flagged as low stock at this number or below.')}`,
      onSubmit: (data) => {
        const saved = isEdit ? updateProduct(product.id, data) : createProduct(data);
        return isEdit ? `Saved changes to "${saved.name}"` : `Added "${saved.name}"`;
      },
      onSuccess: () => { refreshCategories(); renderList(); },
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
  $('#p-export').addEventListener('click', () => downloadFile(datedName('products'), productsCSV()));
  $('#p-import').addEventListener('click', () => openImportDialog(() => { refreshCategories(); renderList(); }));
  $('#p-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    if (btn.dataset.action === 'edit') openForm(getProductById(btn.dataset.id));
    else handleDelete(btn.dataset.id);
  });

  refreshCategories();
  renderList();
}
