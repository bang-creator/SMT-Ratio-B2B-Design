import './index.js';

export default {
  title: 'Web Components / Lit P1',
  parameters: { layout: 'padded' },
};

export const CoreCatalog = {
  render: () => {
    const root = document.createElement('div');
    root.className = 'ds-story ds-wc-showcase';
    root.innerHTML = `
      <section class="ds-story-section">
        <header>Buttons</header>
        <div class="ds-row">
          <ds-button variant="primary">Primary</ds-button>
          <ds-button variant="secondary">Secondary</ds-button>
          <ds-button variant="outline">Outline</ds-button>
          <ds-button variant="ghost">Ghost</ds-button>
          <ds-button variant="danger">Danger</ds-button>
          <ds-button variant="danger-solid">Delete</ds-button>
          <ds-button variant="ultra" pill>Ultra</ds-button>
          <ds-button variant="primary" loading>Saving</ds-button>
        </div>
      </section>

      <section class="ds-story-section">
        <header>Form Internals (ElementInternals & FormData)</header>
        <form id="wc-story-form" class="ds-stack">
          <ds-input name="caseId" label="Case ID" value="CASE-2026-0148" clearable required></ds-input>
          <ds-select name="stage" label="Workflow Stage" searchable value="analysing">
            <option value="select-scenario">Select scenario</option>
            <option value="analysing" selected>Analysing</option>
            <option value="negotiating">Negotiating</option>
            <option value="settled">Settled</option>
          </ds-select>
          <ds-textarea name="notes" label="Adjuster note" placeholder="Optional analysis note..."></ds-textarea>
          <ds-radio-group name="priority" label="Priority" orientation="horizontal" value="normal">
            <ds-radio value="low">Low</ds-radio>
            <ds-radio value="normal">Normal</ds-radio>
            <ds-radio value="urgent">Urgent</ds-radio>
          </ds-radio-group>
          <div class="ds-row">
            <ds-checkbox name="confirm" value="yes" checked>Confirmed evidence</ds-checkbox>
            <ds-switch name="notify" value="on" checked>Notify adjuster</ds-switch>
          </div>
          <div class="ds-row">
            <ds-button type="submit" variant="primary">Submit FormData</ds-button>
            <ds-button type="reset" variant="secondary">Reset</ds-button>
            <ds-button id="wc-open-modal" type="button" variant="outline">Open Native Dialog</ds-button>
          </div>
        </form>
        <pre id="wc-form-output" class="ds-wc-readout">Submit the form to inspect FormData.</pre>
      </section>

      <section class="ds-story-section">
        <header>Top Layer Escape Inside overflow:hidden</header>
        <div class="ds-wc-clip-box">
          <ds-select name="clipSelect" placeholder="Top-Layer Select" value="front">
            <option value="front">Front dashcam</option>
            <option value="rear">Rear dashcam</option>
            <option value="cctv">Intersection CCTV</option>
          </ds-select>
          <ds-menu label="Actions">
            <ds-button slot="trigger" variant="secondary">Menu</ds-button>
            <ds-menu-item value="rerun" shortcut="⌘R">Re-analyse</ds-menu-item>
            <ds-menu-item value="export" shortcut="⌘E">Export PDF</ds-menu-item>
            <ds-menu-item value="archive" danger>Archive case</ds-menu-item>
          </ds-menu>
          <ds-tooltip text="Renders cleanly in Top Layer">
            <ds-button variant="ghost">Hover for Tooltip</ds-button>
          </ds-tooltip>
        </div>
      </section>

      <ds-dialog id="wc-demo-dialog" label="Confirm Case Submission" description="Rendered via native <dialog>.showModal() in Top Layer.">
        <ds-input label="Reviewer" value="Thai Bang"></ds-input>
        <div slot="footer">
          <ds-button id="wc-dialog-cancel" variant="secondary">Cancel</ds-button>
          <ds-button id="wc-dialog-save" variant="primary">Save</ds-button>
        </div>
      </ds-dialog>
    `;

    const form = root.querySelector('#wc-story-form') as HTMLFormElement | null;
    const output = root.querySelector('#wc-form-output');
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const entries = Array.from(new FormData(form).entries());
      if (output) output.textContent = JSON.stringify(Object.fromEntries(entries), null, 2);
    });

    const dialog = root.querySelector('#wc-demo-dialog') as (HTMLElement & { showModal: () => void; close: () => void }) | null;
    root.querySelector('#wc-open-modal')?.addEventListener('click', () => dialog?.showModal());
    root.querySelector('#wc-dialog-cancel')?.addEventListener('click', () => dialog?.close());
    root.querySelector('#wc-dialog-save')?.addEventListener('click', () => dialog?.close());

    return root;
  },
};
