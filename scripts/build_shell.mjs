import fs from 'node:fs';

const stripImports = (source) =>
  source.replace(/^@import[^;]+;\s*$/gm, '').replace(/^@source[^;]+;?\s*$/gm, '').trim();

const tokens = [
  fs.readFileSync('tokens/tokens.css', 'utf8'),
  fs.readFileSync('tokens/tokens.dark.css', 'utf8'),
].join('\n');

const shell = stripImports(fs.readFileSync('src/styles/shell.css', 'utf8'));

fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/ds-shell.css', `${tokens}\n\n${shell}\n`);
console.log('shell:css ok');
