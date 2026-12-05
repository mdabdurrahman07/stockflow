# AI Usage

**Tool used:** Claude (Anthropic), in the claude.ai chat interface. I gave it the assessment PDF and worked through the project one module at a time.

**How I worked:** I asked for a plan first, agreed the build order and the business decisions, then built six modules in sequence. After each module I applied the files, checked the result and moved on.

| Module | What it covers |
|---|---|
| 1 | Project setup, LocalStorage layer, activity log service, router, app shell |
| 2 | Product management (CRUD, search, filter, sort, validation) |
| 3 | Inventory (stock adjustments, thresholds, history) |
| 4 | Orders (all five business rules, status flow, cancellation) |
| 5 | Dashboard, activity log screen, dark mode |
| 6 | CSV import/export, accessibility fixes, automated tests, README |

---

## 1. Prompts used

These are the prompts I sent, quoted as I wrote them.

**Prompt 1 - plan before code**
> This is job Assessment Task I have 48 hours using ai is mandatory i know you can build this easily so first go through this pdf first and tell me how you gonna setup the work flow and how the website will be build

*Result:* A plan with the folder structure, a three-layer design (storage, services, views), the data model, a table showing where each of the five order rules would be enforced, and a module order. It also listed assumptions the PDF leaves open (status flow, whether completed orders can be cancelled, whether revenue includes cancelled orders), which I reviewed and accepted.

**Prompt 2 - build module by module, with structure shown**
> Yes I want you to build the project module by module and please before providing the first module give a heading that this is first module project tree which folder has which file and the description also note that all the business logics will be mine

*Result:* Module 1 delivered with a heading, a project tree and a description of every file. It was tested in Node and I ran it in my browser.

**Prompt 3 - feedback and a change of delivery format**
> Okay Everything is working as expected now please lets move forward in the next modules and you don't need to provide me the whole folder again just provide the file and tell where i need to change with a project tree and module 3 will be last ?

*Result:* From Module 2 on, each delivery contained only new and changed files, a tree marking NEW / EDIT / REPLACED, and the exact lines to change. The AI also corrected my assumption: the plan had more than three modules, so Module 3 was not the last.

---

## 2. AI-generated code I used

**a) Order status rules (`js/services/orders.js`).** This is the "completed cannot go back to Pending" rule. Completed has no allowed next states, so no code path can reach Pending from it.
```js
const TRANSITIONS = {
  Pending: ['Processing', 'Completed', 'Cancelled'],
  Processing: ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};
```

**b) Cancelling twice restores stock once (`js/services/orders.js`).** The status check at the start of `cancelOrder` refuses a second cancel before any stock is touched. The status dropdown's "Cancelled" option goes through the same function.
```js
if (order.status === ORDER_STATUS.CANCELLED)
  throw new Error(`Order ${order.number} is already cancelled. Its stock was restored once.`);
```

**c) Single place that changes stock (`js/services/inventory.js`).** All stock changes, from manual adjustments, orders and cancellations, go through one function, so "stock never negative" is enforced once.
```js
const newStock = product.stock + delta;
if (newStock < 0) throw new Error(`Not enough stock for "${product.name}": ${product.stock} available.`);
```

**d) Check everything first, undo if anything fails (`js/services/orders.js`).** `createOrder` checks every line against stock before changing anything. If saving then fails part-way, the snapshot restores the products and history.
```js
const snapshot = takeSnapshot();
try {
  orderItems.forEach((i) => applyStockChange(i.productId, -i.quantity, { type: ADJUSTMENT_TYPES.ORDER, reason: `Order ${order.number}` }));
  saveOrders([order, ...orders]);
} catch (err) {
  restoreSnapshot(snapshot);
  throw err;
}
```

**e) Escaping user text (`js/utils.js`).** Names and customer names are inserted into the page with `innerHTML`, so they pass through `escapeHtml` first to prevent script injection.

---

## 3. Modifications I made to AI-generated code

I applied each module's files and the small edits to existing files by hand. These were the stylesheet links in `index.html`, the route registrations in `js/app.js`, the initial-stock hook in `js/services/products.js` and the storage-save check in `js/services/inventory.js`.

I reviewed the business decisions the AI proposed and accepted them as my own design choices (documented in the README):
- Orders move forward only (Pending, Processing, Completed). Cancelled is final.
- Completed orders cannot be cancelled.
- Revenue and top sellers leave out cancelled orders, while Pending and Processing orders count.
- Editing a product never changes its stock.


---

## 4. How I tested the generated code

**Automated tests.** The project has a test suite (`npm test`, 28 tests, no dependencies). It runs the service layer against a fake LocalStorage and covers:
- all five order rules, including five repeated cancels restoring stock only once
- a multi-line order where the second line is short leaving the first line's stock unchanged
- stock reaching 0 but never going below it
- validation of products, quantities and thresholds
- rollback when storage fails part-way through an order
- the dashboard totals, where cancelled orders leave revenue and top sellers
- CSV quoting, formula protection, import errors with row numbers, and the export/import round trip

**Limits of the automated tests.** No browser was available while the AI built the project. Its checks of the screens were limited to rendering each one into a stand-in container and inspecting the generated HTML. Clicks, forms, modals, dark mode and downloads were never run by the AI, so I checked those myself.

**Manual checks in the browser.** **[YOU: tick only what you really did, and delete the rest.]**
- [ ] Products: add, edit, delete, duplicate SKU error, search, category filter, sort
- [ ] Inventory: increase, decrease, decrease below 0 (blocked), threshold change, history rows
- [ ] Orders: create, order more than stock (blocked), cancel (stock restored), cancel again (blocked), move a completed order back (blocked)
- [ ] Dashboard figures change after creating and cancelling an order
- [ ] Dark mode, and mobile layout under 700px
- [ ] CSV export opens in a spreadsheet; import accepts a good file and rejects a bad one

**A test bug I caught.** One automated test failed after I added the dashboard checks. The cause was the test itself: it used one-character customer names ("A", "B"), which the app correctly rejects because names must have at least 2 characters. The fix was in the test, not in the app code.

---

## 5. An incorrect AI suggestion and how I handled it

**The problem.** In Module 3, the AI wrote `applyStockChange` in `js/services/inventory.js` so that it called `save(KEYS.PRODUCTS, ...)` and ignored the result. But `save()` in `js/storage.js` does not throw when LocalStorage fails (for example when it is full). It catches the error and returns `false`. So if the write failed, the stock history entry would still be recorded while the product's stock was never saved, leaving the two out of sync.

**How it was found.** The AI noticed this in Module 4, while writing the order rollback logic that relies on that function throwing on failure.

**The fix.** The function now checks the result and throws:
```js
if (!save(KEYS.PRODUCTS, products.map((p) => (p.id === productId ? updated : p)))) {
  throw new Error('Could not save: browser storage is full or unavailable.');
}
```

**How I checked it.** The test "orders: storage failure part-way rolls everything back" in `tests/run.js` simulates a storage failure on the second product save during a two-item order. It confirms that stock, history and orders all return to their previous state.

