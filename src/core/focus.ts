/** Compute wrapped or bounded next index for keyboard list/menu/group navigation. */
export function getNextIndex(
  current: number,
  length: number,
  key: string,
  orientation: 'vertical' | 'horizontal' | 'both' = 'vertical',
): number {
  if (length <= 0) return -1;
  const allowVertical = orientation === 'vertical' || orientation === 'both';
  const allowHorizontal = orientation === 'horizontal' || orientation === 'both';

  if ((allowVertical && key === 'ArrowDown') || (allowHorizontal && key === 'ArrowRight')) {
    return current < 0 ? 0 : (current + 1) % length;
  }
  if ((allowVertical && key === 'ArrowUp') || (allowHorizontal && key === 'ArrowLeft')) {
    return current < 0 ? length - 1 : (current - 1 + length) % length;
  }
  if (key === 'Home') return 0;
  if (key === 'End') return length - 1;
  return -1;
}

/** Restore focus safely to a prior trigger element when an overlay closes. */
export function restoreFocus(target: HTMLElement | null | undefined): void {
  if (!target || !target.isConnected) return;
  if (typeof target.focus === 'function') {
    target.focus({ preventScroll: true });
  }
}
