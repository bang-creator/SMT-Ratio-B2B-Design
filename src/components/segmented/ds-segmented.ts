import { css, html } from 'lit';
import { DsFormControl, defineElement, getNextIndex } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';
import '../../icons/ds-icon.js';
import type { DsIconName } from '../../icons/ds-icon.js';

export interface SegmentedOption {
  value: string;
  label: string;
  icon?: DsIconName;
  ariaLabel?: string;
  title?: string;
  disabled?: boolean;
}

/**
 * Form-associated segmented control with sliding tonal thumb and arrow-key navigation.
 * Supports `options` property or slotted `<button value="...">` items.
 */
export class DsSegmented extends DsFormControl {
  static override properties = {
    ...DsFormControl.properties,
    options: { type: Array },
    value: { type: String, reflect: true },
    defaultValue: { type: String, attribute: false },
    size: { type: String, reflect: true },
    pill: { type: Boolean, reflect: true },
    ghost: { type: Boolean, reflect: true },
    block: { type: Boolean, reflect: true },
    allowEmpty: { type: Boolean, reflect: true, attribute: 'allow-empty' },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: inline-block;
      }

      :host([block]) {
        display: block;
        width: 100%;
      }

      .track {
        position: relative;
        display: inline-flex;
        align-items: center;
        gap: 2px;
        width: 100%;
        padding: 2px;
        border-radius: var(--radius-md);
        background: var(--color-semantic-background-segmented);
      }

      :host([pill]) .track {
        border-radius: var(--radius-full);
      }

      :host([ghost]) .track {
        background: transparent;
      }

      .thumb {
        position: absolute;
        top: 2px;
        bottom: 2px;
        left: 0;
        width: var(--ds-thumb-w, 0px);
        transform: translateX(var(--ds-thumb-x, 0px));
        border-radius: var(--radius-sm);
        background: var(--color-semantic-background-segmented-thumb);
        box-shadow: var(--shadow-thumb);
        pointer-events: none;
        transition:
          transform var(--motion-duration-moderate) var(--motion-easing-move),
          width var(--motion-duration-moderate) var(--motion-easing-move);
      }

      :host([pill]) .thumb {
        border-radius: var(--radius-full);
      }

      .seg-btn {
        position: relative;
        z-index: 1;
        flex: 0 0 auto;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: var(--space-1);
        height: 28px;
        min-height: 28px;
        padding: 0 var(--space-3);
        border: 0;
        border-radius: var(--radius-sm);
        background: transparent;
        color: var(--color-semantic-text-secondary);
        font-family: inherit;
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        white-space: nowrap;
        cursor: pointer;
        transition: color var(--motion-duration-basic) ease;
      }

      :host([block]) .seg-btn { flex: 1 1 0; }
      .seg-btn::before { content: ''; position: absolute; inset: 1px; border-radius: inherit; background: var(--color-semantic-background-segmented-hover); opacity: 0; pointer-events: none; z-index: -1; transition: opacity var(--motion-duration-basic) ease, transform var(--motion-duration-basic) ease; }
      .seg-btn:not([aria-pressed='true']):not(:disabled):hover::before { opacity: 0.5; }
      .seg-btn:not([aria-pressed='true']):not(:disabled):active::before { opacity: 0.5; transform: scale(0.97); }
      :host([pill]) .seg-btn { border-radius: var(--radius-full); }

      :host([size='sm']) .thumb,
      :host([size='sm']) .seg-btn {
        border-radius: var(--radius-xs);
      }

      :host([size='sm']) .seg-btn {
        height: 24px;
        min-height: 24px;
        padding: 0 var(--space-2);
        font-size: var(--font-size-xs);
      }

      .seg-btn[data-icon-only='true'] {
        flex: 0 0 auto;
        width: 28px;
        padding: 0;
      }

      .seg-btn[aria-pressed='true'] {
        color: var(--color-semantic-text-primary);
      }

