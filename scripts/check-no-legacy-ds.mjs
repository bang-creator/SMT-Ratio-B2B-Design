import fs from 'node:fs';

const errors = [];

if (fs.existsSync('vanilla/design-system.js')) {
  errors.push('vanilla/design-system.js must remain deleted (replaced by Web Components)');
}
if (fs.existsSync('vanilla')) {
  errors.push('vanilla/ directory must remain removed (migrated to src/styles/shell.css & dist/ds-shell.css)');
}
if (fs.existsSync('smt-ratio-analysing.js')) {
  errors.push('smt-ratio-analysing.js orphan file must remain deleted');
}
if (fs.existsSync('smt-ratio-analysing.css')) {
  errors.push('smt-ratio-analysing.css must remain moved to app/styles/analysing.css');
}
if (fs.existsSync('smt-ratio-workflows.css')) {
  errors.push('smt-ratio-workflows.css must remain split under app/styles/');
}
if (fs.existsSync('smt-ratio-workflows.js')) {
  errors.push('smt-ratio-workflows.js must remain split under app/');
}

const REFERENCE_FILES = [
  'smt-ratio-prototype.html',
  'package.json',
  '.github/workflows/deploy-pages.yml',
];

for (const file of REFERENCE_FILES) {
  if (!fs.existsSync(file)) continue;
  const source = fs.readFileSync(file, 'utf8');
  if (/vanilla\/design-system\.js/.test(source)) {
    errors.push(`${file}: legacy vanilla/design-system.js reference must be removed`);
  }
}

const LEGACY_CSS_AND_DOM_PATTERNS = [
  { label: 'retired data-ds-search-dialog attribute', re: /\bdata-ds-search-dialog\b/ },
  { label: 'retired data-ds-dialog-close attribute', re: /\bdata-ds-dialog-close\b/ },
  { label: 'retired .ds-dialog* legacy class', re: /(?:class=["'][^"']*\bds-dialog\b|\bds-dialog__(?:backdrop|header|body|footer|close|title|description|counter|hint)\b|(?:^|[^a-zA-Z0-9_<-])\.ds-dialog(?:__[a-z-]+|--[a-z-]+)?(?![a-zA-Z0-9_-]))/m },
  { label: 'retired .ds-drawer* legacy class', re: /(?:class=["'][^"']*\bds-drawer\b|\bds-drawer__backdrop\b|(?:^|[^a-zA-Z0-9_<-])\.ds-drawer(?:__[a-z-]+|--[a-z-]+)?(?![a-zA-Z0-9_-]))/m },
  { label: 'retired .ds-toast* legacy class', re: /(?:class=["'][^"']*\bds-toast(?!-region)\b|\bds-toast__(?:icon|content|close)\b|(?:^|[^a-zA-Z0-9_<-])\.ds-toast(?:__[a-z-]+|--[a-z-]+)?(?!-region|[a-zA-Z0-9_-]))/m },
  { label: 'retired .ds-button* legacy class', re: /(?:class=["'][^"']*\bds-button\b|\bds-button__(?:icon|spinner)\b|(?:^|[^a-zA-Z0-9_<-])\.ds-button(?:__[a-z-]+|--[a-z-]+)?(?![a-zA-Z0-9_-]))/m },
  { label: 'retired .ds-cmd-palette* legacy class', re: /\bds-cmd-palette(?:-[a-z-]+)?\b/ },
  { label: 'retired mountDs adapter bridge', re: /\bmountDs\b/ },
];

import path from 'node:path';

function walkDir(dir, extRe) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { recursive: true })) {
    const full = path.join(dir, entry);
    if (fs.statSync(full).isFile() && extRe.test(full)) out.push(full);
  }
  return out;
}

const PRODUCT_AND_VANILLA_FILES = [
  'smt-ratio-prototype.html',
  'src/styles/shell.css',
  ...walkDir('app/styles', /\.css$/),
  ...walkDir('app', /\.js$/),
];

for (const file of PRODUCT_AND_VANILLA_FILES) {
  if (!fs.existsSync(file)) continue;
  const source = fs.readFileSync(file, 'utf8');
  for (const { label, re } of LEGACY_CSS_AND_DOM_PATTERNS) {
    if (re.test(source)) {
      errors.push(`${file}: found ${label}`);
    }
  }
}

for (const file of ['smt-ratio-prototype.html', ...walkDir('app', /\.js$/)]) {
  if (!fs.existsSync(file)) continue;
  const source = fs.readFileSync(file, 'utf8');
  if (/<input\b[^>]*type=["']text["']/i.test(source)) {
    errors.push(`${file}: found raw <input type="text"> (use <ds-input>)`);
  }
  if (/<select\b/i.test(source)) {
    errors.push(`${file}: found raw <select> (use <ds-select>)`);
  }
}

if (errors.length > 0) {
  console.error('no-legacy-ds:failed');
  for (const err of errors) console.error(` - ${err}`);
  process.exit(1);
}

console.log('no-legacy-ds:ok');
