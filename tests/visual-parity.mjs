import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';

const BASE_URL = 'http://127.0.0.1:4175/smt-ratio-prototype.html';
const SCRATCH_ROOT = '/Users/bangworkinghub/.gemini/antigravity/brain/0faf3ab9-b231-4f12-9c44-a5278df8cc5e/scratch';
const BASELINE_DIR = path.join(SCRATCH_ROOT, 'visual-baseline');
const CURRENT_DIR = path.join(SCRATCH_ROOT, 'visual-current');
const DIFF_DIR = path.join(SCRATCH_ROOT, 'visual-diff');
const MAX_DIFF_PCT = 0.5;

const args = new Set(process.argv.slice(2));
const MODE = args.has('--compare') ? 'compare' : 'capture';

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

async function settle(page, ms = 120) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(ms);
}

async function captureTheme(browser, theme, outDir) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });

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

  await page.goto(`${BASE_URL}?theme=${theme}&motion=reduce`, { waitUntil: 'networkidle' });
  await settle(page, 200);

  const shot = async (name) => {
    await settle(page, 120);
    await page.screenshot({ path: path.join(outDir, `${theme}--${name}.png`), animations: 'disabled' });
  };

  // 1. Cases list
  await shot('cases-list');

  // 2. Cases grid
  await page.locator('[data-case-view-tabs]').locator('button.seg-btn[data-val="grid"]').click();
  await page.waitForFunction(() => !document.querySelector('[data-case-grid]')?.hidden);
  await shot('cases-grid');
  await page.locator('[data-case-view-tabs]').locator('button.seg-btn[data-val="list"]').click();
  await page.waitForFunction(() => Boolean(document.querySelector('[data-case-grid]')?.hidden));

  // 3. Command palette
  await page.locator('[data-ds-search-trigger]').click();
  await page.waitForFunction(() => Boolean(document.querySelector('#smt-command-palette')?.open));
  await shot('command-palette');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#smt-command-palette')?.open);

  // 4. Create case modal + DateTime picker
  await page.locator('[data-action="create-case"]').click();
  await page.waitForFunction(() => Boolean(document.querySelector('#modal-create-case')?.open));
  await page.locator('#ux-cc-datetime-picker').locator('button.trigger').click();
  await page.waitForFunction(() => Boolean(document.querySelector('#ux-cc-datetime-picker')?.open));
  await shot('modal-create-case');
  await page.locator('#ux-cc-datetime-picker').locator('button.footer-btn--primary').click();
  await page.locator('#modal-create-case [data-ux-dialog-close]').first().click();
  await page.waitForFunction(() => !document.querySelector('#modal-create-case')?.open);

  // 5. Case Detail Step 1
  await page.locator('#accident-case-table tbody tr[data-case-row]', { hasText: 'CASE-2026-0147' }).click();
  await page.waitForFunction(() => document.querySelector('[data-view="case-detail"]')?.hidden === false);
  await page.locator('ds-stepper[data-ux-stepper-control] button.step[data-step-id="1"]').click();
  await page.waitForFunction(() => document.querySelector('[data-ux-step-panel="1"]')?.hidden === false);
  await settle(page, 250);
  await shot('case-detail-step1');

  // 6. Ask AI panel open on Case Detail
  await page.locator('.ds-detail-header__actions [data-action="open-agent-panel"]').click();
  await page.waitForFunction(() => document.querySelector('#smt-agent-panel')?.hidden === false);
  await settle(page, 250);
  await shot('agent-panel');

  await page.close();
  assert.deepEqual(consoleErrors, [], `[${theme}] Console errors: ${consoleErrors.join('; ')}`);
  assert.deepEqual(failedRequests, [], `[${theme}] Failed requests: ${failedRequests.join('; ')}`);
}

function compareImages(baselineDir, currentDir, diffDir) {
  fs.mkdirSync(diffDir, { recursive: true });
  const files = fs.readdirSync(baselineDir).filter((f) => f.endsWith('.png')).sort();
  assert.ok(files.length === 12, `Expected 12 baseline PNGs, found ${files.length}`);
  const failures = [];
  const results = [];

  for (const file of files) {
    const basePng = PNG.sync.read(fs.readFileSync(path.join(baselineDir, file)));
    const curPng = PNG.sync.read(fs.readFileSync(path.join(currentDir, file)));
    assert.equal(curPng.width, basePng.width, `${file}: width mismatch ${curPng.width} !== ${basePng.width}`);
    assert.equal(curPng.height, basePng.height, `${file}: height mismatch ${curPng.height} !== ${basePng.height}`);

    const totalPixels = basePng.width * basePng.height;
    let diffPixels = 0;
    const diffPng = new PNG({ width: basePng.width, height: basePng.height });

    for (let i = 0; i < basePng.data.length; i += 4) {
      const dr = Math.abs(basePng.data[i] - curPng.data[i]);
      const dg = Math.abs(basePng.data[i + 1] - curPng.data[i + 1]);
      const db = Math.abs(basePng.data[i + 2] - curPng.data[i + 2]);
      const da = Math.abs(basePng.data[i + 3] - curPng.data[i + 3]);
      if (dr + dg + db + da > 12) {
        diffPixels++;
        diffPng.data[i] = 255;
        diffPng.data[i + 1] = 48;
        diffPng.data[i + 2] = 48;
        diffPng.data[i + 3] = 255;
      } else {
        diffPng.data[i] = curPng.data[i];
        diffPng.data[i + 1] = curPng.data[i + 1];
        diffPng.data[i + 2] = curPng.data[i + 2];
        diffPng.data[i + 3] = 72;
      }
    }

    const diffPct = Number(((diffPixels / totalPixels) * 100).toFixed(4));
    results.push({ file, diffPixels, diffPct });
    if (diffPct > MAX_DIFF_PCT) {
      fs.writeFileSync(path.join(diffDir, file), PNG.sync.write(diffPng));
      failures.push(`${file}: ${diffPct}% (${diffPixels} px) > ${MAX_DIFF_PCT}%`);
    }
  }

  for (const r of results) {
    console.log(`  ${r.file.padEnd(32)} diff=${r.diffPct.toFixed(4)}% (${r.diffPixels} px)`);
  }
  if (failures.length) {
    console.error(`visual-parity:failed\n - ${failures.join('\n - ')}`);
    process.exit(1);
  }
}

const outDir = MODE === 'compare' ? CURRENT_DIR : BASELINE_DIR;
fs.mkdirSync(outDir, { recursive: true });

const browser = await launchBrowser();
try {
  await captureTheme(browser, 'dark', outDir);
  await captureTheme(browser, 'light', outDir);
} finally {
  await browser.close();
}

if (MODE === 'compare') {
  console.log('Visual Parity Diff (Dark + Light, threshold <= 0.5000%):');
  compareImages(BASELINE_DIR, CURRENT_DIR, DIFF_DIR);
  console.log('visual-parity:ok (12/12 states matched within <= 0.5%)');
} else {
  console.log(`visual-baseline:ok (captured 12 PNGs to ${BASELINE_DIR})`);
}
