import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const MAX_GZIP_BYTES = 6144; // 6 KB gzip budget per component chunk
const MAX_STANDALONE_GZIP_BYTES = 38912; // 38 KB gzip budget for self-contained browser bundle

function walkJs(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { recursive: true })) {
    const full = path.join(dir, entry);
    if (fs.statSync(full).isFile() && full.endsWith('.js')) out.push(full);
  }
  return out.sort();
}

const files = [...walkJs('dist/components'), ...walkJs('dist/primitives'), ...walkJs('dist/icons')];
if (!files.length) {
  console.error('No built component JS chunks found in dist/. Run npm run build:wc first.');
  process.exit(1);
}

const errors = [];
for (const file of files) {
  const buf = fs.readFileSync(file);
  const gz = zlib.gzipSync(buf, { level: 9 }).length;
  console.log(`  ${file.padEnd(46)} raw=${String(buf.length).padStart(5)} B  gzip=${String(gz).padStart(5)} B`);
  if (gz > MAX_GZIP_BYTES) {
    errors.push(`${file}: gzipped size ${gz} B exceeds ${MAX_GZIP_BYTES} B budget`);
  }
}

const standalone = 'dist/wc-standalone.js';
if (!fs.existsSync(standalone)) {
  errors.push(`${standalone}: missing standalone browser bundle`);
} else {
  const buf = fs.readFileSync(standalone);
  const gz = zlib.gzipSync(buf, { level: 9 }).length;
  console.log(`  ${standalone.padEnd(46)} raw=${String(buf.length).padStart(5)} B  gzip=${String(gz).padStart(5)} B`);
  if (gz > MAX_STANDALONE_GZIP_BYTES) {
    errors.push(`${standalone}: gzipped size ${gz} B exceeds ${MAX_STANDALONE_GZIP_BYTES} B budget`);
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('bundle-size:ok');
