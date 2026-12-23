import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const BASE_URL = (process.env.SMT_BASE_URL ?? 'http://127.0.0.1:4173').replace(/\/+$/, '');
const PLAYGROUND_URL = `${BASE_URL}/playground.html`;
const PROTO_URL = `${BASE_URL}/smt-ratio-prototype.html`;

async function launchBrowser() {
  try {
    return await chromium.launch({ headless: true });
  } catch {
    const cacheDir = path.join(os.homedir(), 'Library/Caches/ms-playwright');
    if (fs.existsSync(cacheDir)) {
      const shells = fs.readdirSync(cacheDir).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse();
      for (const s of shells) {
        const exe = path.join(cacheDir, s, 'chrome-headless-shell-mac-arm64/chrome-headless-shell');
        if (fs.existsSync(exe)) return await chromium.launch({ headless: true, executablePath: exe });
      }
    }
    return await chromium.launch({ headless: true, channel: 'chrome' });
  }
}

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

const consoleErrors = [];
const failedRequests = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('response', (res) => {
  if (res.status() >= 400 && !res.url().includes('favicon.ico')) {
    failedRequests.push(`${res.status()} ${res.url()}`);
  }
});

await page.goto(PLAYGROUND_URL, { waitUntil: 'networkidle' });

// 1. ElementInternals FormData, Input Stepper, Segmented, DatePicker, Reset & Validation
await page.locator('#btn-submit').click();
const initialSubmit = JSON.parse(await page.locator('#form-result').textContent());
assert.deepEqual(initialSubmit, {
  caseId: 'CASE-2026-0148',
  query: '',
  faultA: '20',
  accidentDate: '2026-12-08',
  stage: 'analysing',
  mode: 'auto',
  note: 'Initial note',
  priority: 'normal',
  confirmed: 'yes',
  notify: 'on',
});

