import { getProducts, getProductById } from '../services/products.js';
import { getOrders, queryOrders, getOrderById, createOrder, updateOrderStatus, cancelOrder, getAllowedTransitions, STATUS_LIST } from '../services/orders.js';
import { escapeHtml, formatCurrency, formatDateTime, debounce } from '../utils.js';
import { emptyState } from '../ui/states.js';
import { openModal, confirmDialog } from '../ui/modal.js';
import { field, openFormModal } from '../ui/form.js';
import { showToast } from '../ui/toast.js';
import { downloadFile, datedName } from '../ui/download.js';
import { ordersCSV } from '../services/csv.js';

const filters = { search: '', status: '' }; // survives navigation
const BADGE = { Pending: 'badge-warn', Processing: 'badge-info', Completed: 'badge-ok', Cancelled: 'badge-danger' };
const statusBadge = (s) => `<span class="badge ${BADGE[s]}">${s}</span>`;

export function renderOrders(outlet) {
  outlet.innerHTML = `
    <div class="toolbar">
      <input type="search" id="o-search" placeholder="Search order number or customer" aria-label="Search orders" value="${escapeHtml(filters.search)}">
      <select id="o-status" aria-label="Filter by status">
        <option value="">All statuses</option>
        ${STATUS_LIST.map((s) => `<option${s === filters.status ? ' selected' : ''}>${s}</option>`).join('')}
      </select>
      <button class="btn" id="o-export">Export CSV</button>
      <button class="btn btn-primary" id="o-new">New order</button>
    </div>
    <div id="o-list"></div>`;
  const $ = (sel) => outlet.querySelector(sel);

  function renderList() {
    const rows = queryOrders(filters);
    if (!rows.length) {
      $('#o-list').innerHTML = getOrders().length
        ? emptyState('No orders match your search', 'Try another keyword or status.')
        : emptyState('No orders yet', 'Select "New order" to create the first one.');
      return;
    }
    $('#o-list').innerHTML = `<div class="table-wrap"><table class="table">
      <thead><tr><th>Order</th><th>Customer</th><th>Date</th><th class="num">Items</th><th class="num">Total</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>${rows.map((o) => `<tr>
        <td data-label="Order"><strong>${escapeHtml(o.number)}</strong></td>
        <td data-label="Customer">${escapeHtml(o.customerName)}</td>
        <td data-label="Date">${formatDateTime(o.createdAt)}</td>
        <td data-label="Items" class="num">${o.items.reduce((n, i) => n + i.quantity, 0)}</td>
        <td data-label="Total" class="num">${formatCurrency(o.total)}</td>
        <td data-label="Status">${statusBadge(o.status)}</td>
        <td data-label="Actions" class="actions"><button class="btn" data-id="${o.id}" aria-label="View order ${escapeHtml(o.number)}">View</button></td>
      </tr>`).join('')}</tbody></table></div>`;
  }

  function openDetails(id) {
    const o = getOrderById(id);
    if (!o) return;
    const modal = openModal(`Order ${o.number}`);
    modal.body.closest('dialog').classList.add('wide');
    const allowed = getAllowedTransitions(o.status);
    const next = allowed.filter((s) => s !== 'Cancelled');
    modal.body.innerHTML = `
      <p>${statusBadge(o.status)} <span class="muted">${formatDateTime(o.createdAt)}</span></p>
      <p>Customer: <strong>${escapeHtml(o.customerName)}</strong></p>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Item</th><th class="num">Price</th><th class="num">Qty</th><th class="num">Total</th></tr></thead>
        <tbody>${o.items.map((i) => `<tr>
          <td data-label="Item">${escapeHtml(i.name)}<br><span class="muted">${escapeHtml(i.sku)}</span></td>
          <td data-label="Price" class="num">${formatCurrency(i.price)}</td>
          <td data-label="Qty" class="num">${i.quantity}</td>
          <td data-label="Total" class="num">${formatCurrency(i.lineTotal)}</td></tr>`).join('')}</tbody></table></div>
      <p class="order-total">Order total <strong>${formatCurrency(o.total)}</strong></p>
      ${o.cancelledAt ? `<p class="muted">Cancelled ${formatDateTime(o.cancelledAt)}. Stock was returned to inventory.</p>` : ''}
      ${next.length ? `<div class="status-row"><label for="o-next">Move to</label>
        <select id="o-next">${next.map((s) => `<option>${s}</option>`).join('')}</select>
        <button class="btn btn-primary" data-do="status">Update status</button></div>` : ''}
      <div class="modal-actions">
        ${allowed.includes('Cancelled') ? '<button class="btn btn-danger-outline" data-do="cancel">Cancel order</button>' : ''}
        <button class="btn" data-close>Close</button></div>`;

    modal.body.addEventListener('click', async (e) => {
      const action = e.target.closest('[data-do]')?.dataset.do;
      if (!action) return;
      try {
        if (action === 'status') {
          const to = modal.body.querySelector('#o-next').value;
          updateOrderStatus(id, to);
          showToast(`Order ${o.number} is now ${to}`, 'success');
        } else {
          const ok = await confirmDialog({
            title: `Cancel order ${o.number}?`,
            message: 'The reserved stock will be returned to inventory. This cannot be undone.',
            confirmLabel: 'Cancel order',
          });
          if (!ok) return;
          cancelOrder(id);
          showToast(`Order ${o.number} cancelled and stock restored`, 'success');
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
      modal.close();
      renderList(); // always refresh so the list never shows stale state
    });
  }

  function openCreate() {
    if (!getProducts().some((p) => p.stock > 0)) {
      showToast('No products are in stock, so no order can be created.', 'error');
      return;
    }
    const options = `<option value="">Select a product</option>` + getProducts().map((p) =>
      `<option value="${p.id}"${p.stock <= 0 ? ' disabled' : ''}>${escapeHtml(p.name)} (${escapeHtml(p.sku)}) - ${formatCurrency(p.price)}, ${p.stock > 0 ? `${p.stock} in stock` : 'out of stock'}</option>`).join('');
    const lineHTML = () => `<div class="line" data-line>
      <select class="line-product" aria-label="Product">${options}</select>
      <input type="number" class="line-qty" min="1" step="1" value="1" aria-label="Quantity">
      <button type="button" class="btn" data-remove aria-label="Remove this item">Remove</button></div>`;
    let formEl;
    openFormModal({
      title: 'New order',
      submitLabel: 'Create order',
      html: `${field('customerName', 'Customer name', 'type="text" maxlength="80" required')}
        <fieldset class="field"><legend>Items</legend>
          <div id="o-lines">${lineHTML()}</div>
          <button type="button" class="btn" id="o-add-line">Add another item</button>
          <p class="error" id="e-items" role="alert"></p></fieldset>
        <p class="preview" id="o-total" aria-live="polite"></p>`,
      onMount: (form) => {
        formEl = form;
        const linesEl = form.querySelector('#o-lines');
        const updateTotal = () => {
          const total = [...linesEl.querySelectorAll('[data-line]')].reduce((sum, row) => {
            const p = getProductById(row.querySelector('.line-product').value);
            const q = Number(row.querySelector('.line-qty').value);
            return p && q > 0 ? sum + p.price * q : sum;
          }, 0);
          form.querySelector('#o-total').textContent = total ? `Order total: ${formatCurrency(total)}` : '';
        };
        form.querySelector('#o-add-line').addEventListener('click', () => { linesEl.insertAdjacentHTML('beforeend', lineHTML()); updateTotal(); });
        linesEl.addEventListener('click', (e) => {
          const row = e.target.closest('[data-remove]')?.closest('[data-line]');
          if (row && linesEl.children.length > 1) { row.remove(); updateTotal(); }
        });
        form.addEventListener('input', updateTotal);
      },
      onSubmit: (data) => {
        const items = [...formEl.querySelectorAll('[data-line]')].map((row) => ({
          productId: row.querySelector('.line-product').value,
          quantity: row.querySelector('.line-qty').value,
        }));
        return `Order ${createOrder({ customerName: data.customerName, items }).number} created`;
      },
      onSuccess: renderList,
    });
  }

  $('#o-search').addEventListener('input', debounce((e) => { filters.search = e.target.value; renderList(); }, 200));
  $('#o-status').addEventListener('change', (e) => { filters.status = e.target.value; renderList(); });
  $('#o-new').addEventListener('click', openCreate);
  $('#o-export').addEventListener('click', () => downloadFile(datedName('orders'), ordersCSV()));
  $('#o-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-id]');
    if (btn) openDetails(btn.dataset.id);
  });
  renderList();
}
