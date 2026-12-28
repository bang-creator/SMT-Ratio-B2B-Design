import { createConfirmDialogController } from '../../shared/confirm-dialog.js';
import { notifyUnassigned } from '../administration/notifications.js';

export function previewAccessChange(ctx, reason) {
  const caseId = 'CASE-2026-0147';
  const unassigned = reason === 'access-revoked';
  const disabled = reason === 'account-disabled';
  const viewingCase = ctx.store.activeNav === 'case-detail' && ctx.store.activeCaseId === caseId;
  if (unassigned) {
    const c = ctx.store.cases.find(item => item.id === caseId);
    if (!c || c.accessRevoked) return;
    c.accessRevoked = true;
    ctx.fn.renderCaseQueueRows();
    notifyUnassigned(caseId);
    if (!viewingCase) return;
  }

  const title = unassigned ? 'Case access revoked' : disabled ? 'Account disabled' : 'Account deleted';
  const description = unassigned
    ? `You’ve been unassigned from ${caseId} and can no longer view or edit this case.`
    : disabled
      ? 'Your account has been disabled. Contact your administrator to restore access.'
      : 'Your account has been deleted. Contact your administrator if you need access.';
  showWorkspaceNotice(ctx, {
    title, description,
    confirmLabel: unassigned ? 'Back to Case analysis' : 'Back to sign in',
    onConfirm: () => {
      if (!unassigned) return location.replace('./login.html');
      ctx.fn.setActiveNavView('home');
      ctx.store.activeCaseId = null;
    },
  });
}

const notices = new WeakMap();

export function showWorkspaceNotice(ctx, options) {
  document.querySelectorAll('ds-dialog[open]').forEach(ctx.closeDialogSmooth);
  ctx.hideUxToast();
  const dialog = document.getElementById('modal-access-change');
  if (!notices.has(dialog)) {
    notices.set(dialog, createConfirmDialogController({
      dialog, openDialogSmooth: ctx.openDialogSmooth, closeDialogSmooth: ctx.closeDialogSmooth,
    }));
  }
  notices.get(dialog).open({ ...options, label: options.title });
}
