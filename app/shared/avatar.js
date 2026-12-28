// Fixed monograms for the prototype. Only numeric glyph references enter the SVG.
export function avatarSrc(name) {
  const initial = name.trim().toUpperCase().codePointAt(0) || 63;
  const glyph = name === 'AI' ? 'AI' : `&#${initial};`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="12" fill="white"/>
    <text x="12" y="16.3" text-anchor="middle" font-family="Arial,sans-serif" font-size="12" fill="black">${glyph}</text>
  </svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