      .seg-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }

      .slotted-source {
        display: none;
      }
    `,
  ];

  declare options: SegmentedOption[];
  declare value: string;
  declare defaultValue: string;
  declare size: 'md' | 'sm';
  declare pill: boolean;
  declare ghost: boolean;
  declare block: boolean;
  declare allowEmpty: boolean;

  private slottedOptions: SegmentedOption[] = [];
  private defaultCaptured = false;

  constructor() {
    super();
    this.options = [];
    this.value = '';
    this.defaultValue = '';
    this.size = 'md';
    this.pill = false;
    this.ghost = false;
    this.block = false;
    this.allowEmpty = false;
  }

  override connectedCallback(): void {
    if (!this.defaultCaptured) {
      this.defaultValue = this.getAttribute('value') ?? this.value;
      this.defaultCaptured = true;
    }
    super.connectedCallback();
    this.observeResize(this, () => this.updateThumb());
  }

  private getResolvedOptions(): SegmentedOption[] {
    return this.options.length > 0 ? this.options : this.slottedOptions;
  }

  private readSlottedOptions(): void {
    const els = Array.from(this.querySelectorAll('button, [value], [data-value]'));
    this.slottedOptions = els.map((el) => ({
      value: el.getAttribute('value') ?? el.getAttribute('data-value') ?? el.textContent?.trim() ?? '',
      label: el.textContent?.trim() ?? '',
      icon: (el.getAttribute('data-icon') as DsIconName | null) || undefined,
      ariaLabel: el.getAttribute('aria-label') || undefined,
      title: el.getAttribute('title') || undefined,
      disabled: el.hasAttribute('disabled'),
    }));
    if (!this.allowEmpty && !this.value && this.slottedOptions.length > 0) {
      const preselected = els.find(
        (el) =>
          el.getAttribute('aria-pressed') === 'true' ||
          el.getAttribute('aria-checked') === 'true' ||
          el.getAttribute('aria-selected') === 'true' ||
          el.getAttribute('data-state') === 'on',
      );
      const preVal = preselected
        ? preselected.getAttribute('value') ?? preselected.getAttribute('data-value') ?? preselected.textContent?.trim() ?? ''
        : '';
      const first = this.slottedOptions.find((o) => !o.disabled) ?? this.slottedOptions[0];
      this.value = preVal || first.value;
      if (!this.defaultValue) this.defaultValue = this.value;
    }
    this.requestUpdate();
  }

  protected override getFormValue(): string | null {
    return this.value || null;
  }

  protected override syncValidity(): void {
    if (this.required && !this.value) {
      this.internals.setValidity({ valueMissing: true }, 'Please select an option.');
      return;
    }
    this.internals.setValidity({});
  }

  override formResetCallback(): void {
    this.value = this.defaultValue;
    this.syncFormState();
  }

  syncThumb(): void {
    this.updateThumb();
  }

  private updateThumb(): void {
    if (!this.isConnected) return;
    const track = this.shadowRoot?.querySelector<HTMLElement>('.track');
    const activeBtn = this.shadowRoot?.querySelector<HTMLElement>('.seg-btn[aria-pressed="true"]');
    if (!track) return;
    if (!activeBtn) {
      track.style.setProperty('--ds-thumb-x', '0px');
      track.style.setProperty('--ds-thumb-w', '0px');
      return;
    }
    if (activeBtn.offsetWidth === 0) return;
    track.style.setProperty('--ds-thumb-x', `${activeBtn.offsetLeft}px`);
    track.style.setProperty('--ds-thumb-w', `${activeBtn.offsetWidth}px`);
  }

  override updated(): void {
    const opts = this.getResolvedOptions();
    if (!this.allowEmpty && !this.value && opts.length > 0) {
      const first = opts.find((o) => !o.disabled) ?? opts[0];
      this.value = first.value;
    }
    this.syncFormState();
    void this.updateComplete.then(() => this.updateThumb());
  }

  private pick(val: string, disabled?: boolean): void {
    if (this.disabled || disabled || val === this.value) return;
    this.value = val;
    this.syncFormState();
    this.emit('ds-change', { value: this.value });
  }

  private onKeyDown(event: KeyboardEvent): void {
    const opts = this.getResolvedOptions().filter((o) => !o.disabled);
    if (!opts.length || this.disabled) return;
    const currentIdx = opts.findIndex((o) => o.value === this.value);
    const nextIdx = getNextIndex(currentIdx, opts.length, event.key, 'horizontal');
    if (nextIdx >= 0) {
      event.preventDefault();
      const target = opts[nextIdx];
      this.pick(target.value);
      const btn = this.shadowRoot?.querySelector<HTMLButtonElement>(`.seg-btn[data-val="${CSS.escape(target.value)}"]`);
      btn?.focus();
    }
  }

  override render() {
    const opts = this.getResolvedOptions();
    return html`
      <div class="slotted-source">
        <slot @slotchange=${this.readSlottedOptions}></slot>
      </div>
      <div
        part="base"
        class="track"
        role="group"
        aria-label=${this.label || this.getAttribute('aria-label') || 'Options'}
        @keydown=${this.onKeyDown}
      >
        <div part="thumb" class="thumb" aria-hidden="true"></div>
        ${opts.map((opt) => {
          const active = opt.value === this.value;
          const iconOnly = Boolean(opt.icon && !opt.label);
          return html`
            <button
              part="option"
              type="button"
              class="seg-btn"
              data-val=${opt.value}
              data-icon-only=${iconOnly ? 'true' : 'false'}
              aria-label=${opt.ariaLabel || opt.label}
              title=${opt.title || ''}
              aria-pressed=${active ? 'true' : 'false'}
              ?disabled=${this.disabled || Boolean(opt.disabled)}
              @click=${() => this.pick(opt.value, opt.disabled)}
            >
              ${opt.icon ? html`<ds-icon name=${opt.icon} size="14"></ds-icon>` : null}
              ${opt.label}
            </button>
          `;
        })}
      </div>
    `;
  }
}

defineElement('ds-segmented', DsSegmented);

declare global {
  interface HTMLElementTagNameMap {
    'ds-segmented': DsSegmented;
  }
}
