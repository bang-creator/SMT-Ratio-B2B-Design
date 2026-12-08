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

  :focus-visible {
    outline: 2px solid var(--color-semantic-ring-focus);
    outline-offset: 2px;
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
