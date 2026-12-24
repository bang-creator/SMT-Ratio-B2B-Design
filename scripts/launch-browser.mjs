import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

export async function launchBrowser() {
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
