import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT_DIR = process.cwd();
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
};

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (urlPath === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
      }
      const rel = urlPath === '/' ? 'smt-ratio-prototype.html' : urlPath.replace(/^\/+/, '');
      const fullPath = path.resolve(ROOT_DIR, rel);
      if (!fullPath.startsWith(ROOT_DIR + path.sep) && fullPath !== ROOT_DIR) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(fullPath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/smt-ratio-prototype.html` });
    });
  });
}

async function launchBrowser() {
  try {
    return await chromium.launch({ headless: true });
  } catch {
    const sysChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    if (fs.existsSync(sysChrome)) {
      return await chromium.launch({ headless: true, executablePath: sysChrome });
    }
    const cacheDir = path.join(os.homedir(), 'Library/Caches/ms-playwright');
    if (fs.existsSync(cacheDir)) {
      const shells = fs.readdirSync(cacheDir).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse();
      for (const s of shells) {
        const exe = path.join(cacheDir, s, 'chrome-headless-shell-mac-arm64/chrome-headless-shell');
        if (fs.existsSync(exe)) return await chromium.launch({ headless: true, executablePath: exe });
      }
    }
    throw new Error('Could not find Playwright Chromium or local Google Chrome.');
  }
}

async function runAuditHelpers(page) {
  await page.evaluate(() => {
    const parseColor = (str) => {
      if (!str) return null;
      const srgb = str.match(/color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)/i);
      if (srgb) {
        return {
          r: Math.max(0, Math.min(255, Number(srgb[1]) * 255)),
          g: Math.max(0, Math.min(255, Number(srgb[2]) * 255)),
          b: Math.max(0, Math.min(255, Number(srgb[3]) * 255)),
          a: srgb[4] === undefined ? 1 : Number(srgb[4]),
        };
      }
      const m = str.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/i);
      if (!m) return null;
      return {
        r: Number(m[1]),
        g: Number(m[2]),
        b: Number(m[3]),
        a: m[4] === undefined ? 1 : Number(m[4]),
      };
    };
    const composite = (fg, bg) => {
      const a = fg.a + bg.a * (1 - fg.a);
      if (a <= 0) return { r: 0, g: 0, b: 0, a: 0 };
      return {
        r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
        g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
        b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
        a,
      };
    };
    const lum = (c) => {
      const ch = [c.r, c.g, c.b].map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    };
    const contrast = (c1, c2) => {
      const l1 = lum(c1);
      const l2 = lum(c2);
      const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
      return (hi + 0.05) / (lo + 0.05);
    };
    const parentInTree = (el) => {
      if (!el) return null;
      if (el.parentElement) return el.parentElement;
      const root = el.getRootNode?.();
      return root && root.host ? root.host : null;
    };
    const resolveBg = (el) => {
      const layers = [];
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const c = parseColor(getComputedStyle(cur).backgroundColor);
        if (c && c.a > 0.001) {
          layers.push(c);
          if (c.a >= 0.999) break;
        }
        cur = parentInTree(cur);
      }
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      let base = isDark ? { r: 23, g: 23, b: 23, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
      for (let i = layers.length - 1; i >= 0; i -= 1) {
        base = composite(layers[i], base);
      }
      return base;
    };
    const resolveTextColor = (el) => {
      const fg = parseColor(getComputedStyle(el).color) || { r: 0, g: 0, b: 0, a: 1 };
      const bg = resolveBg(el);
      return { fg: composite(fg, bg), bg };
    };
    const getInnerBtn = (el) => el?.shadowRoot?.querySelector('button') || el;
    window.__dsAudit = { parseColor, composite, lum, contrast, resolveBg, resolveTextColor, getInnerBtn };
  });
}

async function auditTheme(browser, baseUrl, theme) {
  const failures = [];
  let checks = 0;
  const check = (cond, selector, actual, expected) => {
    checks += 1;
    if (!cond) failures.push({ theme, selector, actual, expected });
  };

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });

  try {
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.evaluate((t) => {
      document.documentElement.setAttribute('data-theme', t);
    }, theme);
    await page.waitForTimeout(250);
    await runAuditHelpers(page);

    // 1. Home queue checks
    const homeStats = await page.evaluate(() => {
      const { contrast, resolveTextColor, getInnerBtn } = window.__dsAudit;
      const cell = document.querySelector('#view-cases table tbody td');
      const cellWeight = cell ? getComputedStyle(cell).fontWeight : null;
      const cellContrast = cell ? (() => {
        const { fg, bg } = resolveTextColor(cell);
        return Number(contrast(fg, bg).toFixed(2));
      })() : null;

      const primaryBtn = document.querySelector('#view-cases ds-button[variant="primary"]');
      const btnEl = primaryBtn ? getInnerBtn(primaryBtn) : null;
      const btnRect = btnEl ? btnEl.getBoundingClientRect() : null;
      const btnContrast = btnEl ? (() => {
        const { fg, bg } = resolveTextColor(btnEl);
        return Number(contrast(fg, bg).toFixed(2));
      })() : null;
      return {
        cellWeight,
        cellContrast,
        primaryBtnH: btnRect ? Math.round(btnRect.height * 10) / 10 : null,
        primaryBtnContrast: btnContrast,
      };
    });

    if (homeStats.cellWeight !== null) {
      check(homeStats.cellWeight === '400', '#view-cases td font-weight', homeStats.cellWeight, '400');
      check(homeStats.cellContrast >= 4.5, '#view-cases td contrast', homeStats.cellContrast, '>= 4.5');
    }
    if (homeStats.primaryBtnH !== null) {
      check(Math.abs(homeStats.primaryBtnH - 32) <= 1, '#view-cases primary btn height', `${homeStats.primaryBtnH}px`, '32px ±1');
      check(homeStats.primaryBtnContrast >= 4.5, '#view-cases primary btn contrast', homeStats.primaryBtnContrast, '>= 4.5');
    }

    // Sample empty controls on the toolbar, modal and nested statement surfaces.
    const checkPlaceholder = async (selector) => {
      const scores = await page.locator(selector).first().evaluate(async (host) => {
        const { parseColor, composite, contrast, resolveBg } = window.__dsAudit;
        const text = host.shadowRoot.querySelector('input, textarea, .value-text[data-placeholder="true"]');
        if (!text || !text.matches(':placeholder-shown, [data-placeholder="true"]')) {
          throw new Error('Expected an empty field with a visible placeholder');
        }
        const control = text.closest('.control, .trigger, textarea');
        const sample = async () => {
          await host.updateComplete;
          // Force style resolution before collecting background transitions.
          void getComputedStyle(control).backgroundColor;
          await Promise.allSettled(control.getAnimations().map((a) => a.finished));
          const style = getComputedStyle(text, text.matches('input, textarea') ? '::placeholder' : null);
          const fg = parseColor(style.color);
          fg.a *= Number(style.opacity);
          const bg = resolveBg(text);
          return contrast(composite(fg, bg), bg);
        };
        const rest = await sample();
        host.invalid = true;
        const invalid = await sample();
        host.invalid = false;
        return { rest, invalid };
      });
      for (const [state, score] of Object.entries(scores)) {
        check(score >= 4.5, selector + ' placeholder ' + state, score.toFixed(3), '>= 4.5');
      }
    };
    await checkPlaceholder('[data-case-state-filter]');
    await page.locator('[data-action="create-case"]').first().click();
    await page.locator('[data-ux-cc-add-stmt]').first().click();
    await checkPlaceholder('#ux-cc-customer');
    await checkPlaceholder('[data-ux-stmt-body]');
    await page.locator('#modal-create-case [data-ux-dialog-close]').first().click();

    // 2. Open CASE-2026-0142 workbench
    await page.locator('[data-case-id="CASE-2026-0142"]').first().click();
    await page.waitForTimeout(300);

    const headerStats = await page.evaluate(() => {
      const { getInnerBtn } = window.__dsAudit;
      const versionChip = document.querySelector('[data-ux-version-chip]');
      const histBtn = document.querySelector('[data-action="detail-history"]');
      const askBtn = document.querySelector('[data-action="toggle-agent-panel"]');
      const getH = (el) => (el ? Math.round(getInnerBtn(el).getBoundingClientRect().height * 10) / 10 : null);
      return {
        versionChipH: getH(versionChip),
        histBtnH: getH(histBtn),
        askBtnH: getH(askBtn),
      };
    });
    if (headerStats.versionChipH !== null) {
      check(headerStats.versionChipH >= 31, '[data-ux-version-chip] height', `${headerStats.versionChipH}px`, '>= 31px');
    }
    if (headerStats.histBtnH !== null) {
      check(Math.abs(headerStats.histBtnH - 32) <= 1, '[data-action="detail-history"] height', `${headerStats.histBtnH}px`, '32px ±1');
    }
    if (headerStats.askBtnH !== null) {
      check(headerStats.askBtnH >= 31, 'header Ask AI btn height', `${headerStats.askBtnH}px`, '>= 31px');
    }

    // 3. Open Versions dock & audit Graph + List + Delete modal
    await page.locator('[data-ux-version-chip]').click();
    await page.waitForTimeout(250);

    const dockStats = await page.evaluate(() => {
      const { contrast, lum, resolveBg, resolveTextColor, getInnerBtn } = window.__dsAudit;
      const dock = document.querySelector('[data-ux-case-history-dock]');
      const body = dock?.querySelector('.ux-ch-dock__body');
      const card = dock?.querySelector('[data-ux-ch-card="draft-1"]');
      const badge = card?.querySelector('ds-badge');
      const seg = dock?.querySelector('[data-ux-ch-vmode]');
      const segButtons = seg?.shadowRoot ? [...seg.shadowRoot.querySelectorAll('button')].map((b) => b.textContent.trim()) : [];
      if (!dock || !card) return { missing: true };

      const dockBg = resolveBg(dock);
      const cardBg = resolveBg(card);
      const cardDockContrast = Number(contrast(cardBg, dockBg).toFixed(2));
      const cardDockDeltaL = Number(Math.abs(lum(cardBg) - lum(dockBg)).toFixed(4));

      const badgeSpan = badge?.shadowRoot?.querySelector('span') || badge;
      const badgeRect = badgeSpan ? badgeSpan.getBoundingClientRect() : null;
      const badgeWeight = badgeSpan ? getComputedStyle(badgeSpan).fontWeight : null;
      const badgeContrast = badgeSpan ? (() => {
        const { fg, bg } = resolveTextColor(badgeSpan);
        return Number(contrast(fg, bg).toFixed(2));
      })() : null;

      const bodyRect = body ? body.getBoundingClientRect() : null;
      const cardRect = card.getBoundingClientRect();
      const cardClippedRightOrBottom = bodyRect
        ? cardRect.bottom > bodyRect.bottom + 2 && body.scrollHeight <= body.clientHeight + 2
        : false;

      const delBtn = card.querySelector('[data-ux-ch-del-draft]');
      const delBtnH = delBtn ? Math.round(getInnerBtn(delBtn).getBoundingClientRect().height * 10) / 10 : null;

      return {
        missing: false,
        segButtons,
        cardDockContrast,
        cardDockDeltaL,
        badgeH: badgeRect ? Math.round(badgeRect.height * 10) / 10 : null,
        badgeWeight,
        badgeContrast,
        cardClippedRightOrBottom,
        delBtnH,
      };
    });

    check(!dockStats.missing, '[data-ux-case-history-dock]', dockStats.missing ? 'missing' : 'present', 'present');
    if (!dockStats.missing) {
      check(
        dockStats.segButtons.includes('Graph') && dockStats.segButtons.includes('List'),
        '[data-ux-ch-vmode] modes',
        dockStats.segButtons.join('/'),
        'Graph/List'
      );
      check(
        dockStats.cardDockContrast >= 1.05 || dockStats.cardDockDeltaL >= 0.008,
        '.ux-ch-card vs dock separation',
        `ratio=${dockStats.cardDockContrast} ΔL=${dockStats.cardDockDeltaL}`,
        'ratio>=1.05 or ΔL>=0.008'
      );
      if (dockStats.badgeH !== null) {
        check(dockStats.badgeH >= 21, '.ux-ch-card ds-badge height', `${dockStats.badgeH}px`, '>= 21px');
        check(dockStats.badgeWeight === '400', '.ux-ch-card ds-badge font-weight', dockStats.badgeWeight, '400');
        check(dockStats.badgeContrast >= 3.5, '.ux-ch-card ds-badge contrast', dockStats.badgeContrast, '>= 3.5');
      }
      if (dockStats.delBtnH !== null) {
        check(Math.abs(dockStats.delBtnH - 32) <= 1, '[data-ux-ch-del-draft] height', `${dockStats.delBtnH}px`, '32px ±1');
      }
      check(!dockStats.cardClippedRightOrBottom, '.ux-ch-card clipping', String(dockStats.cardClippedRightOrBottom), 'false');
    }

    // 4. Delete confirmation modal audit
    await page.locator('[data-ux-ch-del-draft="draft-1"]').click();
    await page.waitForTimeout(200);
    const modalStats = await page.evaluate(() => {
      const { contrast, resolveTextColor, getInnerBtn } = window.__dsAudit;
      const dlg = document.querySelector('#modal-delete-version');
      if (!dlg || !dlg.hasAttribute('open')) return { open: false };
      const cancelBtn = getInnerBtn(dlg.querySelector('[data-ux-dialog-close]'));
      const confirmBtn = getInnerBtn(dlg.querySelector('[data-ux-del-ver-confirm]'));
      const titleEl = dlg.querySelector('[data-ux-del-ver-title]');
      const btnMetrics = (el) => {
        if (!el) return null;
        const { fg, bg } = resolveTextColor(el);
        return {
          h: Math.round(el.getBoundingClientRect().height * 10) / 10,
          contrast: Number(contrast(fg, bg).toFixed(2)),
        };
      };
      const tC = titleEl ? resolveTextColor(titleEl) : null;
      return {
        open: true,
        cancel: btnMetrics(cancelBtn),
        confirm: btnMetrics(confirmBtn),
        titleContrast: tC ? Number(contrast(tC.fg, tC.bg).toFixed(2)) : null,
      };
    });

    check(modalStats.open, '#modal-delete-version open', String(modalStats.open), 'true');
    if (modalStats.open) {
      check(Math.abs(modalStats.cancel.h - 32) <= 1, '#modal-delete-version Cancel height', `${modalStats.cancel.h}px`, '32px ±1');
      check(Math.abs(modalStats.confirm.h - 32) <= 1, '#modal-delete-version Confirm height', `${modalStats.confirm.h}px`, '32px ±1');
      check(modalStats.cancel.contrast >= 4.5, '#modal-delete-version Cancel contrast', modalStats.cancel.contrast, '>= 4.5');
      check(modalStats.confirm.contrast >= 4.0, '#modal-delete-version Confirm contrast', modalStats.confirm.contrast, '>= 4.0');
      check(modalStats.titleContrast >= 4.5, '#modal-delete-version title contrast', modalStats.titleContrast, '>= 4.5');
      await page.locator('#modal-delete-version [data-ux-dialog-close]').click();
      await page.waitForTimeout(150);
    }

    check(errors.length === 0, 'console/page errors', errors.join(' | ') || 'none', 'none');
  } finally {
    await page.close();
  }

  return { checks, failures };
}

const { server, url } = await startStaticServer();
const browser = await launchBrowser();
let totalChecks = 0;
const allFailures = [];

try {
  for (const theme of ['dark', 'light']) {
    const res = await auditTheme(browser, url, theme);
    totalChecks += res.checks;
    allFailures.push(...res.failures);
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

if (allFailures.length > 0) {
  console.error(`ds:audit failed — ${allFailures.length}/${totalChecks} checks failed:`);
  for (const f of allFailures) {
    console.error(` - [${f.theme}] ${f.selector}: got ${f.actual} (expected ${f.expected})`);
  }
  process.exit(1);
}

console.log(`ds:audit ok — dark+light (${totalChecks} checks passed, 0 errors)`);
