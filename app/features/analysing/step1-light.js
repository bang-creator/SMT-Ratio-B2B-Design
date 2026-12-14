// Times (in 60 Hz ticks) at which each edge of the reflection crosses
// control points on the glass. The wave curls back along the lower rim.
// Interpolating in space keeps the light continuous at any refresh rate.
const lead = [
  [18,19,29,39,44,48,54,62,71,76,81],
  [13,14,23,30,34,38,47,56,66,73,79],
  [12,12,13,16,23,31,41,50,58,62,70],
  [ 8, 6, 7,12,20,27,33,41,51,57,65],
  [ 4, 1, 3,10,18,24,26,31,44,53,63],
  [ 1,-4,-2, 3,10,17,19,24,34,43,59],
  [-2,-8,-7,-1, 2, 7,10,17,25,34,53],
  [-4,-13,-12,-6,-1,0,5,13,20,31,50],
  [-9,-19,-19,-13,-8,-6,0,7,14,28,50],
  [-11,-22,-23,-18,-12,-8,-2,6,14,23,47],
  [-7,-11,-6,0,7,16,25,31,38,44,51],
];
const trail = [
  [58,60,69,76,79,81,84,86,87,87,88],
  [57,53,61,67,70,73,78,83,85,86,87],
  [54,49,50,53,59,67,74,79,82,85,86],
  [51,43,43,49,56,63,68,73,79,83,86],
  [46,36,40,47,54,60,62,67,75,81,86],
  [40,30,34,40,46,53,55,60,69,76,86],
  [38,25,28,34,39,43,47,53,62,70,84],
  [35,20,23,29,34,35,41,49,56,69,83],
  [31,15,16,22,27,29,35,43,50,66,82],
  [24,8,12,17,23,27,33,42,51,60,80],
  [23,24,30,36,42,52,61,68,72,76,82],
];

function cubic(line, x) {
  const i = Math.floor(x);
  const t = x - i;
  const a = line[Math.max(0, i - 1)];
  const b = line[i];
  const c = line[Math.min(10, i + 1)];
  const d = line[Math.min(10, i + 2)];
  return b + 0.5 * t * (c - a + t * (2*a - 5*b + 4*c - d + t * (3*(b-c) + d-a)));
}

function surface(grid, w, h) {
  const times = new Float32Array(w * h);
  for (let x = 0; x < w; x++) {
    const column = grid.map((line) => cubic(line, 10 * x / w));
    for (let y = 0; y < h; y++) times[y*w + x] = cubic(column, 10 * y / h);
  }
  return times;
}

export function buildLight(w, h) {
  const leadTime = surface(lead, w, h);
  const trailTime = surface(trail, w, h);
  const returnTime = new Float32Array(w * h);
  const reveal = new Float32Array(w * h);
  const dots = new Uint8Array(w * h);
  const phosphor = new Uint8Array(w * h * 3);
  for (let y = 0, i = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++, i++) {
      const u = x / w;
      const side = Math.min(u, 1 - u);
      const end = Math.min(v, 1 - v);
      const bendX = Math.exp(-side * 22);
      const bendY = Math.exp(-end * 22);
      returnTime[i] = 89 + 62*u + 60*(1-v) - 17*end
        - 52*(1-v)*Math.exp(-u*11) - (v < 0.5 ? 35 : 12)*bendY*(1-Math.exp(-u*15));
      // Three offset, oblique dot lattices refract at the perimeter.
      const px = x + 32 * (u - 0.5) * bendX;
      const py = y + 32 * (v - 0.5) * bendY;
      const a = (px - py) * 0.83;
      const b = (px + 3*py) * 0.415;
      for (let c = 0; c < 3; c++) {
        const shift = (c - 1) * 0.94;
        phosphor[i*3+c] = 156 + 36*Math.cos(a+shift) + 27*Math.cos(b+shift) + 31*Math.cos(a+b-shift);
      }

      // Start on a thin highlight, open towards the left, then clear the
      // right side and the narrow pool of shadow along the bottom.
      const dx = u - 0.43;
      const dy = v - 0.59 + 0.32 * dx * dx;
      const horizon = Math.sqrt((dx * (dx < 0 ? 0.38 : 0.65)) ** 2 + (dy * 0.98) ** 2);
      const flank = Math.sqrt(((u - 0.18) * 0.59) ** 2 + ((v - 0.38) * 0.36) ** 2);
      const shadow = Math.exp(-((u - 0.63) ** 2 * 10 + (v - 0.86) ** 2 * 95));
      const glint = Math.exp(-((u - 0.3) ** 2 * 22 + (v - 0.44) ** 2 * 88));
      reveal[i] = Math.min(horizon, 0.073 + flank * 0.69) + 0.22 * shadow
        - 0.046 * glint + 0.012 * Math.sin(u*13 + v*9);
      const du = (x + y * 0.38) / 10;
      const dv = (y - x * 0.38) / 10;
      dots[i] = 255 * Math.max(0, 1 - 61 * ((du - Math.round(du)) ** 2 + (dv - Math.round(dv)) ** 2));
    }
  }
  return { leadTime, trailTime, returnTime, reveal, dots, phosphor };
}
