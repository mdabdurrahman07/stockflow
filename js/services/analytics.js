import { getProducts } from './products.js';
import { getOrders, ORDER_STATUS } from './orders.js';
import { getLowStockProducts } from './inventory.js';

const roundMoney = (n) => Math.round(n * 100) / 100;

// Best sellers by units, from the item snapshots stored on each order. Cancelled orders never count.
function topSelling(liveOrders, limit) {
  const byProduct = new Map();
  liveOrders.forEach((o) => o.items.forEach((i) => {
    const row = byProduct.get(i.productId) ?? { productId: i.productId, name: i.name, sku: i.sku, units: 0, revenue: 0 };
    row.units += i.quantity;
    row.revenue += i.lineTotal;
    byProduct.set(i.productId, row);
  }));
  return [...byProduct.values()]
    .map((r) => ({ ...r, revenue: roundMoney(r.revenue) }))
    .sort((a, b) => b.units - a.units || b.revenue - a.revenue)
    .slice(0, limit);
}

// Everything on the dashboard is calculated here, from live data, on every visit.
export function getDashboardStats() {
  const orders = getOrders();
  const live = orders.filter((o) => o.status !== ORDER_STATUS.CANCELLED);
  return {
    totalProducts: getProducts().length,
    totalOrders: orders.length,
    cancelledOrders: orders.length - live.length,
    totalRevenue: roundMoney(live.reduce((sum, o) => sum + o.total, 0)),
    lowStock: getLowStockProducts(),
    recentOrders: orders.slice(0, 5), // orders are stored newest first
    topSelling: topSelling(live, 5),
  };
}
