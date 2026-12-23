import { css, html, type PropertyValues } from 'lit';
import { DsFormControl, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';
import '../../icons/ds-icon.js';
import '../../primitives/ds-popover.js';
import type { DsPopover } from '../../primitives/ds-popover.js';

const WEEKDAYS_MON = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const WEEKDAYS_SUN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, idx) => String(idx * 5).padStart(2, '0'));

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

function parseDateTime(val: string): { date: string; hour: string; minute: string } {
  const match = /^(\d{4}-\d{2}-\d{2})(?:[\sT]+(\d{2}):(\d{2}))?/.exec(String(val || '').trim());
  return {
    date: match?.[1] || formatIso(new Date()),
    hour: match?.[2] || '09',
    minute: match?.[3] || '30',
  };
}

function formatShortDate(iso: string): string {
  const parsed = parseIso(iso);
  if (!parsed) return iso;
  return `${MONTHS_SHORT[parsed.getMonth()]} ${parsed.getDate()}, ${parsed.getFullYear()}`;
}

/**
 * Form-associated DatePicker (single date or date + HH:MM time) rendering its
 * calendar inside Native Top Layer (<ds-popover>) with 400 font-weight ground-truth.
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
    time: { type: Boolean, reflect: true },
    open: { type: Boolean, reflect: true },
    viewYear: { state: true },
    viewMonth: { state: true },
    draftDate: { state: true },
    draftHour: { state: true },
    draftMinute: { state: true },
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
        font-variant-numeric: tabular-nums;
      }

      .trigger-sep {
        color: var(--color-semantic-text-tertiary);
      }

      .trigger-icon {
        color: var(--color-semantic-text-secondary);
        flex-shrink: 0;
      }

      :host([time]) .trigger-icon {
        color: var(--color-semantic-text-tertiary);
      }

      .trigger:hover:not(:disabled),
      .trigger:focus-visible,
      :host([open]) .trigger {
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
        flex-direction: column;
        border-radius: var(--radius-2xl);
        border: 1px solid var(--color-semantic-border-default);
        background: var(--color-semantic-background-menu);
        box-shadow: var(--shadow-menu);
        overflow: hidden;
      }

      .cal-body {
        display: flex;
        flex-direction: row;
        align-items: stretch;
        gap: var(--space-3);
        padding: var(--space-3);
      }

      :host([time]) .cal-body {
        gap: 0;
        padding: 0;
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

      :host([time]) .cal {
        width: 264px;
        padding: var(--space-4) var(--space-5);
        box-sizing: border-box;
      }

      .cal-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        height: 28px;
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
        width: 28px;
        height: 28px;
        padding: 0;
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
        grid-template-columns: repeat(7, 1fr);
        gap: 2px 0;
        justify-items: center;
        text-align: center;
      }

      .weekday {
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-tertiary);
        padding-bottom: var(--space-1);
      }

      .day {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        padding: 0;
        border: 1px solid transparent;
        border-radius: var(--radius-full);
        background: transparent;
        color: var(--color-semantic-text-secondary);
        font-family: inherit;
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        font-variant-numeric: tabular-nums;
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

      .today-dot {
        position: absolute;
        bottom: 4px;
        left: 50%;
        width: 4px;
        height: 4px;
        border-radius: var(--radius-full);
        transform: translateX(-50%);
        background: currentColor;
      }

      /* ── Time Pane & Footer (date + HH:MM mode) ── */
      .time-pane {
        flex: 0 0 152px;
        width: 152px;
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
        padding: var(--space-4) var(--space-3);
        border-left: 1px solid var(--color-semantic-border-default);
        box-sizing: border-box;
        min-height: 0;
        overflow: hidden;
      }

      .time-head {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 28px;
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-secondary);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }

      .time-subhead {
        display: grid;
        grid-template-columns: repeat(2, 56px);
        justify-content: center;
        gap: var(--space-2);
        text-align: center;
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-tertiary);
      }

      .time-cols {
        display: grid;
        grid-template-columns: repeat(2, 56px);
        grid-template-rows: 202px;
        justify-content: center;
        gap: var(--space-2);
        height: 202px;
        min-height: 0;
        overflow: hidden;
      }

      .time-col {
        display: flex;
        flex-direction: column;
        gap: 2px;
        height: 100%;
        min-height: 0;
        overflow-y: auto;
        overflow-x: hidden;
        overscroll-behavior: contain;
        padding: 0;
      }

      .time-opt {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 28px;
        min-height: 28px;
        padding: 0;
        border: 0;
        border-radius: var(--radius-sm);
        background: transparent;
        color: var(--color-semantic-text-secondary);
        font-family: inherit;
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        font-variant-numeric: tabular-nums;
        cursor: pointer;
        flex-shrink: 0;
      }

      .time-opt:hover:not([aria-selected='true']) {
        background: var(--color-semantic-background-menu-hover);
        color: var(--color-semantic-text-primary);
      }

      .time-opt[aria-selected='true'] {
        background: var(--color-primitive-gray-1000);
        color: var(--color-primitive-gray-0);
      }

      .cal-footer {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: var(--space-2);
        padding: var(--space-3) var(--space-4);
        border-top: 1px solid var(--color-semantic-border-default);
      }

      .footer-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        height: 28px;
        padding: 0 var(--space-3);
        border: 0;
        border-radius: var(--radius-md);
        background: transparent;
        color: var(--color-semantic-text-secondary);
        font-family: inherit;
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-medium);
        cursor: pointer;
        transition:
          background-color var(--motion-duration-basic) ease,
          color var(--motion-duration-basic) ease;
      }

      .footer-btn:hover {
        background: var(--color-semantic-background-menu-hover);
        color: var(--color-semantic-text-primary);
      }

      .footer-btn--primary {
        background: color-mix(in srgb, var(--color-semantic-text-primary) 12%, var(--color-semantic-background-menu));
        color: var(--color-semantic-text-primary);
      }

      .footer-btn--primary:hover {
        background: color-mix(in srgb, var(--color-semantic-text-primary) 20%, var(--color-semantic-background-menu));
        color: var(--color-semantic-text-primary);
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
  declare time: boolean;
  declare open: boolean;
  declare viewYear: number;
  declare viewMonth: number;
  declare draftDate: string;
  declare draftHour: string;
  declare draftMinute: string;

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
    this.time = false;
    this.open = false;
    this.viewYear = now.getFullYear();
    this.viewMonth = now.getMonth();
    this.draftDate = formatIso(now);
    this.draftHour = '09';
    this.draftMinute = '30';
  }

  override connectedCallback(): void {
    if (!this.defaultCaptured) {
      this.defaultValue = this.getAttribute('value') ?? this.value;
      const dt = parseDateTime(this.defaultValue);
      this.draftDate = dt.date;
      this.draftHour = dt.hour;
      this.draftMinute = dt.minute;
      const parsed = parseIso(dt.date);
      if (parsed) {
        this.viewYear = parsed.getFullYear();
        this.viewMonth = parsed.getMonth();
      }
      this.defaultCaptured = true;
    }
    super.connectedCallback();
  }

  hide(restoreFocus = false): void {
    this.open = false;
    this.shadowRoot?.querySelector<DsPopover>('ds-popover')?.hide(restoreFocus);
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
    this.syncDraftFromValue();
    this.syncFormState();
  }

  override updated(changed: PropertyValues<this>): void {
    if (changed.has('value') && !this.open) {
      this.syncDraftFromValue();
    }
    if (changed.has('open') && this.open && this.time) {
      this.syncDraftFromValue();
      requestAnimationFrame(() => this.scrollTimeColumnsToSelection());
    }
    this.syncFormState();
  }

  private syncDraftFromValue(): void {
    const dt = parseDateTime(this.value || this.defaultValue);
    this.draftDate = dt.date;
    this.draftHour = dt.hour;
    this.draftMinute = dt.minute;
    const parsed = parseIso(dt.date);
    if (parsed) {
      this.viewYear = parsed.getFullYear();
      this.viewMonth = parsed.getMonth();
    }
  }

  private scrollTimeColumnsToSelection(): void {
    this.shadowRoot?.querySelectorAll<HTMLElement>('.time-col').forEach((col) => {
      const sel = col.querySelector<HTMLElement>('[aria-selected="true"]');
      if (sel) {
        col.scrollTop = Math.max(0, sel.offsetTop - col.clientHeight / 2 + sel.clientHeight / 2);
      }
    });
  }

  private shiftMonth(delta: number): void {
    const next = new Date(this.viewYear, this.viewMonth + delta, 1);
    this.viewYear = next.getFullYear();
    this.viewMonth = next.getMonth();
  }

  private pickDate(iso: string): void {
    if (this.disabled || this.readonly) return;
    if (this.time) {
      this.draftDate = iso;
      const parsed = parseIso(iso);
      if (parsed) {
        this.viewYear = parsed.getFullYear();
        this.viewMonth = parsed.getMonth();
      }
      return;
    }
    this.value = iso;
    const parsed = parseIso(iso);
    if (parsed) {
      this.viewYear = parsed.getFullYear();
      this.viewMonth = parsed.getMonth();
    }
    this.syncFormState();
    this.hide(true);
    this.emit('ds-change', { value: this.value });
  }

  private commitDateTime(): void {
    if (this.disabled || this.readonly) return;
    const timeStr = `${this.draftHour}:${this.draftMinute}`;
    this.value = `${this.draftDate} ${timeStr}`;
    this.syncFormState();
    this.hide(true);
    this.emit('ds-change', { value: this.value, date: this.draftDate, time: timeStr });
  }

  private cancelDateTime(): void {
    this.syncDraftFromValue();
    this.hide(true);
  }

  private applyPreset(offsetDays: number): void {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    this.pickDate(formatIso(d));
  }

  private buildCalendarDays(): Array<{ iso: string; day: number; outside: boolean }> {
    const first = new Date(this.viewYear, this.viewMonth, 1);
    const startOffset = this.time ? first.getDay() : (first.getDay() + 6) % 7;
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
    const todayIso = formatIso(new Date());
    const weekdays = this.time ? WEEKDAYS_SUN : WEEKDAYS_MON;
    const activeIso = this.time ? this.draftDate : parseDateTime(this.value).date;
    const committedDt = parseDateTime(this.value);

    return html`
      <div part="base" class="field">
        ${this.label ? html`<span part="label" class="label">${this.label}</span>` : null}
        <ds-popover
          .open=${this.open}
          @ds-open=${() => {
            this.open = true;
            if (this.time) {
              this.syncDraftFromValue();
              requestAnimationFrame(() => this.scrollTimeColumnsToSelection());
            }
          }}
          @ds-close=${() => {
            this.open = false;
            if (this.time) this.syncDraftFromValue();
          }}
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
            ${this.time
              ? (this.value
                ? html`
                    <span class="trigger-main">
                      <span>${formatShortDate(committedDt.date)}</span>
                      <span class="trigger-sep" aria-hidden="true">&middot;</span>
                      <span>${committedDt.hour}:${committedDt.minute}</span>
                    </span>
                    <ds-icon class="trigger-icon" name="calendar" size="14"></ds-icon>
                  `
                : html`
                    <span class="trigger-main">
                      <ds-icon class="trigger-icon" name="calendar" size="14"></ds-icon>
                      <span class="val" data-empty="true">${this.placeholder}</span>
                    </span>
                    <ds-icon name="chevron-down" size="14"></ds-icon>
                  `)
              : html`
                  <span class="trigger-main">
                    <ds-icon class="trigger-icon" name="calendar" size="14"></ds-icon>
                    <span class="val" data-empty=${this.value ? 'false' : 'true'}>
                      ${this.value || this.placeholder}
                    </span>
                  </span>
                  <ds-icon name="chevron-down" size="14"></ds-icon>
                `}
          </button>

          <div part="calendar" class="calendar-card" role="dialog" aria-label=${this.time ? 'Date and time picker' : 'Calendar'}>
            <div class="cal-body">
              ${!this.time && this.presets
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
                  <button type="button" class="nav-btn" aria-label="Previous month" @click=${() => this.shiftMonth(-1)}>
                    <ds-icon name="chevron-left" size="14"></ds-icon>
                  </button>
                  <span class="month-title">${MONTHS[this.viewMonth]} ${this.viewYear}</span>
                  <button type="button" class="nav-btn" aria-label="Next month" @click=${() => this.shiftMonth(1)}>
                    <ds-icon name="chevron-right" size="14"></ds-icon>
                  </button>
                </div>
                <div class="grid">
                  ${weekdays.map((w) => html`<span class="weekday">${w}</span>`)}
                  ${days.map(
                    (cell) => html`
                      <button
                        type="button"
                        class="day"
                        data-date=${cell.iso}
                        data-outside=${cell.outside ? 'true' : 'false'}
                        aria-label=${cell.iso}
                        aria-selected=${cell.iso === activeIso ? 'true' : 'false'}
                        @click=${() => this.pickDate(cell.iso)}
                      >
                        <span>${cell.day}</span>
                        ${cell.iso === todayIso ? html`<span class="today-dot" aria-hidden="true"></span>` : null}
                      </button>
                    `,
                  )}
                </div>
              </div>
              ${this.time
                ? html`
                    <div class="time-pane">
                      <div class="time-head">${formatShortDate(this.draftDate)}</div>
                      <div class="time-subhead" aria-hidden="true">
                        <span>HH</span>
                        <span>MM</span>
                      </div>
                      <div class="time-cols">
                        <div class="time-col ds-scroll" data-col="hours" role="listbox" aria-label="Hour">
                          ${HOURS.map(
                            (h) => html`
                              <button
                                type="button"
                                role="option"
                                class="time-opt"
                                data-val=${h}
                                aria-selected=${h === this.draftHour ? 'true' : 'false'}
                                @click=${() => { this.draftHour = h; }}
                              >
                                ${h}
                              </button>
                            `,
                          )}
                        </div>
                        <div class="time-col ds-scroll" data-col="minutes" role="listbox" aria-label="Minute">
                          ${MINUTES.map(
                            (m) => html`
                              <button
                                type="button"
                                role="option"
                                class="time-opt"
                                data-val=${m}
                                aria-selected=${m === this.draftMinute ? 'true' : 'false'}
                                @click=${() => { this.draftMinute = m; }}
                              >
                                ${m}
                              </button>
                            `,
                          )}
                        </div>
                      </div>
                    </div>
                  `
                : null}
            </div>
            ${this.time
              ? html`
                  <div class="cal-footer">
                    <button type="button" class="footer-btn" @click=${() => this.cancelDateTime()}>Cancel</button>
                    <button type="button" class="footer-btn footer-btn--primary" @click=${() => this.commitDateTime()}>Done</button>
                  </div>
                `
              : null}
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
