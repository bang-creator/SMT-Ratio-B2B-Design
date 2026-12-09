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

// 1. Strict 0-leak tolerance on Web Components source (src/ in P1+)
for (const file of walk('src', /\.(ts|js|mjs)$/)) {
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(/(?:document|window)\.addEventListener\s*\(([\s\S]{0,200}?)\)/g)) {
    const snippet = m[0];
    if (!/\bsignal\b/.test(snippet) && !/(?:document|window)\.removeEventListener/.test(src)) {
      errors.push(`${file}: global listener "${snippet.slice(0, 60)}..." must pass AbortSignal or pair with removeEventListener`);
    }
  }
  if (/new\s+(?:Resize|Mutation|Intersection)Observer\s*\(/.test(src) && !/\.disconnect\s*\(/.test(src)) {
    errors.push(`${file}: Observer created without .disconnect() cleanup`);
  }
}

// 2. Ratchet guard on legacy vanilla/design-system.js so leaks cannot grow before P1 replaces mount()
if (fs.existsSync('vanilla/design-system.js')) {
  const legacy = fs.readFileSync('vanilla/design-system.js', 'utf8');
  const docWinListeners = (legacy.match(/(?:document|window)\.addEventListener\(/g) || []).length;
  const observers = (legacy.match(/new\s+(?:Resize|Mutation|Intersection)Observer\(/g) || []).length;
  const MAX_LEGACY_DOC_LISTENERS = 2;
  const MAX_LEGACY_OBSERVERS = 2;
  if (docWinListeners > MAX_LEGACY_DOC_LISTENERS) {
    errors.push(`vanilla/design-system.js: document/window addEventListener count (${docWinListeners}) exceeds baseline (${MAX_LEGACY_DOC_LISTENERS}); use AbortController`);
  }
  if (observers > MAX_LEGACY_OBSERVERS) {
    errors.push(`vanilla/design-system.js: Observer count (${observers}) exceeds baseline (${MAX_LEGACY_OBSERVERS}); ensure .disconnect()`);
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('lifecycle:ok');
