import fs from 'node:fs';
import path from 'node:path';

const errors = [];

function walkFiles(dir, filter) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { recursive: true })) {
    const full = path.join(dir, entry);
    if (fs.statSync(full).isFile() && filter(full)) out.push(full);
  }
  return out;
}

const baseCss = fs.readFileSync('vanilla/base.css', 'utf8');
const HARDCODED_SVG_COLORS = /\b(?:fill|stroke)\s*=\s*["']\s*(?:white|black|#[0-9a-fA-F]{3,8})\s*["']/i;

// 1. Keep vanilla/ core free of ad-hoc product prefixes and SMT Ratio product logic
for (const file of walkFiles('vanilla', (f) => /\.(js|html|css)$/.test(f))) {
  if (file.endsWith('/design-system.css') || file.endsWith('\\design-system.css')) continue;
  const source = fs.readFileSync(file, 'utf8');
  if (/\bds-smt-[a-zA-Z0-9_-]*/.test(source)) {
    errors.push(`${file}: forbidden ad-hoc prefix "ds-smt-*"`);
  }
  if (/\bds-analysing[a-zA-Z0-9_-]*/.test(source)) {
    errors.push(`${file}: forbidden ad-hoc class "ds-analysing*"`);
  }
  if (/(?:smt[-_ ]?ratio|ds-tool-run)/i.test(source)) {
    errors.push(`${file}: product-specific SMT Ratio / tool-run code must stay outside vanilla/ core`);
  }
}

// 2. Verify SVG assets in assets/ use theme-aware colors (no hardcoded white/black/hex)
for (const svgFile of walkFiles('assets', (f) => f.endsWith('.svg'))) {
  const source = fs.readFileSync(svgFile, 'utf8');
  if (HARDCODED_SVG_COLORS.test(source)) {
    errors.push(`${svgFile}: hardcoded SVG fill/stroke color detected; use currentColor`);
  }
}

// 3. Sidebar CSS Ground-Truth Contract in vanilla/base.css
const sidebarRuleCount = (baseCss.match(/^\.ds-sidebar\s*\{/gm) || []).length;
if (sidebarRuleCount !== 1 || /\/\*\s*SMT Ratio application shell\s*\*\//.test(baseCss)) {
  errors.push(`vanilla/base.css: expected exactly 1 canonical .ds-sidebar rule without duplicate override blocks (found ${sidebarRuleCount})`);
}
if (!/^\.ds-sidebar\s*\{[^}]*color\s*:\s*var\(--color-semantic-text-sidebar\)/m.test(baseCss)) {
  errors.push('vanilla/base.css: .ds-sidebar must use color:var(--color-semantic-text-sidebar)');
}
if (!/^\.ds-sidebar__collapse\s*\{[^}]*color\s*:\s*var\(--color-semantic-text-sidebar-secondary\)/m.test(baseCss)) {
  errors.push('vanilla/base.css: .ds-sidebar__collapse must use color:var(--color-semantic-text-sidebar-secondary)');
}
if (/\.ds-nav__item\s+svg\s*\{[^}]*(?:fill\s*:\s*none|stroke\s*:\s*currentColor)/i.test(baseCss)) {
  errors.push('vanilla/base.css: .ds-nav__item svg must not force fill:none or stroke:currentColor');
}
if (!/^\.ds-avatar\s*\{[^}]*width\s*:\s*24px\s*;\s*height\s*:\s*24px/m.test(baseCss)) {
  errors.push('vanilla/base.css: .ds-avatar must enforce 24x24px platform dimensions');
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('ui-contract:ok');
