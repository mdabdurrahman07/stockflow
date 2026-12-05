import { load, save, KEYS } from '../storage.js';
import { getProducts, createProduct, validateNewProduct, getStockStatus } from './products.js';
import { getOrders } from './orders.js';
import { getActivities } from './activity.js';

export const MAX_IMPORT_ROWS = 200;
const FORMULA_START = /^[=+\-@\t\r]/;

// Text cells that start with = + - @ could run as formulas in Excel, so they get a leading apostrophe.
// Numbers are exempt (a stock change of -3 must stay a number).
function cell(value) {
  let s = value == null ? '' : String(value);
  if (typeof value === 'string' && FORMULA_START.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const toCSV = (header, rows) => [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';

// Handles quoted fields, "" escapes, commas/newlines inside quotes, CRLF and a leading BOM.
export function parseCSV(text) {
  const t = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (t[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (quoted) throw new Error('The file is not valid CSV: a quoted value is never closed.');
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

// Product export uses the same column names as the import, so an export can be re-imported.
export const productsCSV = () => toCSV(
  ['name', 'sku', 'category', 'price', 'stock', 'lowStockThreshold', 'status'],
  getProducts().map((p) => [p.name, p.sku, p.category, p.price, p.stock, p.lowStockThreshold, getStockStatus(p)]));

export const ordersCSV = () => toCSV(
  ['order', 'date', 'customer', 'status', 'items', 'total'],
  getOrders().map((o) => [o.number, o.createdAt, o.customerName, o.status,
    o.items.map((i) => `${i.name} x${i.quantity}`).join('; '), o.total.toFixed(2)]));

export const activityCSV = () => toCSV(
  ['timestamp', 'type', 'description'],
  getActivities().map((a) => [a.timestamp, a.type, a.description]));

const REQUIRED = ['name', 'sku', 'category', 'price', 'stock', 'lowStockThreshold'];
const fail = (message) => ({ ok: false, errors: [{ row: null, message }] });

// All-or-nothing: every row is checked with the same rules as the Add form BEFORE anything is saved.
export function importProducts(text) {
  let rows;
  try { rows = parseCSV(text); } catch (err) { return fail(err.message); }
  if (rows.length < 2) return fail('The file needs a header row and at least one product.');

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = Object.fromEntries(REQUIRED.map((c) => [c, header.indexOf(c.toLowerCase())]));
  const missing = REQUIRED.filter((c) => col[c] === -1);
  if (missing.length) return fail(`Missing column(s): ${missing.join(', ')}.`);
  const body = rows.slice(1);
  if (body.length > MAX_IMPORT_ROWS) return fail(`Too many rows (${body.length}). The limit is ${MAX_IMPORT_ROWS}.`);

  const errors = [];
  const seenSkus = [];
  const records = body.map((cells, n) => {
    const rec = Object.fromEntries(REQUIRED.map((c) => [c, cells[col[c]] ?? '']));
    Object.entries(validateNewProduct(rec, seenSkus)).forEach(([field, msg]) =>
      errors.push({ row: n + 2, message: `${field}: ${msg}` })); // header is row 1
    seenSkus.push(String(rec.sku).trim().toUpperCase());
    return rec;
  });
  if (errors.length) return { ok: false, errors };

  const snapshot = [KEYS.PRODUCTS, KEYS.ADJUSTMENTS, KEYS.ACTIVITY].map((k) => [k, load(k)]);
  try {
    records.forEach(createProduct);
  } catch (err) {
    snapshot.forEach(([k, v]) => save(k, v)); // undo any partial import
    return fail(err.message);
  }
  return { ok: true, imported: records.length };
}
