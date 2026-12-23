import { css, html } from 'lit';
import { DsElement, defineElement, getNextIndex } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';
import '../../icons/ds-icon.js';

export interface StepItem {
  id: string;
  label: string;
  description?: string;
  status?: 'completed' | 'current' | 'upcoming';
  done?: boolean;
  locked?: boolean;
  lockReason?: string;
  showCheck?: boolean;
}

/** Multi-step workflow progress indicator (default or workflow bar). */
export class DsStepper extends DsElement {
  static override properties = {
    steps: { type: Array },
    active: { type: String, reflect: true },
    orientation: { type: String, reflect: true },
    variant: { type: String, reflect: true },
    instant: { type: Boolean, reflect: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: block;
        width: 100%;
        --_brand: var(--ds-stepper-active-bg, var(--color-semantic-accent-control));
        --_brand-ink: var(--ds-stepper-active-ink, var(--color-semantic-text-inverse));
        --_halo: var(--ds-stepper-halo, color-mix(in srgb, var(--color-semantic-accent-control) 18%, transparent));
        --_idle: var(--ds-stepper-idle-marker, var(--color-semantic-background-surface-secondary));
        --_line-bg: var(--ds-stepper-line-bg, var(--color-semantic-border-subtle));
      }

      .rail {
        position: relative;
        width: 100%;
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
        outline: 0;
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

      .step[data-locked='true'] {
        cursor: not-allowed;
      }

      /* ── Workflow Variant (4-step workbench header rail) ── */
      .marker-slot {
        display: inline-flex;
        position: relative;
        flex-shrink: 0;
      }

      .marker-halo {
        display: none;
      }

      :host([variant='workflow']) .marker-slot {
        z-index: 2;
        width: 28px;
        height: 28px;
        display: inline-grid;
        place-items: center;
      }

      :host([variant='workflow']) .marker-halo {
        display: block;
        position: absolute;
        inset: -4px;
        z-index: 0;
        border-radius: var(--radius-full);
        background: var(--_halo);
        pointer-events: none;
        opacity: 0;
        transform: scale(0.72);
        transition:
          transform 260ms cubic-bezier(0.16, 1, 0.3, 1),
          opacity 200ms cubic-bezier(0.16, 1, 0.3, 1);
      }

      :host([variant='workflow']) .step[data-status='current'] .marker-halo {
        opacity: 1;
        transform: scale(1);
      }

      :host([variant='workflow']) .list {
        display: grid;
        grid-template-columns: repeat(var(--_step-segs, 3), minmax(0, 1fr)) 28px;
        align-items: start;
        justify-content: initial;
        column-gap: var(--space-3);
      }

      :host([variant='workflow']) {
        container-type: inline-size;
      }

      :host([variant='workflow']) .step {
        position: relative;
        flex-direction: column;
        align-items: flex-start;
        justify-content: flex-start;
        gap: 8px;
        flex: none;
        overflow: visible;
      }

      :host([variant='workflow']) .step:last-child {
        align-items: flex-end;
        text-align: right;
      }

      :host([variant='workflow']) .marker {
        position: relative;
        z-index: 1;
        display: inline-grid;
        place-items: center;
        width: 28px;
        height: 28px;
        border: 0;
        background: var(--_idle);
        color: var(--color-semantic-text-secondary);
        box-shadow: none;
        overflow: hidden;
        font-weight: var(--font-weight-normal);
        transition:
          background-color 220ms cubic-bezier(0.16, 1, 0.3, 1),
          color 220ms cubic-bezier(0.16, 1, 0.3, 1),
          transform 220ms cubic-bezier(0.16, 1, 0.3, 1);
      }

      :host([variant='workflow']) .marker::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: var(--radius-full);
        background: var(--_brand);
        z-index: 1;
        opacity: 0;
        transform: scale(0.5);
        pointer-events: none;
        transition:
          transform 260ms cubic-bezier(0.16, 1, 0.3, 1),
          opacity 200ms cubic-bezier(0.16, 1, 0.3, 1);
      }

      .step-icon {
        grid-area: 1 / 1;
        position: relative;
        z-index: 2;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition:
          transform 260ms cubic-bezier(0.16, 1, 0.3, 1),
          opacity 200ms cubic-bezier(0.16, 1, 0.3, 1);
      }

      .step-icon--num {
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        line-height: 1;
        font-variant-numeric: tabular-nums;
        opacity: 1;
        transform: scale(1) rotate(0deg);
      }

      .step-icon--check {
        opacity: 0;
        transform: scale(0.55) rotate(-14deg);
      }

      .step[data-show-check='true'] .step-icon--num {
        opacity: 0;
        transform: scale(0.55) rotate(12deg);
      }

      .step[data-show-check='true'] .step-icon--check {
        opacity: 1;
        transform: scale(1) rotate(0deg);
      }

      :host([variant='workflow']) .step:hover:not([data-locked='true']):not([data-status='current']) .marker {
        transform: scale(1.06);
      }

      :host([variant='workflow']) .step:active:not([data-locked='true']):not([data-status='current']) .marker {
        transform: scale(0.95);
        transition-duration: 100ms;
      }

      :host([variant='workflow']) .step[data-status='upcoming']:hover:not([data-locked='true']) .marker {
        background: var(--color-semantic-button-secondary-background-hover);
        color: var(--color-semantic-text-primary);
      }

      :host([variant='workflow']) .step[data-status='completed'] .marker,
      :host([variant='workflow']) .step[data-status='current'] .marker {
        background: var(--_idle);
        color: var(--_brand-ink);
        box-shadow: none;
        font-weight: var(--font-weight-normal);
      }

      :host([variant='workflow']) .step[data-status='completed'] .marker::after,
      :host([variant='workflow']) .step[data-status='current'] .marker::after {
        opacity: 1;
        transform: scale(1);
      }

      :host([variant='workflow']) .step[data-locked='true'][data-status='upcoming'] .marker {
        color: var(--color-semantic-text-tertiary);
        opacity: 0.65;
      }

      :host([variant='workflow']) .line {
        position: absolute;
        top: 12px;
        left: 27px;
        right: calc(-1 * var(--space-3) - 1px);
        height: 4px;
        min-width: 0;
        margin: 0;
        flex: none;
        z-index: 1;
        border-radius: var(--radius-full);
        overflow: hidden;
        background: var(--_line-bg);
      }

      :host([variant='workflow']) .line::before {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: inherit;
        background: var(--_brand);
        transform-origin: left center;
        transform: scaleX(0);
        transition: transform 260ms cubic-bezier(0.16, 1, 0.3, 1);
      }

      :host([variant='workflow']) .line::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: inherit;
        background: linear-gradient(
          90deg,
          color-mix(in srgb, var(--_brand) 55%, transparent) 0%,
          color-mix(in srgb, var(--_brand) 18%, transparent) 46%,
          transparent 78%
        );
        transform-origin: left center;
        transform: scaleX(0);
        opacity: 0;
        transition:
          transform 260ms cubic-bezier(0.16, 1, 0.3, 1),
          opacity 200ms cubic-bezier(0.16, 1, 0.3, 1);
      }

