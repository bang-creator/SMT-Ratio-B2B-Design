import { css, html } from 'lit';
import { DsFormControl, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';
import '../../icons/ds-icon.js';

/**
 * Form-associated FileUploader dropzone with immediate extension and file-size validation.
 */
export class DsFileUploader extends DsFormControl {
  static override properties = {
    ...DsFormControl.properties,
    accept: { type: String },
    maxSizeMb: { type: Number, attribute: 'max-size-mb' },
    multiple: { type: Boolean, reflect: true },
    dragging: { state: true },
    files: { state: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: block;
        width: 100%;
      }

      .wrap {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
      }

      .dropzone {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: var(--space-1);
        min-height: 88px;
        padding: var(--space-4);
        border: 0;
        border-radius: var(--radius-lg);
        background: var(--color-semantic-background-surface-secondary);
        color: var(--color-semantic-text-secondary);
        text-align: center;
        cursor: pointer;
        transition:
          background-color var(--motion-duration-basic) ease,
          box-shadow var(--motion-duration-basic) ease;
      }

      .dropzone:hover:not([data-disabled='true']),
      .dropzone[data-dragging='true'] {
        background: var(--color-semantic-background-menu-hover);
      }

      .dropzone[data-disabled='true'] {
        opacity: 0.5;
        cursor: not-allowed;
      }

      input[type='file'] {
        position: absolute;
        inset: 0;
        opacity: 0;
        cursor: inherit;
      }

      .primary-text {
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-primary);
      }

      .hint-text {
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-tertiary);
      }

      .file-list {
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
      }

      .file-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2);
        padding: var(--space-2) var(--space-3);
        border-radius: var(--radius-md);
        background: var(--color-semantic-background-surface-secondary);
        font-size: var(--font-size-xs);
      }

      .remove-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 22px;
        height: 22px;
        border: 0;
        border-radius: var(--radius-sm);
        background: transparent;
        color: var(--color-semantic-text-secondary);
        cursor: pointer;
      }

      .error {
        font-size: var(--font-size-xs);
        color: var(--color-semantic-text-danger);
      }
    `,
  ];

  declare accept: string;
  declare maxSizeMb: number;
  declare multiple: boolean;
  declare dragging: boolean;
  declare files: File[];

  constructor() {
    super();
    this.accept = '';
    this.maxSizeMb = 200;
    this.multiple = false;
    this.dragging = false;
    this.files = [];
  }

  protected override getFormValue(): File | FormData | null {
    if (!this.files.length) return null;
    if (!this.multiple) return this.files[0];
    const fd = new FormData();
    for (const f of this.files) fd.append(this.name || 'files', f);
    return fd;
  }

  protected override syncValidity(): void {
    if (this.error) {
      this.internals.setValidity({ customError: true }, this.error);
      this.invalid = true;
      return;
    }
    if (this.required && this.files.length === 0) {
      this.internals.setValidity({ valueMissing: true }, 'Please attach a file.');
      return;
    }
    this.internals.setValidity({});
    this.invalid = false;
  }

  override formResetCallback(): void {
    this.files = [];
    this.error = '';
    this.syncFormState();
  }

  validateAndSetFiles(incoming: File[]): boolean {
    const allowedExts = this.accept
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const maxBytes = this.maxSizeMb * 1024 * 1024;
    const accepted: File[] = [];

    for (const file of incoming) {
      const lower = file.name.toLowerCase();
      if (allowedExts.length > 0 && !allowedExts.some((ext) => lower.endsWith(ext))) {
        const message = `Unsupported file "${file.name}". Allowed: ${allowedExts.join(', ')}`;
        this.error = message;
        this.syncFormState();
        this.emit('ds-error', { message, file });
        return false;
      }
      if (file.size > maxBytes) {
        const message = `File "${file.name}" exceeds ${this.maxSizeMb} MB limit.`;
        this.error = message;
        this.syncFormState();
        this.emit('ds-error', { message, file });
        return false;
      }
      accepted.push(file);
    }

    this.error = '';
    this.files = this.multiple ? [...this.files, ...accepted] : accepted.slice(0, 1);
    this.syncFormState();
    this.emit('ds-change', { files: this.files });
    return true;
  }

  private onFileInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const list = Array.from(input.files ?? []);
    if (list.length) this.validateAndSetFiles(list);
    input.value = '';
  }

  private onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging = false;
    if (this.disabled) return;
    const list = Array.from(event.dataTransfer?.files ?? []);
    if (list.length) this.validateAndSetFiles(list);
  }

  private removeAt(idx: number): void {
    this.files = this.files.filter((_, i) => i !== idx);
    this.syncFormState();
    this.emit('ds-change', { files: this.files });
  }

  override render() {
    return html`
      <div part="base" class="wrap">
        <div
          part="dropzone"
          class="dropzone"
          data-dragging=${this.dragging ? 'true' : 'false'}
          data-disabled=${this.disabled ? 'true' : 'false'}
          @dragover=${(e: DragEvent) => { e.preventDefault(); this.dragging = true; }}
          @dragleave=${() => { this.dragging = false; }}
          @drop=${this.onDrop}
        >
          <input
            type="file"
            accept=${this.accept}
            ?multiple=${this.multiple}
            ?disabled=${this.disabled}
            aria-label=${this.label || 'Upload file'}
            @change=${this.onFileInputChange}
          />
          <span class="primary-text">${this.label || 'Drop file or click to browse'}</span>
          ${this.accept ? html`<span class="hint-text">${this.accept} &middot; up to ${this.maxSizeMb} MB</span>` : null}
        </div>
        ${this.files.length > 0
          ? html`
              <div class="file-list">
                ${this.files.map(
                  (f, idx) => html`
                    <div class="file-row">
                      <span>${f.name}</span>
                      <button
                        type="button"
                        class="remove-btn"
                        aria-label="Remove ${f.name}"
                        @click=${() => this.removeAt(idx)}
                      >
                        <ds-icon name="close" size="12"></ds-icon>
                      </button>
                    </div>
                  `,
                )}
              </div>
            `
          : null}
        ${this.error ? html`<div part="error" class="error">${this.error}</div>` : null}
      </div>
    `;
  }
}

defineElement('ds-file-uploader', DsFileUploader);

declare global {
  interface HTMLElementTagNameMap {
    'ds-file-uploader': DsFileUploader;
  }
}
