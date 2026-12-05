# StockFlow - Smart Inventory & Order Management System

An internal tool for a fictional e-commerce business: manage products, track stock, process orders and see basic analytics.
Built with **HTML5, CSS3 and vanilla JavaScript (ES modules)**. Data is saved in the browser with **LocalStorage**. No frameworks, no build step.

- **Live demo:** <ADD YOUR DEPLOYED LINK HERE>
- **Repository:** <ADD YOUR GITHUB LINK HERE>

## Screenshots
| Dashboard | Products |
|---|---|
| ![Dashboard](screenshots/dashboard.png) | ![Products](screenshots/products.png) |
| **Inventory** | **Orders** |
| ![Inventory](screenshots/inventory.png) | ![Orders](screenshots/orders.png) |
| **Activity log** | **Mobile / dark mode** |
| ![Activity log](screenshots/activity.png) | ![Mobile](screenshots/mobile-dark.png) |

## Features
- **Dashboard** - total products, total orders, total revenue, low-stock products, recent orders, top sellers (all calculated live).
- **Products** - add, edit, delete; search by name or SKU; category filter; sort by name, price or stock; full validation with unique SKUs.
- **Inventory** - current stock, increase/decrease with a reason, per-product low-stock thresholds, low and out-of-stock flags, a low-stock alert banner, and a full adjustment history.
- **Orders** - multi-item orders, details view, search and status filter, status updates, cancellation.
- **Activity log** - every product, stock and order action with a description and timestamp, filterable by type.
- **UI/UX** - responsive (desktop, tablet, mobile), loading / empty / error states, success and error toasts, confirmation before destructive actions, dark mode.
- **Bonus** - smart low-stock alerts, CSV export (products, orders, activity), CSV product import with validation, dark mode.

## Run locally
ES modules do not load from `file://`, so serve the folder with any static server:

```bash
git clone <your-repo-url>
cd stockflow
python3 -m http.server 8000      # then open http://localhost:8000
# or use the "Live Server" extension in VS Code
```

Sample data (10 fictional products) is loaded on first visit. To start over, run `StockFlow.resetAll()` in the browser console and reload.

## Run the tests
```bash
npm test        # Node 18+, no dependencies to install
```
The suite tests the service layer (all business rules) against a fake LocalStorage. It covers every order rule, stock limits, validation, CSV import/export and the dashboard figures.

## Architecture
```
js/
  storage.js      the only file that touches LocalStorage
  services/       ALL business rules (the UI never changes data directly)
    products.js   validation, create/update/delete, search, sort
    inventory.js  applyStockChange(): the only function that writes stock
    orders.js     create, status transitions, cancel
    stockHistory.js, activity.js, analytics.js, csv.js
  views/          one file per screen (render HTML, call services)
  ui/             shared pieces: modal, form helpers, toasts, badges, theme, download
  router.js       hash-based routing (#/orders)
```
Views call services; services call `storage.js`. Because stock is only ever written by `applyStockChange()`, the "stock never goes negative" rule exists in exactly one place and cannot be bypassed from the UI.

## Business rules and where they are enforced
| Rule | Where |
|---|---|
| Creating an order reduces stock | `createOrder()` in `services/orders.js` |
| No order without enough stock | All lines are checked before anything is changed; duplicate lines for one product are added together |
| Cancelling restores stock | `cancelOrder()` |
| Cancelling twice restores once | `cancelOrder()` refuses an order that is already `Cancelled` |
| Completed order cannot go back to Pending | The status transition table gives `Completed` no allowed next state |
| Stock never negative | `applyStockChange()` in `services/inventory.js`, plus validation in the forms |
| Multi-step changes are all-or-nothing | If saving fails halfway, products, history and orders are restored from a snapshot |

## Design decisions and assumptions
The brief leaves these open, so these are my choices:
- Order flow is **Pending -> Processing -> Completed**; statuses only move forward. **Cancelled** is final.
- **Completed orders cannot be cancelled** (a delivered order would be a return, which is out of scope).
- Orders store a **copy of each product's name, SKU and price** at the time of the order, so later edits or deletions do not change old orders.
- **Revenue and top sellers exclude cancelled orders.** "Total orders" counts every order.
- Editing a product never changes its stock; stock changes only through Inventory or Orders, so every change is in the history.
- Deleting a product keeps its past orders and stock history. Cancelling an order that contains a deleted product restores stock for the other items only.
- "Low-stock products" on the dashboard means products at or below their threshold, including out-of-stock ones.
- CSV import is all-or-nothing and limited to 200 rows. Text cells starting with `=`, `+`, `-` or `@` are prefixed with an apostrophe on export to prevent spreadsheet formula injection.

## Known limitations
- Data lives in one browser (LocalStorage): it is not shared between devices or users, and there is no login.
- If two tabs change the same data at the same moment, the last write wins.
- LocalStorage holds about 5 MB; the activity log is capped at 500 entries and stock history at 1000.

## AI usage
AI assistants were used throughout this project. See [AI_USAGE.md](AI_USAGE.md) for the prompts, what I changed, how I tested and one incorrect suggestion I caught.
