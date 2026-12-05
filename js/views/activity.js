import { getActivities, ACTIVITY_TYPES } from '../services/activity.js';
import { escapeHtml, formatDateTime } from '../utils.js';
import { emptyState } from '../ui/states.js';
import { downloadFile, datedName } from '../ui/download.js';
import { activityCSV } from '../services/csv.js';

const LABELS = {
  product_created: 'Product created', product_updated: 'Product updated', product_deleted: 'Product deleted',
  stock_adjusted: 'Stock adjusted', order_created: 'Order created', order_status_changed: 'Status changed',
  order_cancelled: 'Order cancelled', system: 'System',
};
const filters = { type: '' }; // survives navigation

export function renderActivity(outlet) {
  outlet.innerHTML = `
    <div class="toolbar">
      <select id="a-type" aria-label="Filter by activity type">
        <option value="">All activity</option>
        ${Object.values(ACTIVITY_TYPES).map((t) => `<option value="${t}"${t === filters.type ? ' selected' : ''}>${LABELS[t]}</option>`).join('')}
      </select>
      <button class="btn" id="a-export">Export CSV</button>
    </div>
    <div id="a-list"></div>`;

  function renderList() {
    const rows = getActivities({ type: filters.type, limit: 100 });
    if (!rows.length) {
      outlet.querySelector('#a-list').innerHTML = getActivities().length
        ? emptyState('Nothing of that type yet', 'Choose another activity type.')
        : emptyState('No activity yet', 'Actions such as adding products or placing orders are recorded here.');
      return;
    }
    outlet.querySelector('#a-list').innerHTML = `<div class="table-wrap"><table class="table">
      <thead><tr><th>When</th><th>Type</th><th>Description</th></tr></thead>
      <tbody>${rows.map((a) => `<tr>
        <td data-label="When">${formatDateTime(a.timestamp)}</td>
        <td data-label="Type"><span class="badge badge-muted">${LABELS[a.type] ?? escapeHtml(a.type)}</span></td>
        <td data-label="Description">${escapeHtml(a.description)}</td></tr>`).join('')}</tbody></table></div>
      <p class="muted">Showing the latest ${rows.length} entries.</p>`;
  }

  outlet.querySelector('#a-type').addEventListener('change', (e) => { filters.type = e.target.value; renderList(); });
  outlet.querySelector('#a-export').addEventListener('click', () => downloadFile(datedName('activity-log'), activityCSV()));
  renderList();
}
