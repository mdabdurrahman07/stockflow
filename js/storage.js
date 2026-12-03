// The ONLY file that touches localStorage. Everything else goes through load/save.
const PREFIX = 'stockflow:';

export const KEYS = {
  PRODUCTS: 'products',
  ORDERS: 'orders',
  ADJUSTMENTS: 'adjustments',
  ACTIVITY: 'activity',
  SEEDED: 'seeded',
  THEME: 'theme',
};

export function load(key, fallback = []) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch (err) {
    console.error(`StockFlow: could not read "${key}"`, err);
    return fallback;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.error(`StockFlow: could not save "${key}"`, err);
    return false;
  }
}

export function resetAll() {
  Object.values(KEYS).forEach((key) => localStorage.removeItem(PREFIX + key));
}
