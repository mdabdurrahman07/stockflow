// Run with:  npm test   (Node 18+, no dependencies). Tests the service layer against a fake LocalStorage.
import assert from 'node:assert/strict';

const store = new Map();
let failProductSaveOn = 0, productSaves = 0; // lets one test simulate "storage full" part-way through an order
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => {
    if (k === 'stockflow:products' && failProductSaveOn && ++productSaves === failProductSaveOn) throw new Error('quota exceeded');
    store.set(k, String(v));
  },
  removeItem: (k) => store.delete(k),
};

const { seedIfEmpty } = await import('../js/seed.js');
const P = await import('../js/services/products.js');
const I = await import('../js/services/inventory.js');
const H = await import('../js/services/stockHistory.js');
const O = await import('../js/services/orders.js');
const A = await import('../js/services/analytics.js');
const C = await import('../js/services/csv.js');
const { getActivities } = await import('../js/services/activity.js');

let passed = 0;
const failed = [];
function test(name, fn) {
  store.clear(); seedIfEmpty(); // every test starts from the 10 sample products
  try { fn(); passed++; console.log('ok  ', name); } catch (e) { failed.push(name); console.log('FAIL', name, '\n     ', e.message); }
}
const fieldError = (fn, field) => {
  try { fn(); } catch (e) { assert.ok(e.errors?.[field], `expected a "${field}" error but got: ${e.message}`); return; }
  assert.fail(`expected a "${field}" error but nothing was thrown`);
};
const stock = (id) => P.getProductById(id).stock;
const MOUSE = 'prd_001', LAMP = 'prd_006', STAND = 'prd_004'; // stock 45, 31, 0
const item = (productId, quantity) => ({ productId, quantity });
const order = (name, ...items) => O.createOrder({ customerName: name, items });
const good = { name: 'Test Cable', sku: 'tc-1', category: 'Accessories', price: '9.99', stock: '5', lowStockThreshold: '2' };

