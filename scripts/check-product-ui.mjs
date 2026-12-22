import fs from 'node:fs';
import path from 'node:path';

/**
 * Product-level UI guardrails for SMT Ratio (`smt-ratio-prototype.html`, `app/`).
 * Keeps `src/` 100% product-agnostic while enforcing design contract rules on the prototype.
 */
const MAX_LEGACY_SMALL_BUTTONS = 74; // Baseline ratchet: 70 prior + 4 user-approved Field report card small action buttons matching Camera clips cards.

function walkFiles(dir, extRe) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { recursive: true })) {
    const full = path.join(dir, entry);
    if (fs.statSync(full).isFile() && extRe.test(full)) out.push(full);
  }
  return out;
}

const cssFiles = walkFiles('app/styles', /\.css$/);
const jsFiles = walkFiles('app', /\.js$/);
const markupFiles = ['smt-ratio-prototype.html', ...jsFiles];

const errors = [];
let nonVideoSmallButtons = 0;
let videoSmallButtons = 0;

for (const file of cssFiles) {
  const source = fs.readFileSync(file, 'utf8');
  if (/#[0-9a-fA-F]{3,8}\b/.test(source) || /\brgba?\(/.test(source) || /\boklch\(/.test(source)) {
    errors.push(`${file}: color literal found (use token variables from tokens/)`);
  }
}

for (const file of markupFiles) {
  const source = fs.readFileSync(file, 'utf8');

  if (/\brgba?\(/.test(source) || /\boklch\(/.test(source)) {
    errors.push(`${file}: rgb()/oklch() literal found (use token variables)`);
  }

  if (/\bstyle\s*=\s*["']/.test(source)) {
    errors.push(`${file}: inline style="..." attribute found (use classes or element.style.setProperty)`);
  }

  if (/\bClaim\b/.test(source)) {
    errors.push(`${file}: forbidden word "Claim" found in product UI (use "Case" / "Accident case")`);
  }

  for (const m of source.matchAll(/<ds-badge\b[^>]*>/g)) {
    if (/\bsize=["'](sm|xs)["']/.test(m[0])) {
      errors.push(`${file}: compact <ds-badge size="sm|xs"> found (use default 22px badge)`);
    }
  }

  for (const m of source.matchAll(/<ds-button\b[^>]*>/g)) {
    const tag = m[0];
    if (/\bsize=["'](sm|xs)["']/.test(tag)) {
      if (/data-action=["']video-/.test(tag)) videoSmallButtons += 1;
      else nonVideoSmallButtons += 1;
    }
  }
}

if (nonVideoSmallButtons > MAX_LEGACY_SMALL_BUTTONS) {
  errors.push(
    `small <ds-button size="sm|xs"> count (${nonVideoSmallButtons}) exceeds budget (${MAX_LEGACY_SMALL_BUTTONS}); use default 32px buttons`
  );
}

if (errors.length > 0) {
  console.error('product-ui:failed');
  for (const err of errors) console.error(` - ${err}`);
  process.exit(1);
}

console.log(
  `product-ui:ok (small-btn budget: ${nonVideoSmallButtons}/${MAX_LEGACY_SMALL_BUTTONS}, video-exempt: ${videoSmallButtons}, small-badge: 0, inline-style: 0)`
);
