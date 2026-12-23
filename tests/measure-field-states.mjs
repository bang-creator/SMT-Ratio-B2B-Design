// Diagnostic only: report observations, never assert that today's colors are correct.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.SMT_BASE_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const errors = [];

async function measure(page, selector, theme) {
  const field = page.locator(selector).first();
  await field.scrollIntoViewIfNeeded();
  const states = {};
  const sample = async (name) => {
    // Let style recalculation start transitions before awaiting them.
    states[name] = await field.evaluate(async (host) => {
      const control = host.shadowRoot.querySelector('.control, textarea, .trigger');
      const style = getComputedStyle(control);
      void style.backgroundColor;
      await Promise.allSettled(control.getAnimations().map(a => a.finished));
      return {
        bg: style.backgroundColor,
        outline: style.outlineStyle,
        shadow: style.boxShadow,
        focus: host.matches(':focus-within'),
        invalid: host.hasAttribute('invalid'),
        height: control.offsetHeight,
      };
    });
  };
  await page.mouse.move(1, 1);
  await page.evaluate(() => document.activeElement?.blur());
  await sample('rest');
  await field.hover();
  await sample('hover');
  await field.evaluate(el => el.focus());
  await sample('focusHover');
  await page.mouse.move(1, 1);
  await sample('focus');
  await field.evaluate(async el => { el.invalid = true; await el.updateComplete; });
  await sample('invalidFocus');
  await field.evaluate(async el => { el.invalid = false; await el.updateComplete; });
  assert(!states.rest.focus && states.focus.focus && states.invalidFocus.invalid, selector);
  return { theme, selector, states };
}

async function capture(theme) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  const results = [];
  const open = async (path) => {
    const response = await page.goto(new URL(path, base).href, { waitUntil: 'networkidle' });
    assert(response.ok(), path);
    await page.evaluate(t => { document.documentElement.dataset.theme = t; }, theme);
  };
  const click = (selector) => page.locator(selector).first().click();
  await open('/playground.html');
  for (const selector of ['#inp-case', '#txt-note', '#sel-stage', '#sel-filter-active']) {
    results.push(await measure(page, selector, theme));
  }
  const prototype = '/smt-ratio-prototype.html?theme=' + theme;
  await open(prototype);
  results.push(await measure(page, '[data-case-search]', theme));
  await click('[data-action="create-case"]');
  await click('[data-ux-cc-add-stmt]');
  for (const selector of ['#ux-cc-customer', '[data-ux-stmt-title]', '[data-ux-stmt-body]', '[data-ux-stmt-party]']) {
    results.push(await measure(page, selector, theme));
  }
  await open(prototype);
  await click('[data-case-id="CASE-2026-0145"]');
  await click('[data-ux-version-chip]');
  await click('.ux-ch-card__top-act');
  await click('[data-ux-s4-knia-match] [data-val=no]');
  results.push(await measure(page, '[data-ux-s4-knia-reason]', theme));
  await page.close();
  return results;
}

try {
  const observations = await Promise.all(['light', 'dark'].map(capture));
  assert.deepEqual(errors, []);
  console.log(JSON.stringify(observations.flat(), null, 2));
} finally {
  await browser.close();
}
