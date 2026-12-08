import { css, html } from 'lit';
import { DsFormControl, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';
import '../../icons/ds-icon.js';
import '../../primitives/ds-popover.js';
import type { DsPopover } from '../../primitives/ds-popover.js';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIso(val: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Form-associated DatePicker rendering its calendar inside Native Top Layer (<ds-popover>)
 * and strictly following the 400 font-weight ground-truth across headers, weekdays, and days.
 */
export class DsDatePicker extends DsFormControl {
  static override properties = {
    ...DsFormControl.properties,
    value: { type: String, reflect: true },
    defaultValue: { type: String, attribute: false },
    placeholder: { type: String },
    size: { type: String, reflect: true },
    pill: { type: Boolean, reflect: true },
    presets: { type: Boolean, reflect: true },
    open: { type: Boolean, reflect: true },
    viewYear: { state: true },
    viewMonth: { state: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: block;
        width: 100%;
      }

      .field {
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
      }

      .label {
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-secondary);
      }

      ds-popover {
        display: block;
        width: 100%;
      }

      .trigger {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2);
        width: 100%;
        height: 32px;
        padding: 0 var(--space-3);
        border: 0;
        outline: 0;
        border-radius: var(--radius-lg);
        background: var(--color-semantic-background-surface-secondary);
        color: var(--color-semantic-text-primary);
        font-family: inherit;
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        cursor: pointer;
        transition: background-color var(--motion-duration-basic) ease;
      }

      :host([size='sm']) .trigger {
        height: 28px;
        padding: 0 var(--space-2);
        border-radius: var(--radius-md);
        font-size: var(--font-size-xs);
      }

      :host([pill]) .trigger {
        border-radius: var(--radius-full);
      }

      .trigger-main {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        min-width: 0;
      }

      .trigger-icon {
        color: var(--color-semantic-text-secondary);
      }

      .trigger:hover:not(:disabled),
      .trigger:focus-visible {
        background: var(--_ds-tonal-hover);
        outline: 0;
      }

      .trigger:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }

      .val[data-empty='true'] {
        color: var(--color-semantic-text-tertiary);
      }

      .calendar-card {
        display: flex;
        gap: var(--space-3);
        padding: var(--space-3);
        border-radius: var(--radius-2xl);
        border: 0;
        background: var(--color-semantic-background-menu);
        box-shadow: var(--shadow-menu);
      }

      .presets {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding-right: var(--space-3);
        border-right: 1px solid var(--color-semantic-border-subtle);
      }

      .preset-btn {
        height: 28px;
        padding: 0 var(--space-2);
        border: 0;
        border-radius: var(--radius-md);
        background: transparent;
        color: var(--color-semantic-text-secondary);
        font-family: inherit;
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        text-align: left;
        white-space: nowrap;
        cursor: pointer;
      }

      .preset-btn:hover {
        background: var(--color-semantic-background-menu-hover);
        color: var(--color-semantic-text-primary);
      }

      .cal {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
        width: 224px;
      }

      .cal-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }

      .month-title {
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-primary);
      }

      .nav-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 26px;
        height: 26px;
        border: 0;
        border-radius: var(--radius-md);
        background: transparent;
        color: var(--color-semantic-text-secondary);
        cursor: pointer;
      }

      .nav-btn:hover {
        background: var(--color-semantic-background-menu-hover);
        color: var(--color-semantic-text-primary);
      }

      .grid {
        display: grid;
        grid-template-columns: repeat(7, 32px);
        gap: 2px 0;
        text-align: center;
      }

      .weekday {
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-tertiary);
        padding-bottom: var(--space-1);
      }

      .day {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        border: 1px solid transparent;
        border-radius: var(--radius-full);
        background: transparent;
        color: var(--color-semantic-text-secondary);
        font-family: inherit;
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        cursor: pointer;
      }

      .day:hover:not(:disabled):not([aria-selected='true']) {
        border-color: var(--color-semantic-border-strong);
        background: transparent;
        color: var(--color-semantic-text-primary);
      }

      .day[aria-selected='true'] {
        background: var(--color-primitive-gray-1000);
        color: var(--color-primitive-gray-0);
        border-color: transparent;
      }

      .day[data-outside='true'] {
        opacity: 0.35;
      }

      .error {
        font-size: var(--font-size-xs);
        color: var(--color-semantic-text-danger);
      }
    `,
  ];

  declare value: string;
  declare defaultValue: string;
  declare placeholder: string;
  declare size: 'md' | 'sm';
  declare pill: boolean;
  declare presets: boolean;
  declare open: boolean;
  declare viewYear: number;
  declare viewMonth: number;

  private defaultCaptured = false;

  constructor() {
    super();
    const now = new Date();
    this.value = '';
    this.defaultValue = '';
    this.placeholder = 'YYYY-MM-DD';
    this.size = 'md';
    this.pill = false;
    this.presets = true;
    this.open = false;
    this.viewYear = now.getFullYear();
    this.viewMonth = now.getMonth();
  }

  override connectedCallback(): void {
    if (!this.defaultCaptured) {
      this.defaultValue = this.getAttribute('value') ?? this.value;
      const parsed = parseIso(this.defaultValue);
      if (parsed) {
        this.viewYear = parsed.getFullYear();
        this.viewMonth = parsed.getMonth();
      }
      this.defaultCaptured = true;
    }
    super.connectedCallback();
  }

  protected override getFormValue(): string | null {
    return this.value || null;
  }

  protected override syncValidity(): void {
    const trigger = this.shadowRoot?.querySelector<HTMLElement>('.trigger');
    if (this.required && !this.value) {
      this.internals.setValidity({ valueMissing: true }, 'Please pick a date.', trigger ?? undefined);
      return;
    }
    this.internals.setValidity({});
  }

  override formResetCallback(): void {
    this.value = this.defaultValue;
    this.open = false;
    this.syncFormState();
  }

  override updated(): void {
    this.syncFormState();
  }

  private shiftMonth(delta: number): void {
    const next = new Date(this.viewYear, this.viewMonth + delta, 1);
    this.viewYear = next.getFullYear();
    this.viewMonth = next.getMonth();
  }

  private pickDate(iso: string): void {
    if (this.disabled || this.readonly) return;
    this.value = iso;
    const parsed = parseIso(iso);
    if (parsed) {
      this.viewYear = parsed.getFullYear();
      this.viewMonth = parsed.getMonth();
    }
    this.syncFormState();
    this.shadowRoot?.querySelector<DsPopover>('ds-popover')?.hide(true);
    this.emit('ds-change', { value: this.value });
  }

  private applyPreset(offsetDays: number): void {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    this.pickDate(formatIso(d));
  }

  private buildCalendarDays(): Array<{ iso: string; day: number; outside: boolean }> {
    const first = new Date(this.viewYear, this.viewMonth, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday first
    const startDate = new Date(this.viewYear, this.viewMonth, 1 - startOffset);
    const cells: Array<{ iso: string; day: number; outside: boolean }> = [];
    for (let i = 0; i < 42; i += 1) {
      const cell = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
      cells.push({
        iso: formatIso(cell),
        day: cell.getDate(),
        outside: cell.getMonth() !== this.viewMonth,
      });
    }
    return cells;
  }

  override render() {
    const days = this.buildCalendarDays();
    return html`
      <div part="base" class="field">
        ${this.label ? html`<span part="label" class="label">${this.label}</span>` : null}
        <ds-popover
          .open=${this.open}
          @ds-open=${() => { this.open = true; }}
          @ds-close=${() => { this.open = false; }}
        >
          <button
            slot="trigger"
            part="trigger"
            type="button"
            class="trigger"
            aria-haspopup="dialog"
            aria-expanded=${this.open ? 'true' : 'false'}
            aria-label=${this.label || 'Pick date'}
            ?disabled=${this.disabled}
            @click=${() => { if (!this.disabled) this.open = !this.open; }}
          >
            <span class="trigger-main">
              <ds-icon class="trigger-icon" name="calendar" size="14"></ds-icon>
              <span class="val" data-empty=${this.value ? 'false' : 'true'}>
                ${this.value || this.placeholder}
              </span>
            </span>
            <ds-icon name="chevron-down" size="14"></ds-icon>
          </button>

          <div part="calendar" class="calendar-card" role="dialog" aria-label="Calendar">
            ${this.presets
              ? html`
                  <div class="presets">
                    <button type="button" class="preset-btn" @click=${() => this.applyPreset(0)}>Today</button>
                    <button type="button" class="preset-btn" @click=${() => this.applyPreset(-1)}>Yesterday</button>
                    <button type="button" class="preset-btn" @click=${() => this.applyPreset(-7)}>7 days ago</button>
                  </div>
                `
              : null}
            <div class="cal">
              <div class="cal-header">
                <button type="button" class="nav-btn" aria-label="Previous month" @click=${() => this.shiftMonth(-1)}>&lsaquo;</button>
                <span class="month-title">${MONTHS[this.viewMonth]} ${this.viewYear}</span>
                <button type="button" class="nav-btn" aria-label="Next month" @click=${() => this.shiftMonth(1)}>&rsaquo;</button>
              </div>
              <div class="grid">
                ${WEEKDAYS.map((w) => html`<span class="weekday">${w}</span>`)}
                ${days.map(
                  (cell) => html`
                    <button
                      type="button"
                      class="day"
                      data-date=${cell.iso}
                      data-outside=${cell.outside ? 'true' : 'false'}
                      aria-label=${cell.iso}
                      aria-selected=${cell.iso === this.value ? 'true' : 'false'}
                      @click=${() => this.pickDate(cell.iso)}
                    >
                      ${cell.day}
                    </button>
                  `,
                )}
              </div>
            </div>
          </div>
        </ds-popover>
        ${this.error ? html`<div class="error">${this.error}</div>` : null}
      </div>
    `;
  }
}

defineElement('ds-date-picker', DsDatePicker);

declare global {
  interface HTMLElementTagNameMap {
    'ds-date-picker': DsDatePicker;
  }
}
