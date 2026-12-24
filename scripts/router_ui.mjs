// Local evidence only. Recipes contain Playwright selectors, never executable code.
import fs from 'node:fs';
import path from 'node:path';
import { launchBrowser } from './launch-browser.mjs';
import { PNG } from 'pngjs';

const [role, out, input, against] = process.argv.slice(2);
const themes = ['dark', 'light'];
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const save = (file, data) => fs.writeFileSync(path.join(out, file), JSON.stringify(data, null, 2));
const origin = 'http://127.0.0.1:4173';

async function capture(recipe) {
  const { selector, clicks = [], steps = [], viewport = { width: 1440, height: 900 } } = recipe;
  if (!selector || !Array.isArray(clicks) || !Array.isArray(steps) || clicks.length + steps.length > 24 ||
      ![viewport.width, viewport.height].every(n => Number.isInteger(n) && n >= 240 && n <= 3840)) {
    throw Error('Expected selector, optional clicks and viewport');
  }
  save('recipe.json', recipe);
  const browser = await launchBrowser();
  try {
    for (const theme of themes) {
      const page = await browser.newPage({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' });
      await page.route('**/*', route => new URL(route.request().url()).origin === origin
        ? route.continue() : route.abort());
      page.setDefaultTimeout(12000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(origin + '/smt-ratio-prototype.html', { waitUntil: 'domcontentloaded' });
      await page.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme);
      for (const step of clicks) await page.locator(step).first().click();
      for (const [index, step] of steps.entries()) {
        const { action, selector: locator, value } = step;
        if (typeof locator !== 'string' || !locator) throw Error('Missing selector for step ' + (index + 1));
        const item = page.locator(locator);
        console.log('Step', index + 1, action);
        if (action === 'click') await item.click();
        else if (action === 'fill' && typeof value === 'string') await item.fill(value);
        else if (action === 'visible' || action === 'hidden') await item.waitFor({ state: action });
        else if (action === 'text' && typeof value === 'string' && value) {
          await item.filter({ hasText: value }).first().waitFor({ state: 'visible' });
        } else throw Error('Invalid action or value for step ' + (index + 1));
      }
      const target = page.locator(selector);
      await target.waitFor({ state: 'visible' });
      await target.scrollIntoViewIfNeeded();
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(document.getAnimations().filter(a => a.effect?.getTiming().iterations === 1)
          .map(a => a.finished.catch(() => {})));
      });
      const metrics = await target.evaluate(el => {
        const style = getComputedStyle(el);
        const keys = ['display', 'position', 'gap', 'padding', 'margin', 'color', 'backgroundColor',
          'fontSize', 'fontWeight', 'lineHeight', 'borderRadius', 'overflow', 'transform'];
        return { theme: document.documentElement.dataset.theme, rect: el.getBoundingClientRect().toJSON(),
          style: Object.fromEntries(keys.map(k => [k, style[k]])) };
      });
      if (metrics.theme !== theme) throw Error('Unexpected theme');
      await target.screenshot({ path: path.join(out, theme + '.png'), animations: 'disabled' });
      save(theme + '.json', { ...metrics, errors });
      console.log(theme, metrics.rect.width, metrics.rect.height, 'gap', metrics.style.gap, 'errors', errors.length);
      if (errors.length) {
        console.error('Page error:', errors[0].slice(0, 400));
        process.exitCode = 1;
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

function compare() {
  const [before, after] = [input, against].map(dir => read(path.join(dir, 'recipe.json')));
  if (before.selector !== after.selector) throw Error('Select the same target for both captures.');
  for (const theme of themes) {
    const [a, b] = [input, against].map(dir => PNG.sync.read(fs.readFileSync(path.join(dir, theme + '.png'))));
    const width = Math.max(a.width, b.width);
    const height = Math.max(a.height, b.height);
    const diff = new PNG({ width, height });
    let changed = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const inA = x < a.width && y < a.height;
        const inB = x < b.width && y < b.height;
        if (inA === inB && (!inA || a.data.readUInt32BE(4 * (y*a.width+x)) ===
            b.data.readUInt32BE(4 * (y*b.width+x)))) continue;
        changed++;
        // Use the changed pixels themselves, leaving identical areas transparent.
        const src = inB ? b : a;
        diff.data.writeUInt32BE(src.data.readUInt32BE(4 * (y*src.width+x)), 4 * (y*width+x));
      }
    }
    const [old, current] = [input, against].map(dir => read(path.join(dir, theme + '.json')));
    const changes = {};
    for (const group of ['rect', 'style']) {
      for (const [key, value] of Object.entries(current[group])) {
        if (old[group][key] !== value) changes[key] = [old[group][key], value];
      }
    }
    save(theme + '.json', { changed, changes });
    fs.writeFileSync(path.join(out, theme + '.png'), PNG.sync.write(diff));
    console.log(theme, changed, 'pixels changed', Object.keys(changes).join(', '));
  }
}

if (role === 'capture') await capture(read(input));
else if (role === 'compare') compare();
else throw Error('Expected capture or compare');
