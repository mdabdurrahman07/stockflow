import { openModal } from '../ui/modal.js';
import { showToast } from '../ui/toast.js';
import { downloadFile } from '../ui/download.js';
import { importProducts, toCSV, MAX_IMPORT_ROWS } from '../services/csv.js';
import { escapeHtml } from '../utils.js';

const MAX_BYTES = 1_000_000;
const TEMPLATE = toCSV(['name', 'sku', 'category', 'price', 'stock', 'lowStockThreshold'], [['Example Cable', 'EX-001', 'Accessories', '9.99', 25, 5]]);

export function openImportDialog(onDone) {
  const modal = openModal('Import products from CSV');
  modal.body.innerHTML = `
    <p>Columns: <code>name, sku, category, price, stock, lowStockThreshold</code>. Up to ${MAX_IMPORT_ROWS} rows.
    If any row has a problem, nothing is imported.</p>
    <p><button type="button" class="btn" id="imp-template">Download template</button></p>
    <div class="field"><label for="imp-file">CSV file</label><input type="file" id="imp-file" accept=".csv,text/csv"></div>
    <div id="imp-result" role="alert"></div>
    <div class="modal-actions"><button type="button" class="btn" data-close>Cancel</button>
      <button type="button" class="btn btn-primary" id="imp-go" disabled>Import</button></div>`;
  const $ = (sel) => modal.body.querySelector(sel);
  const showProblems = (errors) => {
    $('#imp-result').innerHTML = `<p class="error"><strong>Nothing was imported.</strong></p><ul class="error">
      ${errors.slice(0, 10).map((e) => `<li>${e.row ? `Row ${e.row}: ` : ''}${escapeHtml(e.message)}</li>`).join('')}
      ${errors.length > 10 ? `<li>and ${errors.length - 10} more</li>` : ''}</ul>`;
  };

  $('#imp-template').addEventListener('click', () => downloadFile('products-template.csv', TEMPLATE));
  $('#imp-file').addEventListener('change', (e) => { $('#imp-go').disabled = !e.target.files.length; $('#imp-result').innerHTML = ''; });
  $('#imp-go').addEventListener('click', async () => {
    const file = $('#imp-file').files[0];
    if (!file) return;
    if (file.size > MAX_BYTES) { showProblems([{ row: null, message: 'The file is larger than 1 MB.' }]); return; }
    const result = importProducts(await file.text());
    if (!result.ok) { showProblems(result.errors); return; }
    modal.close();
    showToast(`Imported ${result.imported} product(s)`, 'success');
    onDone();
  });
}
