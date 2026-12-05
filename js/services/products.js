import { load, save, KEYS } from '../storage.js';
import { generateId } from '../utils.js';
import { logActivity, ACTIVITY_TYPES } from './activity.js';
import { recordAdjustment, ADJUSTMENT_TYPES } from './stockHistory.js';

export class ValidationError extends Error {
  constructor(errors) {
    super('Please fix the highlighted fields.');
    this.name = 'ValidationError';
    this.errors = errors; // { fieldName: message }
  }
}

export const SORT_OPTIONS = [
  ['name-asc', 'Name A-Z'],
  ['price-asc', 'Price: low to high'],
  ['price-desc', 'Price: high to low'],
  ['stock-asc', 'Stock: low to high'],
  ['stock-desc', 'Stock: high to low'],
];
const SORTS = {
  'name-asc': (a, b) => a.name.localeCompare(b.name),
  'price-asc': (a, b) => a.price - b.price,
  'price-desc': (a, b) => b.price - a.price,
  'stock-asc': (a, b) => a.stock - b.stock,
  'stock-desc': (a, b) => b.stock - a.stock,
};

export const getProducts = () => load(KEYS.PRODUCTS);
export const getProductById = (id) => getProducts().find((p) => p.id === id) ?? null;
export const getCategories = () => [...new Set(getProducts().map((p) => p.category))].sort();

// Reused by Inventory and Dashboard later.
export function getStockStatus(p) {
  if (p.stock <= 0) return 'out';
  return p.stock <= p.lowStockThreshold ? 'low' : 'ok';
}

export function queryProducts({ search = '', category = '', sort = 'name-asc' } = {}) {
  const q = search.trim().toLowerCase();
  return getProducts()
    .filter((p) => (!category || p.category === category)
      && (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)))
    .sort(SORTS[sort] ?? SORTS['name-asc']);
}

const num = (v) => (v === '' || v == null ? NaN : Number(v));
const normalize = (d) => ({
  name: String(d.name ?? '').trim(),
  sku: String(d.sku ?? '').trim().toUpperCase(), // uppercase => uniqueness is case-insensitive
  category: String(d.category ?? '').trim(),
  price: num(d.price),
  stock: num(d.stock),
  lowStockThreshold: num(d.lowStockThreshold),
});

function validate(p, { excludeId = null, checkStock = false } = {}) {
  const e = {};
  if (p.name.length < 2 || p.name.length > 80) e.name = 'Enter a name between 2 and 80 characters.';
  if (!/^[A-Z0-9-]{2,30}$/.test(p.sku)) e.sku = 'Use 2-30 letters, numbers or hyphens.';
  else if (getProducts().some((x) => x.id !== excludeId && x.sku === p.sku)) e.sku = 'This SKU is already used by another product.';
  if (!p.category) e.category = 'Enter a category.';
  if (!Number.isFinite(p.price) || p.price <= 0) e.price = 'Enter a price greater than 0.';
  else if (Math.abs(p.price * 100 - Math.round(p.price * 100)) > 1e-6) e.price = 'Use at most 2 decimal places.';
  if (checkStock && (!Number.isInteger(p.stock) || p.stock < 0)) e.stock = 'Enter a whole number, 0 or more.';
  if (!Number.isInteger(p.lowStockThreshold) || p.lowStockThreshold < 0) e.lowStockThreshold = 'Enter a whole number, 0 or more.';
  return e;
}

// Dry run used by CSV import: the same rules as createProduct, but nothing is saved.
// extraTakenSkus = SKUs already used by earlier rows of the same file.
export function validateNewProduct(data, extraTakenSkus = []) {
  const p = normalize(data);
  const errors = validate(p, { checkStock: true });
  if (!errors.sku && extraTakenSkus.includes(p.sku)) errors.sku = 'This SKU appears more than once in the file.';
  return errors;
}

export function createProduct(data) {
  const p = normalize(data);
  const errors = validate(p, { checkStock: true });
  if (Object.keys(errors).length) throw new ValidationError(errors);
  const product = { id: generateId('prd'), ...p, createdAt: new Date().toISOString() };
  save(KEYS.PRODUCTS, [...getProducts(), product]);
  logActivity(ACTIVITY_TYPES.PRODUCT_CREATED, `Created product "${product.name}" (${product.sku}) with ${product.stock} in stock`);
  if (product.stock > 0) {
    recordAdjustment({ product, type: ADJUSTMENT_TYPES.INITIAL, reason: 'Initial stock', previousStock: 0, newStock: product.stock });
  }
  return product;
}

const EDITABLE = { name: 'name', sku: 'SKU', category: 'category', price: 'price', lowStockThreshold: 'low-stock threshold' };

// Stock is deliberately NOT editable here: it changes only through Inventory (Module 3) and Orders.
export function updateProduct(id, data) {
  const products = getProducts();
  const existing = products.find((p) => p.id === id);
  if (!existing) throw new Error('Product not found.');
  const p = normalize({ ...data, stock: existing.stock });
  const errors = validate(p, { excludeId: id });
  if (Object.keys(errors).length) throw new ValidationError(errors);

  const changes = Object.keys(EDITABLE)
    .filter((k) => existing[k] !== p[k])
    .map((k) => `${EDITABLE[k]} changed from ${existing[k]} to ${p[k]}`);
  if (!changes.length) return existing;

  const updated = { ...existing, updatedAt: new Date().toISOString() };
  Object.keys(EDITABLE).forEach((k) => { updated[k] = p[k]; });
  save(KEYS.PRODUCTS, products.map((x) => (x.id === id ? updated : x)));
  logActivity(ACTIVITY_TYPES.PRODUCT_UPDATED, `Updated "${updated.name}": ${changes.join('; ')}`);
  return updated;
}

export function deleteProduct(id) {
  const products = getProducts();
  const existing = products.find((p) => p.id === id);
  if (!existing) throw new Error('Product not found.');
  save(KEYS.PRODUCTS, products.filter((p) => p.id !== id));
  logActivity(ACTIVITY_TYPES.PRODUCT_DELETED, `Deleted product "${existing.name}" (${existing.sku})`);
}
