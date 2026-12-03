import { load, save, KEYS } from './storage.js';
import { logActivity, ACTIVITY_TYPES } from './services/activity.js';

// Fictional demo data only. Includes low-stock and out-of-stock items on purpose.
const SAMPLE = [
  ['Wireless Mouse M200', 'WM-200', 'Accessories', 18.99, 45, 10],
  ['Mechanical Keyboard K87', 'KB-087', 'Accessories', 59.0, 8, 10],
  ['USB-C Hub 7-in-1', 'HB-007', 'Accessories', 34.5, 22, 8],
  ['Monitor Stand 27"', 'MS-027', 'Furniture', 42.0, 0, 5],
  ['Ergonomic Chair C500', 'CH-500', 'Furniture', 189.0, 6, 5],
  ['LED Desk Lamp', 'DL-110', 'Lighting', 24.99, 31, 10],
  ['Laptop Sleeve 14"', 'LS-014', 'Bags', 21.0, 3, 8],
  ['A5 Notebook 3-pack', 'NB-305', 'Stationery', 9.5, 120, 25],
  ['Gel Pens 12-pack', 'GP-112', 'Stationery', 7.25, 14, 15],
  ['Webcam HD 1080p', 'WC-108', 'Electronics', 49.99, 17, 6],
];

export function seedIfEmpty() {
  if (load(KEYS.SEEDED, false)) return false;
  const now = new Date().toISOString();
  const products = SAMPLE.map(([name, sku, category, price, stock, lowStockThreshold], i) => ({
    id: `prd_${String(i + 1).padStart(3, '0')}`,
    name, sku, category, price, stock, lowStockThreshold, createdAt: now,
  }));
  save(KEYS.PRODUCTS, products);
  save(KEYS.ORDERS, []);
  save(KEYS.ADJUSTMENTS, []);
  save(KEYS.SEEDED, true);
  logActivity(ACTIVITY_TYPES.SYSTEM, `Loaded ${products.length} sample products`);
  return true;
}
