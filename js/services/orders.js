import { load, save, KEYS } from '../storage.js';
import { generateId, formatCurrency } from '../utils.js';
import { getProductById, ValidationError } from './products.js';
import { applyStockChange } from './inventory.js';
import { ADJUSTMENT_TYPES } from './stockHistory.js';
import { logActivity, ACTIVITY_TYPES } from './activity.js';

export const ORDER_STATUS = { PENDING: 'Pending', PROCESSING: 'Processing', COMPLETED: 'Completed', CANCELLED: 'Cancelled' };
export const STATUS_LIST = Object.values(ORDER_STATUS);

// Business rule 5 lives in this table: Completed has no way out, so it can never go back to Pending.
const TRANSITIONS = {
  Pending: ['Processing', 'Completed', 'Cancelled'],
  Processing: ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};
export const getAllowedTransitions = (status) => TRANSITIONS[status] ?? [];

export const getOrders = () => load(KEYS.ORDERS);
export const getOrderById = (id) => getOrders().find((o) => o.id === id) ?? null;

export function queryOrders({ search = '', status = '' } = {}) {
  const q = search.trim().toLowerCase();
  return getOrders().filter((o) => (!status || o.status === status)
    && (!q || o.number.toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q)));
}

const roundMoney = (n) => Math.round(n * 100) / 100;
const nextOrderNumber = (orders) =>
  `ORD-${String(Math.max(0, ...orders.map((o) => parseInt(o.number.slice(4), 10))) + 1).padStart(4, '0')}`;

// Stock changes touch several keys. If anything fails halfway, put everything back.
const takeSnapshot = () => ({ products: load(KEYS.PRODUCTS), adjustments: load(KEYS.ADJUSTMENTS) });
const restoreSnapshot = (s) => { save(KEYS.PRODUCTS, s.products); save(KEYS.ADJUSTMENTS, s.adjustments); };
const saveOrders = (orders) => {
  if (!save(KEYS.ORDERS, orders)) throw new Error('Could not save: browser storage is full or unavailable.');
};

// Rules 1 + 2: validate EVERYTHING first, only then reduce stock.
export function createOrder({ customerName, items }) {
  const name = String(customerName ?? '').trim();
  const raw = Array.isArray(items) ? items : [];
  const errors = {};
  if (name.length < 2 || name.length > 80) errors.customerName = 'Enter a customer name between 2 and 80 characters.';

  const lines = new Map(); // productId -> total quantity (duplicate lines are merged)
  if (!raw.length) errors.items = 'Add at least one item.';
  else if (raw.some((i) => !i.productId)) errors.items = 'Select a product for every line.';
  else if (raw.some((i) => !Number.isInteger(Number(i.quantity)) || Number(i.quantity) <= 0)) errors.items = 'Every quantity must be a whole number greater than 0.';
  else {
    raw.forEach((i) => lines.set(i.productId, (lines.get(i.productId) ?? 0) + Number(i.quantity)));
    const problems = [];
    lines.forEach((qty, id) => {
      const p = getProductById(id);
      if (!p) problems.push('A selected product no longer exists.');
      else if (qty > p.stock) problems.push(`${p.name}: only ${p.stock} in stock (requested ${qty}).`);
    });
    if (problems.length) errors.items = problems.join(' ');
  }
  if (Object.keys(errors).length) throw new ValidationError(errors);

  const orderItems = [...lines].map(([id, quantity]) => {
    const p = getProductById(id); // price and name are copied: later edits or deletes must not change old orders
    return { productId: id, name: p.name, sku: p.sku, price: p.price, quantity, lineTotal: roundMoney(p.price * quantity) };
  });
  const orders = getOrders();
  const now = new Date().toISOString();
  const order = {
    id: generateId('ord'), number: nextOrderNumber(orders), customerName: name, items: orderItems,
    total: roundMoney(orderItems.reduce((sum, i) => sum + i.lineTotal, 0)),
    status: ORDER_STATUS.PENDING, createdAt: now, updatedAt: now,
  };

  const snapshot = takeSnapshot();
  try {
    orderItems.forEach((i) => applyStockChange(i.productId, -i.quantity,
      { type: ADJUSTMENT_TYPES.ORDER, reason: `Order ${order.number}` }));
    saveOrders([order, ...orders]);
  } catch (err) {
    restoreSnapshot(snapshot);
    throw err;
  }
  logActivity(ACTIVITY_TYPES.ORDER_CREATED,
    `Created order ${order.number} for "${name}": ${orderItems.length} item(s), total ${formatCurrency(order.total)}`);
  return order;
}

// Rules 3 + 4: restore stock once. The status check below is what makes repeat cancels harmless.
export function cancelOrder(orderId) {
  const orders = getOrders();
  const order = orders.find((o) => o.id === orderId);
  if (!order) throw new Error('Order not found.');
  if (order.status === ORDER_STATUS.CANCELLED) throw new Error(`Order ${order.number} is already cancelled. Its stock was restored once.`);
  if (order.status === ORDER_STATUS.COMPLETED) throw new Error('Completed orders cannot be cancelled.');

  const snapshot = takeSnapshot();
  const skipped = [];
  let cancelled;
  try {
    order.items.forEach((i) => {
      if (!getProductById(i.productId)) { skipped.push(i.name); return; } // product was deleted: nothing to restore
      applyStockChange(i.productId, i.quantity, { type: ADJUSTMENT_TYPES.ORDER_CANCEL, reason: `Cancelled ${order.number}` });
    });
    const now = new Date().toISOString();
    cancelled = { ...order, status: ORDER_STATUS.CANCELLED, cancelledAt: now, updatedAt: now };
    saveOrders(orders.map((o) => (o.id === orderId ? cancelled : o)));
  } catch (err) {
    restoreSnapshot(snapshot);
    throw err;
  }
  logActivity(ACTIVITY_TYPES.ORDER_CANCELLED,
    `Cancelled order ${order.number}; stock restored for ${order.items.length - skipped.length} item(s)${skipped.length ? `, not restored for deleted product(s): ${skipped.join(', ')}` : ''}`);
  return cancelled;
}

export function updateOrderStatus(orderId, newStatus) {
  if (newStatus === ORDER_STATUS.CANCELLED) return cancelOrder(orderId); // one code path for cancelling
  const orders = getOrders();
  const order = orders.find((o) => o.id === orderId);
  if (!order) throw new Error('Order not found.');
  if (!STATUS_LIST.includes(newStatus)) throw new Error('Unknown order status.');
  if (order.status === newStatus) throw new Error(`Order ${order.number} is already ${newStatus}.`);
  if (!getAllowedTransitions(order.status).includes(newStatus)) {
    throw new Error(order.status === ORDER_STATUS.COMPLETED
      ? 'A completed order cannot be changed.'
      : `An order cannot move from ${order.status} to ${newStatus}.`);
  }
  const updated = { ...order, status: newStatus, updatedAt: new Date().toISOString() };
  saveOrders(orders.map((o) => (o.id === orderId ? updated : o)));
  logActivity(ACTIVITY_TYPES.ORDER_STATUS_CHANGED, `Order ${order.number} moved from ${order.status} to ${newStatus}`);
  return updated;
}
