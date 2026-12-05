import { save, KEYS } from '../storage.js';
import { getProducts, getProductById, getStockStatus, updateProduct, ValidationError } from './products.js';
import { logActivity, ACTIVITY_TYPES } from './activity.js';
import { recordAdjustment, ADJUSTMENT_TYPES } from './stockHistory.js';

// The ONLY function that writes product.stock. Orders (Module 4) will call it too,
// so the "stock can never go negative" rule lives in exactly one place.
export function applyStockChange(productId, delta, { type, reason }) {
  if (!Number.isInteger(delta) || delta === 0) throw new Error('Stock change must be a non-zero whole number.');
  const products = getProducts();
  const product = products.find((p) => p.id === productId);
  if (!product) throw new Error('Product not found.');
  const newStock = product.stock + delta;
  if (newStock < 0) throw new Error(`Not enough stock for "${product.name}": ${product.stock} available.`);
  const updated = { ...product, stock: newStock, updatedAt: new Date().toISOString() };
    if (!save(KEYS.PRODUCTS, products.map((p) => (p.id === productId ? updated : p)))) {
    throw new Error('Could not save: browser storage is full or unavailable.');
  }
  recordAdjustment({ product: updated, type, reason, previousStock: product.stock, newStock });
  return updated;
}

// Manual adjustment from the Inventory screen: validates, applies, logs.
export function adjustStock(productId, { direction, quantity, reason }) {
  const product = getProductById(productId);
  if (!product) throw new Error('Product not found.');
  const q = Number(quantity);
  const note = String(reason ?? '').trim();
  const errors = {};
  if (!['increase', 'decrease'].includes(direction)) errors.direction = 'Choose increase or decrease.';
  if (!Number.isInteger(q) || q <= 0) errors.quantity = 'Enter a whole number greater than 0.';
  else if (direction === 'decrease' && q > product.stock) errors.quantity = `Cannot remove ${q}. Only ${product.stock} in stock.`;
  if (!note || note.length > 100) errors.reason = 'Enter a reason (up to 100 characters).';
  if (Object.keys(errors).length) throw new ValidationError(errors);

  const type = direction === 'increase' ? ADJUSTMENT_TYPES.INCREASE : ADJUSTMENT_TYPES.DECREASE;
  const updated = applyStockChange(productId, direction === 'increase' ? q : -q, { type, reason: note });
  logActivity(ACTIVITY_TYPES.STOCK_ADJUSTED,
    `Stock of "${updated.name}" ${direction === 'increase' ? 'increased' : 'decreased'} by ${q} (${product.stock} to ${updated.stock}): ${note}`);
  return updated;
}

// Reuses updateProduct so validation and the activity log come for free.
export function setLowStockThreshold(productId, value) {
  const product = getProductById(productId);
  if (!product) throw new Error('Product not found.');
  return updateProduct(productId, { ...product, lowStockThreshold: value });
}

export function getInventorySummary() {
  const counts = { total: 0, ok: 0, low: 0, out: 0 };
  getProducts().forEach((p) => { counts.total += 1; counts[getStockStatus(p)] += 1; });
  return counts;
}

// "Low stock" for the dashboard = low OR out of stock, most urgent first.
export const getLowStockProducts = () =>
  getProducts().filter((p) => getStockStatus(p) !== 'ok').sort((a, b) => a.stock - b.stock);