test('products: create normalises SKU and numbers', () => {
  const p = P.createProduct(good);
  assert.equal(p.sku, 'TC-1'); assert.equal(p.price, 9.99); assert.equal(p.stock, 5);
});
test('products: duplicate SKU rejected, case-insensitively', () => {
  fieldError(() => P.createProduct({ ...good, sku: 'wm-200' }), 'sku');
});
test('products: bad price, stock and name rejected; nothing saved', () => {
  fieldError(() => P.createProduct({ ...good, price: '-3' }), 'price');
  fieldError(() => P.createProduct({ ...good, price: '1.234' }), 'price');
  fieldError(() => P.createProduct({ ...good, stock: '-1' }), 'stock');
  fieldError(() => P.createProduct({ ...good, stock: '1.5' }), 'stock');
  fieldError(() => P.createProduct({ ...good, name: ' ' }), 'name');
  assert.equal(P.getProducts().length, 10);
});
test('products: editing never changes stock', () => {
  const p = P.createProduct(good);
  const u = P.updateProduct(p.id, { ...good, price: '12.50', stock: '999' });
  assert.equal(u.price, 12.5); assert.equal(u.stock, 5);
});
test('products: search, category filter and sort', () => {
  assert.equal(P.queryProducts({ search: 'keyboard' }).length, 1);
  assert.equal(P.queryProducts({ search: 'gp-1' }).length, 1);
  assert.equal(P.queryProducts({ category: 'Stationery' }).length, 2);
  const byPrice = P.queryProducts({ sort: 'price-desc' }); assert.ok(byPrice[0].price >= byPrice[1].price);
  assert.equal(P.queryProducts({ sort: 'stock-asc' })[0].stock, 0);
});
test('products: stock status boundaries', () => {
  assert.equal(P.getStockStatus({ stock: 0, lowStockThreshold: 5 }), 'out');
  assert.equal(P.getStockStatus({ stock: 5, lowStockThreshold: 5 }), 'low');
  assert.equal(P.getStockStatus({ stock: 6, lowStockThreshold: 5 }), 'ok');
});
test('inventory: increase, decrease, history and activity', () => {
  I.adjustStock(MOUSE, { direction: 'increase', quantity: '5', reason: 'Restock' });
  I.adjustStock(MOUSE, { direction: 'decrease', quantity: '20', reason: 'Damaged' });
  assert.equal(stock(MOUSE), 30);
  const h = H.getAdjustments({ productId: MOUSE });
  assert.equal(h.length, 2); assert.equal(h[0].change, -20); assert.equal(h[0].previousStock, 50);
  assert.equal(getActivities()[0].type, 'stock_adjusted');
});
test('inventory: stock can reach 0 but never go below it', () => {
  I.adjustStock(MOUSE, { direction: 'decrease', quantity: '45', reason: 'Sold out' });
  assert.equal(stock(MOUSE), 0);
  fieldError(() => I.adjustStock(MOUSE, { direction: 'decrease', quantity: '1', reason: 'x' }), 'quantity');
  assert.throws(() => I.applyStockChange(MOUSE, -1, { type: 'order', reason: 'x' }));
  assert.equal(stock(MOUSE), 0);
});
test('inventory: bad quantities, reasons and thresholds rejected', () => {
  for (const q of ['0', '-2', '1.5', '', 'abc']) fieldError(() => I.adjustStock(MOUSE, { direction: 'increase', quantity: q, reason: 'x' }), 'quantity');
  fieldError(() => I.adjustStock(MOUSE, { direction: 'increase', quantity: '1', reason: '  ' }), 'reason');
  fieldError(() => I.setLowStockThreshold(MOUSE, '-1'), 'lowStockThreshold');
  I.setLowStockThreshold(MOUSE, '12'); assert.equal(P.getProductById(MOUSE).lowStockThreshold, 12);
});
test('inventory: new product with stock records an "initial" history entry', () => {
  const p = P.createProduct(good);
  assert.equal(H.getAdjustments({ productId: p.id })[0].type, 'initial');
});
test('orders rule 1: creating an order reduces stock', () => {
  const o = order('Test Customer', item(MOUSE, '3'), item(LAMP, 2));
  assert.equal(stock(MOUSE), 42); assert.equal(stock(LAMP), 29);
  assert.equal(o.number, 'ORD-0001'); assert.equal(o.status, 'Pending'); assert.equal(o.total, 106.95);
  assert.equal(H.getAdjustments({ productId: MOUSE })[0].type, 'order');
});
test('orders rule 2: not enough stock blocks the whole order', () => {
  fieldError(() => order('X Y', item(MOUSE, 5), item(LAMP, 99)), 'items');
  assert.equal(stock(MOUSE), 45); assert.equal(O.getOrders().length, 0);   // first line was NOT deducted
  fieldError(() => order('X Y', item(MOUSE, 30), item(MOUSE, 30)), 'items'); // duplicate lines are added together
  fieldError(() => order('X Y', item(STAND, 1)), 'items');                   // out of stock
});
test('orders rule 2: ordering exactly the available stock works', () => {
  order('Exact', item('prd_007', 3)); assert.equal(stock('prd_007'), 0);
});
test('orders: invalid input rejected', () => {
  for (const items of [[], [item('', 1)], [item(MOUSE, 0)], [item(MOUSE, -1)], [item(MOUSE, 1.5)], [item(MOUSE, 'x')], [item('nope', 1)]])
    fieldError(() => O.createOrder({ customerName: 'X Y', items }), 'items');
  fieldError(() => O.createOrder({ customerName: ' ', items: [item(MOUSE, 1)] }), 'customerName');
});
test('orders rules 3 and 4: cancel restores stock exactly once', () => {
  const o = order('Cancel Me', item(MOUSE, 3));
  O.cancelOrder(o.id); assert.equal(stock(MOUSE), 45);
  const histCount = H.getAdjustments().length;
  for (let i = 0; i < 5; i++) assert.throws(() => O.cancelOrder(o.id), /already cancelled/);
  assert.throws(() => O.updateOrderStatus(o.id, 'Cancelled'), /already cancelled/);
  assert.equal(stock(MOUSE), 45); assert.equal(H.getAdjustments().length, histCount);
});
test('orders rule 5: a completed order cannot go back to Pending or be cancelled', () => {
  const o = order('Flow', item(LAMP, 1));
  O.updateOrderStatus(o.id, 'Processing'); O.updateOrderStatus(o.id, 'Completed');
  assert.throws(() => O.updateOrderStatus(o.id, 'Pending'), /cannot be changed/);
  assert.throws(() => O.updateOrderStatus(o.id, 'Cancelled'));
  assert.equal(O.getOrderById(o.id).status, 'Completed'); assert.equal(stock(LAMP), 30);
});
test('orders: status moves only forward; cancelled is final', () => {
  const o = order('Steps', item(LAMP, 1));
  O.updateOrderStatus(o.id, 'Processing');
  assert.throws(() => O.updateOrderStatus(o.id, 'Pending'));
  assert.throws(() => O.updateOrderStatus(o.id, 'Processing'));
  O.updateOrderStatus(o.id, 'Cancelled');
  assert.throws(() => O.updateOrderStatus(o.id, 'Completed'));
  assert.ok(getActivities().some((a) => a.type === 'order_status_changed'));
});
test('orders: keep their own price and name copy; cancel survives a deleted product', () => {
  const o = order('Gone', item('prd_009', 2), item(LAMP, 1));
  P.updateProduct(LAMP, { ...P.getProductById(LAMP), price: '99' });
  P.deleteProduct('prd_009');
  O.cancelOrder(o.id);
  assert.equal(stock(LAMP), 31);
  assert.equal(O.getOrderById(o.id).items[1].price, 24.99);
  assert.equal(O.getOrderById(o.id).items[0].name, 'Gel Pens 12-pack');
});
test('orders: storage failure part-way rolls everything back', () => {
  failProductSaveOn = productSaves + 2;
  assert.throws(() => order('Fail', item(MOUSE, 1), item(LAMP, 1)));
  failProductSaveOn = 0;
  assert.equal(stock(MOUSE), 45); assert.equal(stock(LAMP), 31);
  assert.equal(O.getOrders().length, 0); assert.equal(H.getAdjustments().length, 0);
});
test('orders: search and filter', () => {
  const a = order('Alice Smith', item(MOUSE, 1)); order('Bob Jones', item(LAMP, 1)); O.cancelOrder(a.id);
  assert.equal(O.queryOrders({ search: 'ord-0002' }).length, 1);
  assert.equal(O.queryOrders({ search: 'alice' }).length, 1);
  assert.equal(O.queryOrders({ status: 'Cancelled' }).length, 1);
});
test('dashboard: totals come from live data; cancelled orders leave revenue and top sellers', () => {
  assert.equal(A.getDashboardStats().totalRevenue, 0);
  order('Cust A', item(MOUSE, 3), item(LAMP, 2)); const b = order('Cust B', item('prd_008', 10));
  let s = A.getDashboardStats();
  assert.equal(s.totalOrders, 2); assert.equal(s.totalRevenue, 201.95); assert.equal(s.topSelling[0].units, 10);
  O.cancelOrder(b.id); s = A.getDashboardStats();
  assert.equal(s.totalOrders, 2); assert.equal(s.totalRevenue, 106.95); assert.ok(!s.topSelling.some((t) => t.units === 10));
  assert.equal(s.lowStock.length, 4);
});
test('dashboard: recent orders are the newest five', () => {
  for (let i = 0; i < 7; i++) order('Loop ' + i, item('prd_008', 1));
  const r = A.getDashboardStats().recentOrders; assert.equal(r.length, 5); assert.equal(r[0].customerName, 'Loop 6');
});
test('csv: quoting, formula protection and parse round trip', () => {
  const text = C.toCSV(['a', 'b'], [['x,y', 'say "hi"'], ['=SUM(A1)', -3], ['line\nbreak', '']]);
  assert.ok(text.includes('"x,y"') && text.includes('"say ""hi"""') && text.includes("'=SUM(A1)") && text.includes(',-3'));
  const rows = C.parseCSV(text);
  assert.deepEqual(rows[1], ['x,y', 'say "hi"']); assert.deepEqual(rows[3], ['line\nbreak', '']);
  assert.throws(() => C.parseCSV('a,"b'), /not valid CSV/);
});
test('csv: product export can be imported back after clearing', () => {
  const csv = C.productsCSV();
  assert.ok(csv.startsWith('name,sku,category,price,stock,lowStockThreshold,status'));
  store.clear();
  const r = C.importProducts(csv);
  assert.equal(r.ok, true); assert.equal(r.imported, 10); assert.equal(P.getProducts().length, 10);
});
test('csv import: valid file creates products with initial stock history', () => {
  const r = C.importProducts('Name,SKU,Category,Price,Stock,LowStockThreshold\r\nImp One,imp-1,Misc,5.5,10,2\r\n"Imp, Two",IMP-2,Misc,3,0,1\r\n');
  assert.equal(r.imported, 2); assert.equal(P.getProducts().length, 12);
  assert.equal(H.getAdjustments().filter((h) => h.type === 'initial').length, 1); // only the product with stock > 0
});
test('csv import: one bad row means nothing is imported, with row numbers', () => {
  const r = C.importProducts('name,sku,category,price,stock,lowStockThreshold\nGood,G-1,Misc,5,1,1\nBad,WM-200,Misc,-5,1,1\nDup,G-1,Misc,5,1,1\n');
  assert.equal(r.ok, false); assert.equal(P.getProducts().length, 10);
  assert.ok(r.errors.some((e) => e.row === 3 && e.message.startsWith('sku')));
  assert.ok(r.errors.some((e) => e.row === 3 && e.message.startsWith('price')));
  assert.ok(r.errors.some((e) => e.row === 4 && /more than once/.test(e.message)));
});
test('csv import: missing column, empty file and row limit handled', () => {
  assert.match(C.importProducts('name,sku\nA,B\n').errors[0].message, /Missing column/);
  assert.equal(C.importProducts('').ok, false);
  const many = 'name,sku,category,price,stock,lowStockThreshold\n' + Array.from({ length: 201 }, (_, i) => `P${i},S-${i},M,1,1,1`).join('\n');
  assert.match(C.importProducts(many).errors[0].message, /Too many rows/);
});
test('csv: orders and activity exports have headers and data', () => {
  order('Export Me', item(MOUSE, 2));
  assert.ok(C.ordersCSV().includes('ORD-0001') && C.ordersCSV().includes('Wireless Mouse M200 x2'));
  assert.ok(C.activityCSV().startsWith('timestamp,type,description'));
});

console.log(`\n${passed} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
