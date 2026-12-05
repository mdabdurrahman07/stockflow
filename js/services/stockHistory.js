import { load, save, KEYS } from '../storage.js';
import { generateId } from '../utils.js';

export const ADJUSTMENT_TYPES = {
  INITIAL: 'initial',
  INCREASE: 'increase',
  DECREASE: 'decrease',
  ORDER: 'order',               // used by Orders (Module 4)
  ORDER_CANCEL: 'order_cancel', // used by Orders (Module 4)
};
const MAX_ENTRIES = 1000;

// Name and SKU are copied into the entry so history survives product deletion.
export function recordAdjustment({ product, type, reason, previousStock, newStock }) {
  const entry = {
    id: generateId('adj'), productId: product.id, productName: product.name, sku: product.sku,
    type, reason, change: newStock - previousStock, previousStock, newStock,
    timestamp: new Date().toISOString(),
  };
  const list = load(KEYS.ADJUSTMENTS);
  list.unshift(entry); // newest first
  save(KEYS.ADJUSTMENTS, list.slice(0, MAX_ENTRIES));
  return entry;
}

export function getAdjustments({ productId = '', limit = Infinity } = {}) {
  const list = load(KEYS.ADJUSTMENTS);
  return (productId ? list.filter((a) => a.productId === productId) : list).slice(0, limit);
}
