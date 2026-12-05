import { escapeHtml } from '../utils.js';
import { openModal } from './modal.js';
import { showToast } from './toast.js';
import { ValidationError } from '../services/products.js';

export const field = (name, label, attrs, value = '', hint = '') => `
  <div class="field"><label for="f-${name}">${label}</label>
    <input id="f-${name}" name="${name}" ${attrs} value="${escapeHtml(value)}">
    ${hint ? `<p class="hint">${hint}</p>` : ''}<p class="error" id="e-${name}" role="alert"></p></div>`;

export function clearErrors(form) {
  form.querySelectorAll('.error').forEach((p) => { p.textContent = ''; });
  form.querySelectorAll('[aria-invalid]').forEach((i) => i.removeAttribute('aria-invalid'));
}

export function showErrors(form, errors) {
  Object.entries(errors).forEach(([name, msg]) => {
    const slot = form.querySelector(`#e-${name}`);
    if (slot) slot.textContent = msg;
    form.querySelector(`#f-${name}`)?.setAttribute('aria-invalid', 'true');
  });
  form.querySelector('[aria-invalid]')?.focus();
}

// onSubmit(data) does the work and returns the success message; throwing ValidationError shows field errors.
export function openFormModal({ title, html, submitLabel, onSubmit, onSuccess, onMount }) {
  const modal = openModal(title);
  modal.body.innerHTML = `<form novalidate>${html}
    <div class="modal-actions"><button type="button" class="btn" data-close>Cancel</button>
    <button type="submit" class="btn btn-primary">${escapeHtml(submitLabel)}</button></div></form>`;
  const form = modal.body.querySelector('form');
  onMount?.(form);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    clearErrors(form);
    try {
      const message = onSubmit(Object.fromEntries(new FormData(form)));
      modal.close();
      showToast(message, 'success');
      onSuccess?.();
    } catch (err) {
      if (err instanceof ValidationError) showErrors(form, err.errors);
      else { console.error(err); showToast(err.message, 'error'); }
    }
  });
  return modal;
}
