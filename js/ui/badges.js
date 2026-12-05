import { escapeHtml } from '../utils.js';
import { getStockStatus } from '../services/products.js';

const STOCK = { ok: ['In stock', 'badge-ok'], low: ['Low stock', 'badge-warn'], out: ['Out of stock', 'badge-danger'] };
const ORDER = { Pending: 'badge-warn', Processing: 'badge-info', Completed: 'badge-ok', Cancelled: 'badge-danger' };

export const stockBadge = (product) => {
  const [label, cls] = STOCK[getStockStatus(product)];
  return `<span class="badge ${cls}">${label}</span>`;
};
export const orderBadge = (status) => `<span class="badge ${ORDER[status] ?? 'badge-muted'}">${escapeHtml(status)}</span>`;
