import fs from 'node:fs';
import path from 'node:path';

const errors = [];

function walk(dir, extRe) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { recursive: true })) {
    const full = path.join(dir, entry);
    if (fs.statSync(full).isFile() && extRe.test(full)) out.push(full);
  }
  return out;
}

const BLOAT_CLASS_RE = /\.(?:ds-story[a-z0-9_-]*|ds-vanilla-demo|ds-tooltip-(?:demo|placement)[a-z0-9_-]*|ds-popover-placements[a-z0-9_-]*|ds-[wh]-\d+)\b/;
const COLOR_LITERAL_RE = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\boklch\(/;

function checkCssFile(file, source, { strictImportant }) {
  if (COLOR_LITERAL_RE.test(source)) {
    errors.push(`${file}: hardcoded color literal detected (use var(--color-*))`);
  }
  if (/style\s*=/.test(source)) {
    errors.push(`${file}: inline style= detected`);
  }
  const bloat = source.match(BLOAT_CLASS_RE);
  if (bloat) {
    errors.push(`${file}: demo/story/utility bloat class "${bloat[0]}" must not exist in DS CSS`);
  }
  for (const m of source.matchAll(/z-index\s*:\s*(\d+)\s*;/g)) {
    if (Number(m[1]) >= 20) {
      errors.push(`${file}: hardcoded z-index "${m[1]}" >= 20 detected (use var(--z-*))`);
    }
  }
  if (strictImportant) {
    const cleaned = source
      .replace(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\n\}/g, '')
      .replace(/^\[data-reduced-motion="true"\].*$/gm, '')
      .replace(/\[hidden\]\s*\{[^}]*\}/g, '');
    if (/!important/.test(cleaned)) {
      errors.push(`${file}: !important is forbidden outside [hidden] and prefers-reduced-motion`);
    }
  }
}

// 1. Guard src/styles/shell.css with ratchet on legacy !important baseline
if (fs.existsSync('src/styles/shell.css')) {
  const shellCss = fs.readFileSync('src/styles/shell.css', 'utf8');
  checkCssFile('src/styles/shell.css', shellCss, { strictImportant: false });
  const importantCount = (shellCss.match(/!important/g) || []).length;
  const MAX_LEGACY_IMPORTANT = 5;
  if (importantCount > MAX_LEGACY_IMPORTANT) {
    errors.push(`src/styles/shell.css: !important count (${importantCount}) exceeds P0 baseline (${MAX_LEGACY_IMPORTANT})`);
  }
}

// 2. Strict guard on Web Components source (src/)
for (const file of walk('src', /\.(css|ts|js)$/)) {
  if (file === 'src/styles/shell.css' || file.endsWith('\\styles\\shell.css')) continue;
  const src = fs.readFileSync(file, 'utf8');
  if (file.endsWith('.css')) {
    checkCssFile(file, src, { strictImportant: true });
  } else {
    if (/style\s*=/.test(src)) {
      errors.push(`${file}: inline style= attribute detected`);
    }
    if (COLOR_LITERAL_RE.test(src)) {
      errors.push(`${file}: hardcoded color literal detected`);
    }
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('css-hygiene:ok');
