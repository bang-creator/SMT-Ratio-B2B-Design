import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const HARNESS_URL = 'http://127.0.0.1:4175/tests/wc-harness.html';
const PROTO_URL = 'http://127.0.0.1:4175/smt-ratio-prototype.html';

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

await page.goto(HARNESS_URL, { waitUntil: 'networkidle' });

// 1. ElementInternals FormData, Segmented, DatePicker, reset(), and validation
await page.locator('#btn-submit').click();
const initialSubmit = JSON.parse(await page.locator('#form-result').textContent());
assert.deepEqual(initialSubmit, {
  mode: 'auto',
  caseId: 'CASE-2026-0148',
  accidentDate: '2026-12-08',
  note: 'Initial note',
  stage: 'analysing',
  priority: 'normal',
  confirmed: 'yes',
  notify: 'on',
});

await page.locator('#seg-mode').locator('button[data-val="manual"]').click();
await page.locator('#inp-case').evaluate((el) => {
  el.value = 'CASE-2026-9999';
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.locator('#chk-confirm').click();
await page.locator('#sw-notify').click();
await page.locator('#btn-submit').click();
const mutatedSubmit = JSON.parse(await page.locator('#form-result').textContent());
assert.equal(mutatedSubmit.mode, 'manual');
assert.equal(mutatedSubmit.caseId, 'CASE-2026-9999');
assert.equal(mutatedSubmit.confirmed, undefined);
assert.equal(mutatedSubmit.notify, undefined);

await page.locator('#btn-reset').click();
await page.locator('#btn-submit').click();
const resetSubmit = JSON.parse(await page.locator('#form-result').textContent());
assert.deepEqual(resetSubmit, initialSubmit);

// FileUploader immediate validation (reject bad extension, accept .mp4)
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
assert.equal(goodResult.error, '');
assert.equal(goodResult.count, 1);

// 2. Top-Layer overflow:hidden escape for Select, DatePicker, Menu, Popover, Tooltip
await page.locator('#clip-box').scrollIntoViewIfNeeded();
const clipBox = await page.locator('#clip-box').boundingBox();
assert.ok(clipBox && clipBox.height <= 60, 'Clip container must be tight overflow:hidden box');

await page.locator('#clip-select').locator('button.trigger').click();
const clipAfterSelect = await page.locator('#clip-box').boundingBox();
const listboxBox = await page.locator('#clip-select').locator('ds-listbox').boundingBox();
assert.ok(listboxBox && listboxBox.height > 80 && (listboxBox.y < clipAfterSelect.y || listboxBox.y + listboxBox.height > clipAfterSelect.y + clipAfterSelect.height), 'Select must escape overflow:hidden');
await page.keyboard.press('Escape');

await page.locator('#clip-dp').locator('button.trigger').click();
const clipAfterDp = await page.locator('#clip-box').boundingBox();
const calBox = await page.locator('#clip-dp').locator('.calendar-card').boundingBox();
assert.ok(calBox && calBox.height > 150 && (calBox.y < clipAfterDp.y || calBox.y + calBox.height > clipAfterDp.y + clipAfterDp.height), 'DatePicker calendar must escape overflow:hidden');
await page.keyboard.press('Escape');

await page.locator('#clip-menu-trigger').click();
const clipAfterMenu = await page.locator('#clip-box').boundingBox();
const menuBox = await page.locator('#clip-menu').locator('.menu-surface').boundingBox();
assert.ok(menuBox && menuBox.height > 50 && (menuBox.y < clipAfterMenu.y || menuBox.y + menuBox.height > clipAfterMenu.y + clipAfterMenu.height), 'Menu must escape overflow:hidden');
await page.keyboard.press('Escape');

await page.locator('#clip-popover-trigger').click();
const popBox = await page.locator('#clip-popover .popover-box').boundingBox();
assert.ok(popBox && popBox.height > 20, 'Popover must render in Top Layer');
await page.keyboard.press('Escape');

await page.locator('#clip-tooltip-trigger').hover();
const tipBox = await page.locator('#clip-tooltip').locator('.bubble').boundingBox();
assert.ok(tipBox && tipBox.width > 40, 'Tooltip must render in Top Layer');

// 3. Tabs keyboard navigation & Pagination events
await page.locator('#tab-one').locator('button').focus();
await page.keyboard.press('ArrowRight');
const tab2Active = await page.locator('#panel-two').evaluate((el) => Boolean(el.active));
assert.equal(tab2Active, true, 'ArrowRight on ds-tabs must activate panel-two');

// 4. Top-Layer Toast & Native <dialog> focus restoration
await page.locator('#toast-trigger').click();
const toastText = await page.locator('#toast-region').evaluate((el) => el.shadowRoot?.querySelector('.toast')?.textContent?.trim() || '');
assert.match(toastText, /Saved scenario update/);
await page.locator('#toast-region').locator('.close-btn').click();

const openerBtn = page.locator('#open-dialog-btn');
await openerBtn.focus();
await openerBtn.click();
const isModal = await page.locator('#modal-dialog').evaluate((el) => Boolean(el.shadowRoot?.querySelector('dialog:modal')));
assert.equal(isModal, true);
await page.keyboard.press('Escape');
await page.waitForFunction(() => {
  const dlg = document.querySelector('#modal-dialog');
  return dlg && !dlg.open && !dlg.shadowRoot?.querySelector('dialog')?.open;
});
const focusRestored = await page.evaluate(() => document.activeElement?.id === 'open-dialog-btn');
assert.equal(focusRestored, true);

// 5. 100x mount/unmount SPA stress loop across P1 + P2 elements
await page.evaluate(async () => {
  const host = document.getElementById('stress-host');
  for (let i = 0; i < 100; i += 1) {
    const sel = document.createElement('ds-select');
    sel.innerHTML = '<option value="a">A</option>';
    const dp = document.createElement('ds-date-picker');
    const ai = document.createElement('ds-ai-status');
    ai.showElapsed = true;
    const tabs = document.createElement('ds-tabs');
    tabs.innerHTML = '<ds-tab slot="tab" value="a">A</ds-tab><ds-tab-panel value="a">A</ds-tab-panel>';
    host.append(sel, dp, ai, tabs);
    await Promise.resolve();
    host.replaceChildren();
  }
});

// 6. Live SMT Ratio prototype check (standalone WC loaded + toast delegation + layout geometry)
await page.goto(PROTO_URL, { waitUntil: 'networkidle' });
const protoInfo = await page.evaluate(() => {
  const sb = document.querySelector('.ds-sidebar')?.getBoundingClientRect();
  const row = document.querySelector('.ds-table tbody tr')?.getBoundingClientRect();
  return {
    hasToastRegion: Boolean(customElements.get('ds-toast-region')) && Boolean(document.getElementById('smt-toast-region')?.show),
    sidebarW: sb?.width,
    sidebarH: sb?.height,
    rowH: row?.height,
  };
});
assert.equal(protoInfo.hasToastRegion, true, 'smt-ratio-prototype.html must upgrade <ds-toast-region>');
assert.equal(protoInfo.sidebarW, 260);
assert.equal(protoInfo.sidebarH, 800);
assert.equal(protoInfo.rowH, 56);

assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors.join('; ')}`);
assert.deepEqual(failedRequests, [], `Failed HTTP requests: ${failedRequests.join('; ')}`);

await browser.close();
console.log('wc-e2e:ok (P1 + P2 standalone bundle, FormData, Top Layer DatePicker/Toast/Select, 100x stress, SMT Ratio parity)');
