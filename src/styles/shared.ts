import { css } from 'lit';

/** Shared base styles adopted by all <ds-*> Shadow DOM components. */
export const dsSharedStyles = css`
  :host {
    box-sizing: border-box;
    font-family: var(--font-family-sans);
    color: var(--color-semantic-text-primary);
    --_ds-tonal-hover: color-mix(in srgb, var(--color-semantic-text-primary) 6%, var(--color-semantic-background-surface-secondary));
    --_ds-tonal-danger: color-mix(in srgb, var(--color-semantic-text-danger) 10%, var(--color-semantic-background-surface-secondary));
  }

  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  [hidden] {
    display: none !important;
  }

  .ds-scroll {
    --_ds-sb-thumb: transparent;
  }

  .ds-scroll:hover,
  .ds-scroll:focus-within {
    --_ds-sb-thumb: var(--color-semantic-border-strong);
  }

  .ds-scroll::-webkit-scrollbar {
    width: 4px;
    height: 4px;
  }

  .ds-scroll::-webkit-scrollbar-track {
    background: transparent;
  }

  .ds-scroll::-webkit-scrollbar-thumb {
    background: var(--_ds-sb-thumb);
    border-radius: var(--radius-full);
  }

  .ds-scroll::-webkit-scrollbar-thumb:hover {
    background: var(--color-semantic-text-secondary);
  }

  @supports not selector(::-webkit-scrollbar) {
    .ds-scroll {
      scrollbar-width: thin;
      scrollbar-color: var(--_ds-sb-thumb) transparent;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      animation-duration: 0.01ms !important;
      transition-duration: 0.01ms !important;
    }
  }
`;