      :host([variant='workflow']) .step[data-done='true'] .line::before {
        transform: scaleX(1);
      }

      :host([variant='workflow']) .step[data-status='current']:not([data-done='true']) .line::after {
        transform: scaleX(1);
        opacity: 1;
      }

      :host([variant='workflow']) .label-wrap {
        width: 100%;
        max-width: 100%;
        min-width: 0;
        overflow: visible;
      }

      :host([variant='workflow']) .step:last-child .label-wrap {
        width: fit-content;
        max-width: none;
      }

      :host([variant='workflow']) .step:not(:first-child):not(:last-child) .label-wrap {
        transform: translateX(calc(-50% + 14px));
        text-align: center;
      }

      @container (max-width: 520px) {
        :host([variant='workflow']) .step:not(:first-child):not(:last-child) .label-wrap {
          transform: none;
          text-align: left;
          width: 100%;
          max-width: 100%;
        }
      }

      :host([variant='workflow']) .label {
        display: block;
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-tertiary);
        opacity: 0.85;
        white-space: normal;
        overflow-wrap: normal;
        line-height: 1.25;
        transition:
          color 240ms cubic-bezier(0.16, 1, 0.3, 1),
          opacity 240ms cubic-bezier(0.16, 1, 0.3, 1);
      }

      :host([variant='workflow']) .step[data-status='current'] .label {
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-primary);
        opacity: 1;
      }

      :host([variant='workflow']) .step:hover:not([data-locked='true']):not([data-status='current']) .label {
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-secondary);
        opacity: 1;
      }

      :host([variant='workflow']) .step[data-locked='true'][data-status='upcoming'] .label {
        color: var(--color-semantic-text-tertiary);
        opacity: 0.85;
      }

      :host([variant='workflow']) .step:focus-visible .marker {
        outline: 2px solid var(--color-semantic-ring-focus);
        outline-offset: 4px;
      }

      :host([variant='workflow'][instant]) .marker-halo,
      :host([variant='workflow'][instant]) .marker,
      :host([variant='workflow'][instant]) .marker::after,
      :host([variant='workflow'][instant]) .step-icon,
      :host([variant='workflow'][instant]) .line::before,
      :host([variant='workflow'][instant]) .line::after,
      :host([variant='workflow'][instant]) .label {
        transition: none;
        animation: none;
      }
    `,
  ];

  declare steps: StepItem[];
  declare active: string;
  declare orientation: 'horizontal' | 'vertical';
  declare variant: 'default' | 'workflow';
  declare instant: boolean;

  constructor() {
    super();
    this.steps = [];
    this.active = '';
    this.orientation = 'horizontal';
    this.variant = 'default';
    this.instant = false;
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

  override updated(): void {
    const rail = this.shadowRoot?.querySelector<HTMLElement>('.rail');
    if (!rail) return;
    const segs = Math.max(1, this.steps.length - 1);
    rail.style.setProperty('--_step-segs', String(segs));
  }

  private selectStep(step: StepItem, idx: number): void {
    if (step.locked) {
      this.emit('ds-step-blocked', { id: step.id, index: idx, reason: step.lockReason || '' });
      if (typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const marker = this.shadowRoot?.querySelector<HTMLElement>(`.step[data-step-id="${CSS.escape(step.id)}"] .marker`);
        marker?.animate?.(
          [
            { transform: 'translateX(0)' },
            { transform: 'translateX(-3px)' },
            { transform: 'translateX(3px)' },
            { transform: 'translateX(0)' },
          ],
          { duration: 180, easing: 'ease-out' },
        );
      }
      return;
    }
    this.active = step.id;
    this.emit('ds-step-change', { id: step.id, index: idx });
  }

  private onKeyDown(event: KeyboardEvent, currentStep: StepItem): void {
    const unlocked = this.steps.filter((s) => !s.locked);
    if (!unlocked.length) return;
    const curPos = unlocked.findIndex((s) => s.id === currentStep.id);
    if (curPos < 0) return;

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.selectStep(currentStep, this.steps.indexOf(currentStep));
      return;
    }

    const dir = this.orientation === 'vertical' ? 'vertical' : 'horizontal';
    const nextPos = getNextIndex(curPos, unlocked.length, event.key, dir);
    if (nextPos >= 0) {
      event.preventDefault();
      const target = unlocked[nextPos];
      const fullIdx = this.steps.indexOf(target);
      this.selectStep(target, fullIdx);
      const btn = this.shadowRoot?.querySelector<HTMLButtonElement>(`.step[data-step-id="${CSS.escape(target.id)}"]`);
      btn?.focus();
    }
  }

  override render() {
    const workflow = this.variant === 'workflow';
    return html`
      <div class="rail">
        <div part="base" class="list" role="list">
          ${this.steps.map((step, idx) => {
            const status = this.resolveStatus(step, idx);
            const showCheck = workflow
              ? Boolean(step.showCheck ?? (status === 'completed'))
              : status === 'completed';
            const done = Boolean(step.done ?? (status === 'completed'));
            return html`
              <button
                part="step"
                type="button"
                class="step"
                role="listitem"
                data-step-id=${step.id}
                data-status=${status}
                data-done=${done ? 'true' : 'false'}
                data-locked=${step.locked ? 'true' : 'false'}
                data-show-check=${showCheck ? 'true' : 'false'}
                title=${step.locked && step.lockReason ? step.lockReason : ''}
                aria-disabled=${step.locked ? 'true' : 'false'}
                aria-current=${status === 'current' ? 'step' : 'false'}
                aria-label=${workflow ? `Step ${idx + 1}: ${step.label}` : step.label}
                @click=${() => this.selectStep(step, idx)}
                @keydown=${(e: KeyboardEvent) => this.onKeyDown(e, step)}
              >
                <span class="marker-slot" aria-hidden="true">
                  ${workflow ? html`<span class="marker-halo"></span>` : null}
                  <span part="marker" class="marker">
                    ${workflow
                      ? step.locked
                        ? html`<span class="step-icon"><ds-icon name="lock" size="12"></ds-icon></span>`
                        : html`
                            <span class="step-icon step-icon--num">${idx + 1}</span>
                            <span class="step-icon step-icon--check">
                              <ds-icon name="check" size="14"></ds-icon>
                            </span>
                          `
                      : showCheck
                        ? html`<ds-icon name="check" size="12"></ds-icon>`
                        : idx + 1}
                  </span>
                </span>
                <span class="label-wrap">
                  <span part="label" class="label">${step.label}</span>
                  ${step.description ? html`<span class="desc">${step.description}</span>` : null}
                </span>
                <span class="line" aria-hidden="true"></span>
              </button>
            `;
          })}
        </div>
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
