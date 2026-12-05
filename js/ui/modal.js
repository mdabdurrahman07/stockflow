// Uses the native <dialog>: focus trapping and Esc-to-close come for free.
function makeDialog() {
  const dlg = document.createElement('dialog');
  dlg.className = 'modal';
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg || e.target.closest('[data-close]')) dlg.close('cancel');
  });
  dlg.addEventListener('close', () => dlg.remove());
  return dlg;
}

export function openModal(title) {
  const dlg = makeDialog();
  dlg.innerHTML = `<h2 class="modal-title"></h2><div class="modal-body"></div>`;
  dlg.querySelector('.modal-title').textContent = title;
  document.body.appendChild(dlg);
  dlg.showModal();
  return { body: dlg.querySelector('.modal-body'), close: () => dlg.close('done') };
}

// Resolves true only if the user clicks the confirm button.
export function confirmDialog({ title, message, confirmLabel = 'Delete' }) {
  return new Promise((resolve) => {
    const dlg = makeDialog();
    dlg.innerHTML = `<h2 class="modal-title"></h2><p class="modal-message"></p>
      <div class="modal-actions"><button type="button" class="btn" data-close>Cancel</button>
      <button type="button" class="btn btn-danger" data-ok></button></div>`;
    dlg.querySelector('.modal-title').textContent = title;
    dlg.querySelector('.modal-message').textContent = message;
    const okBtn = dlg.querySelector('[data-ok]');
    okBtn.textContent = confirmLabel;
    okBtn.addEventListener('click', () => dlg.close('ok'));
    dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok'));
    document.body.appendChild(dlg);
    dlg.showModal();
  });
}
