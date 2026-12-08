import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const URL = 'http://127.0.0.1:4175/tests/wc-harness.html';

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

await page.goto(URL, { waitUntil: 'networkidle' });

// 1. ElementInternals FormData, reset(), and validation
await page.locator('#btn-submit').click();
const initialSubmit = JSON.parse(await page.locator('#form-result').textContent());
assert.deepEqual(initialSubmit, {
  caseId: 'CASE-2026-0148',
  note: 'Initial note',
  stage: 'analysing',
  priority: 'normal',
  confirmed: 'yes',
  notify: 'on',
});

// Mutate values via UI & verify FormData updates
await page.locator('#inp-case').evaluate((el) => {
  el.value = 'CASE-2026-9999';
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.locator('#chk-confirm').click();
await page.locator('#sw-notify').click();
await page.locator('#btn-submit').click();
const mutatedSubmit = JSON.parse(await page.locator('#form-result').textContent());
assert.equal(mutatedSubmit.caseId, 'CASE-2026-9999');
assert.equal(mutatedSubmit.confirmed, undefined);
assert.equal(mutatedSubmit.notify, undefined);

// Form reset restores defaultValue / defaultChecked
await page.locator('#btn-reset').click();
await page.locator('#btn-submit').click();
const resetSubmit = JSON.parse(await page.locator('#form-result').textContent());
assert.deepEqual(resetSubmit, initialSubmit);

// Validation check when required input is cleared
await page.locator('#inp-case').evaluate((el) => {
  el.value = '';
});
const isValid = await page.locator('#test-form').evaluate((f) => f.checkValidity());
assert.equal(isValid, false, 'Empty required ds-input must fail form checkValidity()');
await page.locator('#btn-reset').click();

// 2. Top-Layer overflow:hidden escape for Select, Menu, Popover, Tooltip
const clipBox = await page.locator('#clip-box').boundingBox();
assert.ok(clipBox && clipBox.height <= 60, 'Clip container must be tight overflow:hidden box');

await page.locator('#clip-select').locator('button.trigger').click();
const listboxBox = await page.locator('#clip-select').locator('ds-listbox').boundingBox();
assert.ok(listboxBox && listboxBox.height > 80, 'Select listbox must render visibly');
assert.ok(listboxBox.y + listboxBox.height > clipBox.y + clipBox.height, 'Select menu must escape overflow:hidden');
await page.keyboard.press('Escape');

await page.locator('#clip-menu-trigger').click();
const menuBox = await page.locator('#clip-menu').locator('.menu-surface').boundingBox();
assert.ok(menuBox && menuBox.height > 50, 'Menu must render visibly');
assert.ok(menuBox.y + menuBox.height > clipBox.y + clipBox.height, 'Menu must escape overflow:hidden');
await page.keyboard.press('Escape');

await page.locator('#clip-popover-trigger').click();
const popBox = await page.locator('#clip-popover .popover-box').boundingBox();
assert.ok(popBox && popBox.height > 20, 'Popover must render visibly');
await page.keyboard.press('Escape');

await page.locator('#clip-tooltip-trigger').hover();
const tipBox = await page.locator('#clip-tooltip').locator('.bubble').boundingBox();
assert.ok(tipBox && tipBox.width > 40, 'Tooltip must render in Top Layer without clipping');

// 3. Native <dialog> modal state, Escape dismissal & focus restoration
const openerBtn = page.locator('#open-dialog-btn');
await openerBtn.focus();
await openerBtn.click();
const isModal = await page.locator('#modal-dialog').evaluate((el) => Boolean(el.shadowRoot?.querySelector('dialog:modal')));
assert.equal(isModal, true, 'ds-dialog must open as native :modal top-layer dialog');
await page.keyboard.press('Escape');
await page.waitForFunction(() => {
  const dlg = document.querySelector('#modal-dialog');
  return dlg && !dlg.open && !dlg.shadowRoot?.querySelector('dialog')?.open;
});
const focusRestored = await page.evaluate(() => document.activeElement?.id === 'open-dialog-btn');
assert.equal(focusRestored, true, 'Closing ds-dialog must restore focus to opener button');

// 4. 100x mount/unmount SPA lifecycle stress test
await page.evaluate(async () => {
  const host = document.getElementById('stress-host');
  for (let i = 0; i < 100; i += 1) {
    const sel = document.createElement('ds-select');
    sel.innerHTML = '<option value="a">A</option><option value="b">B</option>';
    const tip = document.createElement('ds-tooltip');
    tip.text = 'Tip';
    tip.innerHTML = '<ds-button>T</ds-button>';
    const dlg = document.createElement('ds-dialog');
    dlg.label = 'Stress';
    host.append(sel, tip, dlg);
    await Promise.resolve();
    host.replaceChildren();
  }
});

assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors.join('; ')}`);
assert.deepEqual(failedRequests, [], `Failed HTTP requests: ${failedRequests.join('; ')}`);

await browser.close();
console.log('wc-e2e:ok (FormData + validation + reset, Top-Layer overflow escape, native dialog focus return, 100x mount/unmount)');
