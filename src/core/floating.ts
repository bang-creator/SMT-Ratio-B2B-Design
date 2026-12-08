import { autoUpdate, computePosition, flip, offset, shift, size, type Placement } from '@floating-ui/dom';

export interface FloatingOptions {
  placement?: Placement;
  offsetPx?: number;
  matchWidth?: boolean;
}

/**
 * Position a Top-Layer popover/tooltip element relative to a reference trigger
 * using @floating-ui/dom and CSS custom properties (--ds-x, --ds-y, --ds-trigger-width).
 */
export function attachFloating(
  reference: HTMLElement,
  floating: HTMLElement,
  options: FloatingOptions = {},
): () => void {
  const { placement = 'bottom-start', offsetPx = 6, matchWidth = false } = options;

  const middleware = [
    offset(offsetPx),
    flip({ padding: 8 }),
    shift({ padding: 8 }),
  ];

  if (matchWidth) {
    middleware.push(
      size({
        apply({ rects }) {
          floating.style.setProperty('--ds-trigger-width', `${Math.round(rects.reference.width)}px`);
        },
      }),
    );
  }

  let disposed = false;

  const update = async () => {
    if (disposed || !reference.isConnected || !floating.isConnected) return;
    const { x, y, placement: resolvedPlacement } = await computePosition(reference, floating, {
      strategy: 'fixed',
      placement,
      middleware,
    });
    if (disposed) return;
    floating.style.setProperty('--ds-x', `${Math.round(x)}px`);
    floating.style.setProperty('--ds-y', `${Math.round(y)}px`);
    floating.dataset.placement = resolvedPlacement;
  };

  const stopAutoUpdate = autoUpdate(reference, floating, () => {
    void update();
  });

  return () => {
    disposed = true;
    stopAutoUpdate();
  };
}
