import { css } from 'lit';

/** Shared base styles adopted by all <ds-*> Shadow DOM components. */
export const dsSharedStyles = css`
  :host {
    box-sizing: border-box;
    font-family: var(--font-family-sans);
    color: var(--color-semantic-text-primary);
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
