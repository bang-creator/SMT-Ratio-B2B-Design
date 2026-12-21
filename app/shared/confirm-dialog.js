/**
 * Shared confirmation modal controller for destructive product actions.
 * Never executes `onConfirm` when the target `<ds-dialog>` is missing.
 */
export function createConfirmDialogController({
  dialog,
  confirmSelector = '[data-ux-confirm-submit]',
  cancelSelector = '[data-ux-dialog-close]',
  titleSelector = '[data-ux-confirm-title]',
  descSelector = '[data-ux-confirm-desc]',
  openDialogSmooth,
  closeDialogSmooth,
} = {}) {
  let pendingConfirm = null;

  const cancel = () => {
    pendingConfirm = null;
    if (dialog) closeDialogSmooth?.(dialog);
  };

  if (dialog) {
    dialog.addEventListener('ds-close', (e) => {
      if (e.target !== dialog) return;
      pendingConfirm = null;
    });
    if (cancelSelector) {
      dialog.querySelectorAll(cancelSelector).forEach((btn) => {
        btn.addEventListener('click', cancel);
      });
    }
    const confirmBtn = dialog.querySelector(confirmSelector);
    confirmBtn?.addEventListener('click', () => {
      const cb = pendingConfirm;
      pendingConfirm = null;
      closeDialogSmooth?.(dialog);
      cb?.();
    });
  }

  return {
    open({ title, description, label, confirmLabel, onConfirm } = {}) {
      if (!dialog) {
        console.error('[confirm-dialog] Missing confirmation dialog; refusing destructive action.');
        return false;
      }
      const titleEl = titleSelector ? dialog.querySelector(titleSelector) : null;
      const descEl = descSelector ? dialog.querySelector(descSelector) : null;
      const confirmBtn = confirmSelector ? dialog.querySelector(confirmSelector) : null;
      if (titleEl && title !== undefined) titleEl.textContent = title;
      if (descEl && description !== undefined) descEl.textContent = description;
      if (confirmBtn && confirmLabel !== undefined) confirmBtn.textContent = confirmLabel;
      if (label !== undefined) dialog.setAttribute('label', label);
      pendingConfirm = typeof onConfirm === 'function' ? onConfirm : null;
      openDialogSmooth?.(dialog);
      return true;
    },
    cancel,
  };
}