await page.locator('#inp-ratio').locator('button[part="step-up"]').click();
await page.locator('#seg-mode').locator('button[data-val="manual"]').click();
await page.locator('#inp-case').evaluate((el) => {
  el.value = 'CASE-2026-9999';
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.locator('#chk-confirm').click();
await page.locator('#sw-notify').click();
await page.locator('#btn-submit').click();
const mutatedSubmit = JSON.parse(await page.locator('#form-result').textContent());
assert.equal(mutatedSubmit.faultA, '30');
assert.equal(mutatedSubmit.mode, 'manual');
assert.equal(mutatedSubmit.caseId, 'CASE-2026-9999');
assert.equal(mutatedSubmit.confirmed, undefined);
assert.equal(mutatedSubmit.notify, undefined);

await page.locator('#btn-reset').click();
await page.locator('#btn-submit').click();
const resetSubmit = JSON.parse(await page.locator('#form-result').textContent());
assert.deepEqual(resetSubmit, initialSubmit);

// FileUploader immediate validation
const badResult = await page.locator('#uploader').evaluate((el) => {
  const f = new File(['bad'], 'notes.txt', { type: 'text/plain' });
  return { ok: el.validateAndSetFiles([f]), error: el.error };
});
assert.equal(badResult.ok, false);
assert.match(badResult.error, /Unsupported file/);

const goodResult = await page.locator('#uploader').evaluate((el) => {
  const f = new File(['video-bytes'], 'front.mp4', { type: 'video/mp4' });
  return { ok: el.validateAndSetFiles([f]), error: el.error, count: el.files.length };
});
assert.equal(goodResult.ok, true);
assert.equal(goodResult.count, 1);

// 2. Top-Layer overflow:hidden escape for Select, Filter Select + Clear, DatePicker, Menu, Popover, Tooltip
await page.locator('#clip-box').scrollIntoViewIfNeeded();
const clipBox = await page.locator('#clip-box').boundingBox();
assert.ok(clipBox && clipBox.height <= 60, 'Clip container must be tight overflow:hidden box');

await page.locator('#clip-select').locator('button.trigger').click();
const clipAfterSelect = await page.locator('#clip-box').boundingBox();
const listboxBox = await page.locator('#clip-select').locator('ds-listbox').boundingBox();
assert.ok(listboxBox && listboxBox.height > 80 && (listboxBox.y < clipAfterSelect.y || listboxBox.y + listboxBox.height > clipAfterSelect.y + clipAfterSelect.height));
await page.keyboard.press('Escape');

await page.locator('#clip-filter').locator('button.trigger').click();
await page.locator('#clip-filter').locator('button.option').first().click();
assert.equal(await page.locator('#clip-filter').evaluate((el) => el.value), 'analysing');
await page.locator('#clip-filter').locator('span[part="clear"]').click();
assert.equal(await page.locator('#clip-filter').evaluate((el) => el.value), '');

await page.locator('#clip-dp').locator('button.trigger').click();
const clipAfterDp = await page.locator('#clip-box').boundingBox();
const calBox = await page.locator('#clip-dp').locator('.calendar-card').boundingBox();
assert.ok(calBox && calBox.height > 150 && (calBox.y < clipAfterDp.y || calBox.y + calBox.height > clipAfterDp.y + clipAfterDp.height));
await page.keyboard.press('Escape');

await page.locator('#clip-menu-trigger').click();
const clipAfterMenu = await page.locator('#clip-box').boundingBox();
const menuBox = await page.locator('#clip-menu').locator('.menu-surface').boundingBox();
assert.ok(menuBox && menuBox.height > 50 && (menuBox.y < clipAfterMenu.y || menuBox.y + menuBox.height > clipAfterMenu.y + clipAfterMenu.height));
await page.keyboard.press('Escape');

await page.locator('#clip-popover-trigger').click();
const popBox = await page.locator('#clip-popover .popover-box').boundingBox();
assert.ok(popBox && popBox.height > 20);
await page.keyboard.press('Escape');

await page.locator('#clip-tooltip-trigger').hover();
const tipBox = await page.locator('#clip-tooltip').locator('.bubble').boundingBox();
assert.ok(tipBox && tipBox.width > 40);

// 3. Stepper, Tabs, Command Palette & Dialog Focus Return
await page.locator('#demo-stepper').locator('[data-step-id="negotiation"]').click();
assert.equal(await page.locator('#demo-stepper').evaluate((el) => el.active), 'negotiation');

await page.locator('#tab-one').locator('button').focus();
await page.keyboard.press('ArrowRight');
assert.equal(await page.locator('#panel-two').evaluate((el) => Boolean(el.active)), true);

await page.locator('#open-cmd-btn').click();
const cmdModal = await page.locator('#cmd-palette').evaluate((el) => Boolean(el.shadowRoot?.querySelector('ds-dialog')?.open));
assert.equal(cmdModal, true, 'Command palette must open in Top Layer dialog');
const cmdHeadingCount = await page.locator('#cmd-palette').evaluate((el) => {
  const dlg = el.shadowRoot?.querySelector('ds-dialog');
  return dlg?.shadowRoot?.querySelectorAll('h2').length ?? -1;
});
assert.equal(cmdHeadingCount, 0, 'Command palette must render compact bare header without h2 title');
await page.locator('#cmd-palette').locator('input[part="search"]').fill('Rule');
const filteredCmdCount = await page.locator('#cmd-palette').locator('ds-listbox').locator('button.option').count();
assert.equal(filteredCmdCount, 1, 'Command palette search must filter matching options');
await page.locator('#cmd-palette').locator('button[part="esc"]').click();
await page.waitForFunction(() => !document.querySelector('#cmd-palette')?.open);

// Zero-border tonal elevation & button sizing + password visibility toggle checks
const sizeChecks = await page.evaluate(() => ({
  accentH: document.getElementById('btn-accent')?.getBoundingClientRect().height,
  xsH: document.getElementById('btn-xs')?.getBoundingClientRect().height,
  lgH: document.getElementById('btn-lg')?.getBoundingClientRect().height,
}));
assert.equal(sizeChecks.accentH, 32);
assert.equal(sizeChecks.xsH, 24);
assert.equal(sizeChecks.lgH, 36);

await page.locator('#inp-case').locator('input').click();
const caseOutline = await page.locator('#inp-case').locator('input').evaluate((el) => getComputedStyle(el).outlineStyle);
assert.equal(caseOutline, 'none', 'Focused ds-input inner <input> must not inherit a focus-visible outline box');

await page.locator('#inp-ratio').locator('input').click();
const ratioChecks = await page.locator('#inp-ratio').evaluate((el) => {
  const sr = el.shadowRoot;
  const input = sr?.querySelector('input');
  const down = sr?.querySelector('button[part="step-down"]');
  const up = sr?.querySelector('button[part="step-up"]');
  const inCs = input ? getComputedStyle(input) : null;
  return {
    outlineStyle: inCs?.outlineStyle,
    appearance: inCs?.appearance,
    downRect: down?.getBoundingClientRect().toJSON(),
    inRect: input?.getBoundingClientRect().toJSON(),
    upRect: up?.getBoundingClientRect().toJSON(),
  };
});
assert.equal(ratioChecks.outlineStyle, 'none', 'Focused number stepper inner <input> must not show a focus-visible outline');
assert.equal(ratioChecks.appearance, 'textfield', 'Number input must suppress native spin buttons');
assert.ok(ratioChecks.downRect.right <= ratioChecks.inRect.left + 2, 'step-down must sit left of number input');
assert.ok(ratioChecks.upRect.left >= ratioChecks.inRect.right - 2, 'step-up must sit right of number input');

await page.locator('#txt-note').locator('textarea').focus();
const tonalChecks = await page.evaluate(() => {
  const inpCtrl = document.getElementById('inp-case')?.shadowRoot?.querySelector('.control');
  const txtArea = document.getElementById('txt-note')?.shadowRoot?.querySelector('textarea');
  const filterTrig = document.getElementById('clip-filter')?.shadowRoot?.querySelector('button.trigger');
  const inpStyle = inpCtrl ? getComputedStyle(inpCtrl) : null;
  const txtStyle = txtArea ? getComputedStyle(txtArea) : null;
  const filterStyle = filterTrig ? getComputedStyle(filterTrig) : null;
  return {
    inpShadow: inpStyle?.boxShadow,
    inpBorder: inpStyle?.borderTopWidth,
    txtShadow: txtStyle?.boxShadow,
    txtBorder: txtStyle?.borderTopWidth,
    filterShadow: filterStyle?.boxShadow,
    filterBorder: filterStyle?.borderTopWidth,
  };
});
assert.equal(tonalChecks.inpShadow, 'none');
assert.equal(tonalChecks.inpBorder, '0px');
assert.equal(tonalChecks.txtShadow, 'none');
assert.equal(tonalChecks.txtBorder, '0px');
assert.equal(tonalChecks.filterShadow, 'none');
assert.equal(tonalChecks.filterBorder, '0px');

const pwTypeInitial = await page.locator('#inp-password').locator('input').getAttribute('type');
assert.equal(pwTypeInitial, 'password');
await page.locator('#inp-password').locator('button[part="password-toggle"]').click();
const pwTypeVisible = await page.locator('#inp-password').locator('input').getAttribute('type');
assert.equal(pwTypeVisible, 'text');
await page.locator('#inp-password').locator('button[part="password-toggle"]').click();
const pwTypeHidden = await page.locator('#inp-password').locator('input').getAttribute('type');
assert.equal(pwTypeHidden, 'password');

await page.locator('#toast-trigger').click();
const toastText = await page.locator('#toast-region').evaluate((el) => el.shadowRoot?.querySelector('.toast')?.textContent?.trim() || '');
assert.match(toastText, /Saved scenario update/);
await page.locator('#toast-region').locator('.close-btn').click();

const openerBtn = page.locator('#open-dialog-btn');
await openerBtn.focus();
await openerBtn.click();
assert.equal(await page.locator('#modal-dialog').evaluate((el) => Boolean(el.shadowRoot?.querySelector('dialog:modal'))), true);
await page.keyboard.press('Escape');
await page.waitForFunction(() => !document.querySelector('#modal-dialog')?.open);
assert.equal(await page.evaluate(() => document.activeElement?.id === 'open-dialog-btn'), true);

// 4. 100x mount/unmount SPA stress loop
await page.evaluate(async () => {
  const host = document.getElementById('stress-host');
  for (let i = 0; i < 100; i += 1) {
    const sel = document.createElement('ds-select');
    sel.innerHTML = '<option value="a">A</option>';
    const cmd = document.createElement('ds-command-palette');
    const step = document.createElement('ds-stepper');
    const ai = document.createElement('ds-ai-status');
    ai.showElapsed = true;
    host.append(sel, cmd, step, ai);
    await Promise.resolve();
    host.replaceChildren();
  }
});

// 5. Live SMT Ratio prototype parity & Wave 2A/2B checks
await page.goto(PROTO_URL, { waitUntil: 'networkidle' });
const protoInfo = await page.evaluate(() => {
  const sb = document.querySelector('.ds-sidebar')?.getBoundingClientRect();
  const row = document.querySelector('.ds-table tbody tr')?.getBoundingClientRect();
  const btn = document.querySelector('ds-button')?.getBoundingClientRect();
  const hostLeaks = [];
  for (const el of document.querySelectorAll('ds-button, ds-input, ds-textarea, ds-select, ds-checkbox, ds-radio, ds-pagination, ds-segmented, ds-tabs, ds-tab, ds-menu, ds-menu-item, ds-stepper, ds-date-picker, ds-dialog, ds-command-palette')) {
    const cs = getComputedStyle(el);
    if (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent') {
      hostLeaks.push(`${el.tagName}.${el.className}:bg=${cs.backgroundColor}`);
    }
    if (parseFloat(cs.paddingTop) > 0 || parseFloat(cs.paddingLeft) > 0 || parseFloat(cs.paddingRight) > 0 || parseFloat(cs.paddingBottom) > 0) {
      hostLeaks.push(`${el.tagName}.${el.className}:pad=${cs.padding}`);
    }
  }
  const scenListbox = document.querySelector('[data-case-scenario-filter]')?.shadowRoot?.querySelector('ds-listbox')?.shadowRoot?.querySelector('.list');
  const themeMenuSurface = document.querySelector('[data-ux-theme-menu]')?.shadowRoot?.querySelector('.menu-surface');
  return {
    hasToastRegion: Boolean(customElements.get('ds-toast-region')) && Boolean(document.getElementById('smt-toast-region')?.show),
    hasDsButton: Boolean(document.querySelector('ds-button')),
    hasDsBadge: Boolean(document.querySelector('ds-badge')),
    hasDsInput: Boolean(document.querySelector('ds-input')),
    hasDsTextarea: Boolean(document.querySelector('ds-textarea')),
    hasDsSelect: Boolean(document.querySelector('ds-select')),
    hasDsPagination: Boolean(document.querySelector('ds-pagination')),
    hasDsSegmented: Boolean(document.querySelector('ds-segmented')),
    hasDsMenu: Boolean(document.querySelector('ds-menu')),
    hasDsStepper: Boolean(document.querySelector('ds-stepper[data-ux-stepper-control]')),
    hasDsDatePicker: Boolean(document.querySelector('ds-date-picker#ux-cc-datetime-picker')),
    hasDsDialog: Boolean(document.querySelector('ds-dialog#modal-create-case')),
    hasDsCommandPalette: Boolean(document.querySelector('ds-command-palette#smt-command-palette')),
    hasScrollClassListbox: Boolean(scenListbox?.classList.contains('ds-scroll')),
    hasScrollClassMenu: Boolean(themeMenuSurface?.classList.contains('ds-scroll')),
    legacyBtnCount: document.querySelectorAll('.ds-button').length,
    legacyBadgeCount: document.querySelectorAll('.ds-badge').length,
    legacyWave2ACount: document.querySelectorAll('.ds-input, .ds-textarea, [data-ds-filter], [data-ds-search-input], [data-ds-number-stepper], .ds-checkbox, .ds-radio').length,
    legacyWave2BCount: document.querySelectorAll('.ds-segmented, .ds-tabs, .ds-tab, .ds-tabpanel, .ds-menu, .ds-dropdown, .ds-select, [data-ds-segmented], [data-ds-tabs], [data-ds-menu], [data-ds-dropdown]').length,
    legacyWave2CCount: document.querySelectorAll('[data-ds-progress-indicator], .ds-progress-indicator, .ds-progress-step, [data-ds-date-picker], .ds-date-picker').length,
    legacyWave3Count: document.querySelectorAll('[data-ds-search-dialog], .ds-dialog__backdrop, .ds-dialog, .ds-cmd-palette, .ds-toast, [data-ds-dialog-close]').length,
    hostLeaks,
    sidebarW: sb?.width,
    sidebarH: sb?.height,
    rowH: row?.height,
    btnH: btn?.height,
  };
});
assert.equal(protoInfo.hasToastRegion, true);
assert.equal(protoInfo.hasDsButton, true);
assert.equal(protoInfo.hasDsBadge, true);
assert.equal(protoInfo.hasDsInput, true);
assert.equal(protoInfo.hasDsTextarea, true);
assert.equal(protoInfo.hasDsSelect, true);
assert.equal(protoInfo.hasDsPagination, true);
assert.equal(protoInfo.hasDsSegmented, true);
assert.equal(protoInfo.hasDsMenu, true);
assert.equal(protoInfo.hasDsStepper, true);
assert.equal(protoInfo.hasDsDatePicker, true);
assert.equal(protoInfo.hasDsDialog, true);
assert.equal(protoInfo.hasDsCommandPalette, true);
assert.equal(protoInfo.hasScrollClassListbox, true);
assert.equal(protoInfo.hasScrollClassMenu, true);
assert.equal(protoInfo.legacyBtnCount, 0);
assert.equal(protoInfo.legacyBadgeCount, 0);
assert.equal(protoInfo.legacyWave2ACount, 0);
assert.equal(protoInfo.legacyWave2BCount, 0);
assert.equal(protoInfo.legacyWave2CCount, 0);
assert.equal(protoInfo.legacyWave3Count, 0);
assert.deepEqual(protoInfo.hostLeaks, [], `Shadow host CSS leaks: ${protoInfo.hostLeaks.join('; ')}`);
assert.equal(protoInfo.sidebarW, 260);
assert.equal(protoInfo.sidebarH, 800);
assert.equal(protoInfo.rowH, 56);
assert.equal(protoInfo.btnH, 32);

// Cases toolbar Search + Filter <ds-select> + Reset check
const initialVisibleRows = await page.locator('#accident-case-table tbody tr[data-case-row]:not([hidden])').count();
assert.ok(initialVisibleRows >= 3);
await page.locator('[data-case-search]').locator('input').fill('0148');
await page.waitForFunction(() => document.querySelectorAll('#accident-case-table tbody tr[data-case-row]:not([hidden])').length === 1);
await page.locator('[data-case-search]').locator('button[part="clear"]').click();
await page.waitForFunction((expected) => document.querySelectorAll('#accident-case-table tbody tr[data-case-row]:not([hidden])').length === expected, initialVisibleRows);

await page.locator('[data-case-state-filter]').locator('button.trigger').click();
await page.locator('[data-case-state-filter]').locator('ds-listbox button.option').nth(4).click();
const resetVisibleAfterFilter = await page.locator('[data-view="cases"] [data-ds-filter-reset]').evaluate((el) => !el.hidden);
assert.equal(resetVisibleAfterFilter, true, 'Filter reset button must appear when stage filter is active');
await page.locator('[data-view="cases"] [data-ds-filter-reset]').click();
await page.waitForFunction((expected) => document.querySelectorAll('#accident-case-table tbody tr[data-case-row]:not([hidden])').length === expected, initialVisibleRows);

// Wave 2B: Cases List/Grid <ds-segmented> toggle
await page.locator('[data-case-view-tabs]').locator('button.seg-btn[data-val="grid"]').click();
await page.waitForFunction(() => !document.querySelector('[data-case-grid]')?.hidden);
await page.locator('[data-case-view-tabs]').locator('button.seg-btn[data-val="list"]').click();
await page.waitForFunction(() => Boolean(document.querySelector('[data-case-grid]')?.hidden));

// Wave 2B: <ds-pagination> rows-per-page change
await page.locator('[data-ds-pagination] ds-select').locator('button.trigger').click();
await page.locator('[data-ds-pagination] ds-select').locator('ds-listbox button.option').nth(1).click();
const updatedPageSize = await page.locator('[data-ds-pagination]').evaluate((el) => el.pageSize);
assert.equal(updatedPageSize, 20);

// Wave 2B: Sidebar Theme <ds-menu>
await page.locator('[data-ux-theme-menu] [data-ux-theme-trigger]').click();
await page.locator('[data-ux-theme-menu] ds-menu-item[value="light"]').click();
await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
await page.locator('[data-ux-theme-menu] [data-ux-theme-trigger]').click();
await page.locator('[data-ux-theme-menu] ds-menu-item[value="dark"]').click();
await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');

// Wave 2C: Workflow <ds-stepper variant="workflow"> in Case Detail
await page.locator('#accident-case-table tbody tr[data-case-row]', { hasText: 'CASE-2026-0147' }).click();
await page.waitForFunction(() => document.querySelector('[data-view="case-detail"]')?.hidden === false);
const stepperBtnCount = await page.locator('ds-stepper[data-ux-stepper-control] button.step').count();
assert.equal(stepperBtnCount, 4);
await page.locator('ds-stepper[data-ux-stepper-control] button.step[data-step-id="1"]').click();
await page.waitForFunction(() => {
  const st = document.querySelector('ds-stepper[data-ux-stepper-control]');
  const panel1 = document.querySelector('[data-ux-step-panel="1"]');
  return st?.active === '1' && panel1?.hidden === false;
});
await page.locator('.ds-breadcrumb__link[data-action="back-to-cases"]').click();
await page.waitForFunction(() => document.querySelector('[data-view="cases"]')?.hidden === false);

// Wave 3: <ds-command-palette> open, filter & navigation
await page.locator('[data-ds-search-trigger]').click();
await page.waitForFunction(() => Boolean(document.querySelector('#smt-command-palette')?.open));
const cmdInput = page.locator('#smt-command-palette').locator('.cmd-input');
await cmdInput.fill('History');
await cmdInput.press('Enter');
await page.waitForFunction(() => document.querySelector('[data-view="history"]')?.hidden === false && !document.querySelector('#smt-command-palette')?.open);
await page.locator('[data-nav-id="home"]').click();
await page.waitForFunction(() => document.querySelector('[data-view="cases"]')?.hidden === false);

// Wave 2C + Wave 3: Create Case <ds-dialog closedby="none"> + <ds-date-picker time>
await page.locator('[data-action="create-case"]').click();
await page.waitForFunction(() => Boolean(document.querySelector('#modal-create-case')?.open));
await page.keyboard.press('Escape');
const stillOpenAfterEsc = await page.evaluate(() => Boolean(document.querySelector('#modal-create-case')?.open));
assert.equal(stillOpenAfterEsc, true, '#modal-create-case has closedby="none" and must stay open on Escape');
const ccPicker = page.locator('#ux-cc-datetime-picker');
await ccPicker.locator('button.trigger').click();
const day = ccPicker.locator('button.day[data-outside="false"][data-date$="-22"]');
const selectedDate = await day.getAttribute('data-date');
await day.click();
await ccPicker.locator('.time-col[data-col="hours"] button.time-opt[data-val="14"]').click();
await ccPicker.locator('.time-col[data-col="minutes"] button.time-opt[data-val="30"]').click();
await ccPicker.locator('button.footer-btn--primary').click();
await page.waitForFunction((expected) => {
  const dp = document.querySelector('#ux-cc-datetime-picker');
  const hiddenVal = document.querySelector('#ux-cc-time')?.value;
  return dp && !dp.open && dp.value === expected && hiddenVal === expected;
}, `${selectedDate} 14:30`);
await page.locator('#modal-create-case [data-ux-dialog-close]').first().click();
await page.waitForFunction(() => !document.querySelector('#modal-create-case')?.open);

// Step 4 report confirmations must remain immutable across later drafts.
await page.locator('#accident-case-table tbody tr[data-case-row]', { hasText: 'CASE-2026-0145' }).click();
await page.waitForFunction(() => document.querySelector('[data-ux-step-panel="4"]')?.hidden === false);
await page.locator('#case-video-panel').waitFor({ state: 'hidden', timeout: 1500 });
assert.equal(await page.locator('[data-ux-s4-video-toggle]').count(), 0);

// The seed now opens on confirmed v1. Branch through Versions before editing.
async function branchReport(version) {
  await page.locator('[data-ux-version-chip]').click();
  await page.locator(`[data-ux-ch-fork="${version}"]`).click();
  await page.locator('[data-ux-ch-toggle="close"]').click();
}
await branchReport('v1');
await page.locator('.ux-float-bar [data-fab-action="confirm-report"]').click();
await page.waitForFunction(() => document.querySelector('#modal-export-confirm')?.open);
assert.equal(await page.locator('[data-ux-s4-edit-report]').count(), 3);
await page.locator('#modal-export-confirm [data-ux-dialog-close]').click();
await page.waitForFunction(() => !document.querySelector('#modal-export-confirm')?.open);
await page.locator('.ux-float-bar [data-fab-action="confirm-report"]').click();
await page.locator('[data-ux-export-confirm-submit]').click();
await page.waitForFunction(() => !document.querySelector('#modal-export-confirm')?.open);
assert.equal(await page.locator('[data-ux-s4-edit-report]').count(), 0);

await page.getByRole('tab', { name: /Customer notice/ }).click();
assert.equal(await page.locator('[data-ux-s4-nblock="result"] input').getAttribute('aria-label'), 'Processing result and conclusion');
await page.locator('.ux-float-bar [data-fab-action="send-notice"]').click();
await page.waitForFunction(() => document.querySelector('#modal-export-confirm')?.open);
await page.locator('[data-ux-export-confirm-submit]').click();
await page.waitForFunction(() => !document.querySelector('#modal-export-confirm')?.open);
assert.equal(await page.locator('[data-ux-s4-nblock="result"] input').isDisabled(), true);
await page.getByRole('tab', { name: /Internal report/ }).click();
const explanation = page.locator('[data-ux-s4-field-row="explanation"] .ux-s4-row__desc');
const originalExplanation = await explanation.innerText();
assert.ok(originalExplanation.trim());
await branchReport('v2');
await page.locator('[data-ux-s4-edit-report="explanation"]').click();
await page.locator('[data-ux-s4-inline-input="explanation"] textarea').fill('Updated explanation for the new draft.');
await page.locator('[data-ux-s4-inline-save="explanation"]').click();
assert.equal(await page.locator('[data-ux-s4-toggle="versionHistoryOpen"]').count(), 0);
assert.equal(await explanation.innerText(), 'Updated explanation for the new draft.');
await page.locator('[data-ux-version-chip]').click();
const draftId = await page.locator('[data-ux-ch-card][data-state="active"]').getAttribute('data-ux-ch-card');
await page.locator('[data-ux-ch-card="v2"] .ux-ch-card__foot').click();
await page.locator('[data-ux-ch-toggle="close"]').click();
assert.equal(await explanation.innerText(), originalExplanation);
await page.locator('[data-ux-s4-act="preview-report"]').click();
await page.locator('[data-ux-pdf-body]').waitFor({ state: 'visible' });
assert.ok((await page.locator('[data-ux-pdf-body]').innerText()).includes(originalExplanation));
assert.doesNotMatch(await page.locator('[data-ux-pdf-body]').innerText(), /Updated explanation for the new draft/);
await page.locator('#modal-pdf-preview [data-ux-pdfv-close]').click();
await page.waitForFunction(() => !document.querySelector('#modal-pdf-preview')?.open);
await page.locator('[data-ux-version-chip]').click();
await page.locator(`[data-ux-ch-card="${draftId}"] .ux-ch-card__foot`).click();
await page.locator('[data-ux-ch-toggle="close"]').click();
assert.equal(await explanation.innerText(), 'Updated explanation for the new draft.');

await page.locator('.ux-float-bar [data-fab-action="confirm-report"]').click();
await page.locator('[data-ux-export-confirm-submit]').click();
await page.waitForFunction(() => !document.querySelector('#modal-export-confirm')?.open);
await page.getByRole('tab', { name: /Customer notice/ }).click();
// A branch from a sent version retains the sent notice until Create update.
await page.locator('.ux-float-bar [data-fab-action="create-notice-update"]').click();
await page.locator('.ux-float-bar [data-fab-action="send-notice"]').waitFor({ state: 'visible' });
assert.equal(await page.locator('[data-ux-s4-nblock="result"] input').isDisabled(), false);
assert.equal(await page.locator('[data-ux-s4-toggle="noticeHistoryOpen"]').count(), 0);

await page.setViewportSize({ width: 320, height: 800 });
const mobileLayout = await page.evaluate(() => {
  const tabList = document.querySelector('[data-ux-s4-tabs]').shadowRoot.querySelector('[part="tablist"]');
  const labels = Array.from(document.querySelector('[data-ux-stepper-control]').shadowRoot.querySelectorAll('.label'));
  return {
    tabOverflow: tabList.scrollWidth > tabList.clientWidth,
    labelsOverlap: labels.some((label, index) => index > 0 && labels[index - 1].getBoundingClientRect().right > label.getBoundingClientRect().left),
  };
});
assert.equal(mobileLayout.tabOverflow, false, 'Step 4 tabs should fit at 320px');
assert.equal(mobileLayout.labelsOverlap, false, 'Workflow labels should not overlap at 320px');
await page.setViewportSize({ width: 1280, height: 800 });

assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors.join('; ')}`);
assert.deepEqual(failedRequests, [], `Failed HTTP requests: ${failedRequests.join('; ')}`);

await browser.close();
console.log('wc-e2e:ok (playground.html + 23 WC modules + SMT Ratio 0-regression parity)');
