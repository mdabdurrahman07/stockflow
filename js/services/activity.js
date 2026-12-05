import { load, save, KEYS } from '../storage.js';
import { generateId } from '../utils.js';


export const ACTIVITY_TYPES = {
  PRODUCT_CREATED: 'product_created',
  PRODUCT_UPDATED: 'product_updated',
  PRODUCT_DELETED: 'product_deleted',
  STOCK_ADJUSTED: 'stock_adjusted',
  ORDER_CREATED: 'order_created',
  ORDER_STATUS_CHANGED: 'order_status_changed',
  ORDER_CANCELLED: 'order_cancelled',
  SYSTEM: 'system',
};

const MAX_ENTRIES = 500; // keeps LocalStorage from growing forever

export function logActivity(type, description) {
  const entry = { id: generateId('act'), type, description, timestamp: new Date().toISOString() };
  const list = load(KEYS.ACTIVITY);
  list.unshift(entry); // newest first
  save(KEYS.ACTIVITY, list.slice(0, MAX_ENTRIES));
  return entry;
}

export function getActivities({ type = '', limit = Infinity } = {}) {
  const list = load(KEYS.ACTIVITY);
  return (type ? list.filter((a) => a.type === type) : list).slice(0, limit);
}
