import { css, html } from 'lit';
import { DsElement, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';
import '../../icons/ds-icon.js';

export interface StepItem {
  id: string;
  label: string;
  description?: string;
  status?: 'completed' | 'current' | 'upcoming';
}

/** Multi-step workflow progress indicator (horizontal or vertical). */
export class DsStepper extends DsElement {
  static override properties = {
    steps: { type: Array },
    active: { type: String, reflect: true },
    orientation: { type: String, reflect: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: block;
      }

      .list {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2);
        width: 100%;
      }

      :host([orientation='vertical']) .list {
        flex-direction: column;
        align-items: stretch;
        gap: var(--space-3);
      }

      .step {
        flex: 1 1 0;
        display: flex;
        flex-direction: row;
        align-items: center;
        gap: var(--space-2);
        min-width: 0;
        padding: 0;
        border: 0;
        background: transparent;
        color: var(--color-semantic-text-secondary);
        font-family: inherit;
        text-align: left;
        cursor: pointer;
      }

      .step:last-child {
        flex: 0 0 auto;
      }

      :host([orientation='vertical']) .step {
        width: 100%;
        gap: var(--space-3);
      }

      .line {
        flex: 1;
        height: 1px;
        min-width: 16px;
        margin: 0 var(--space-2);
        background: var(--color-semantic-border-subtle);
      }

      .step:last-child .line,
      :host([orientation='vertical']) .line {
        display: none;
      }

      .step[data-status='completed'] .line {
        background: var(--color-semantic-text-primary);
      }

      .marker {
        position: relative;
        z-index: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        border-radius: var(--radius-full);
        border: 1px solid var(--color-semantic-border-default);
        background: var(--color-semantic-background-surface);
        color: var(--color-semantic-text-secondary);
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-medium);
        flex-shrink: 0;
        transition:
          background-color var(--motion-duration-basic) ease,
          border-color var(--motion-duration-basic) ease,
          color var(--motion-duration-basic) ease;
      }

      .step[data-status='completed'] .marker {
        border-color: var(--color-semantic-text-primary);
        background: var(--color-semantic-text-primary);
        color: var(--color-semantic-background-canvas);
      }

      .step[data-status='current'] .marker {
        border-color: var(--color-semantic-text-primary);
        background: var(--color-semantic-background-surface);
        box-shadow: 0 0 0 1px var(--color-semantic-text-primary);
        color: var(--color-semantic-text-primary);
        font-weight: var(--font-weight-semibold);
      }

      .label {
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-secondary);
        white-space: nowrap;
      }

      .step[data-status='current'] .label {
        color: var(--color-semantic-text-primary);
        font-weight: var(--font-weight-medium);
      }

      .step[data-status='completed'] .label {
        color: var(--color-semantic-text-primary);
      }

      .desc {
        font-size: var(--font-size-xs);
        color: var(--color-semantic-text-tertiary);
      }
    `,
  ];

  declare steps: StepItem[];
  declare active: string;
  declare orientation: 'horizontal' | 'vertical';

  constructor() {
    super();
    this.steps = [];
    this.active = '';
    this.orientation = 'horizontal';
  }

  private resolveStatus(step: StepItem, idx: number): 'completed' | 'current' | 'upcoming' {
    if (step.status) return step.status;
    if (this.active) {
      const activeIdx = this.steps.findIndex((s) => s.id === this.active);
      if (activeIdx >= 0) {
        if (idx < activeIdx) return 'completed';
        if (idx === activeIdx) return 'current';
        return 'upcoming';
      }
    }
    return idx === 0 ? 'current' : 'upcoming';
  }

  private selectStep(step: StepItem, idx: number): void {
    this.active = step.id;
    this.emit('ds-step-change', { id: step.id, index: idx });
  }

  override render() {
    return html`
      <div part="base" class="list" role="list">
        ${this.steps.map((step, idx) => {
          const status = this.resolveStatus(step, idx);
          return html`
            <button
              part="step"
              type="button"
              class="step"
              role="listitem"
              data-step-id=${step.id}
              data-status=${status}
              aria-current=${status === 'current' ? 'step' : 'false'}
              @click=${() => this.selectStep(step, idx)}
            >
              <span part="marker" class="marker">
                ${status === 'completed'
                  ? html`<ds-icon name="check" size="12"></ds-icon>`
                  : idx + 1}
              </span>
              <span part="label" class="label">${step.label}</span>
              ${step.description ? html`<span class="desc">${step.description}</span>` : null}
              <span class="line" aria-hidden="true"></span>
            </button>
          `;
        })}
      </div>
    `;
  }
}

defineElement('ds-stepper', DsStepper);

declare global {
  interface HTMLElementTagNameMap {
    'ds-stepper': DsStepper;
  }
}
