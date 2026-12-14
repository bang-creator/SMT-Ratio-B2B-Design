const INTRO_MS = 2000;
const REVEAL_MS = 28 / 30 * 1000;

// Read a small copy of the visible camera(s), using the same crop as object-fit: cover.
const SAMPLE_W = 96;
const SAMPLE_H = 54;
const SCALE = 6;
const W = SAMPLE_W * SCALE;
const H = SAMPLE_H * SCALE;

function sampleCamera(ctx, media, x, y, w, h) {
  if (!media || (media instanceof HTMLVideoElement && media.readyState < 2)) return false;
  const mw = media.videoWidth || media.naturalWidth || media.width;
  const mh = media.videoHeight || media.naturalHeight || media.height;
  if (!mw || !mh || media.complete === false) return false;
  const scale = Math.max(w / mw, h / mh);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(media, (mw - sw) / 2, (mh - sh) / 2, sw, sh, x, y, w, h);
  return true;
}

function createSampler(stage) {
  const buffer = document.createElement('canvas');
  buffer.width = SAMPLE_W;
  buffer.height = SAMPLE_H;
  // Let the browser downscale decoded frames on the GPU before readback.
  const ctx = buffer.getContext('2d', { willReadFrequently: false });
  const tiles = [...stage.querySelectorAll('[data-cam-tile]')];
  const previous = new Float32Array(SAMPLE_W * SAMPLE_H);
  const field = new Float32Array(previous.length);
  const smooth = new Float32Array(previous.length);
  let lastSample = -Infinity;
  let lastView = '';
  let interval = 0;

  return (now) => {
    const view = stage.dataset.viewMode;
    const key = view + stage.dataset.activeCam;
    const changed = key !== lastView;
    if (!ctx || (!changed && now - lastSample < interval)) return smooth;
    lastSample = now;
    ctx.clearRect(0, 0, SAMPLE_W, SAMPLE_H);
    let ready = false;
    let moving = view === '3d';
    if (view === '3d') {
      ready = sampleCamera(ctx, stage.querySelector('[data-video-3d-media]'), 0, 0, SAMPLE_W, SAMPLE_H);
    } else {
      const grid = view === 'grid';
      const w = grid ? SAMPLE_W / 2 : SAMPLE_W;
      const h = grid ? SAMPLE_H / 2 : SAMPLE_H;
      for (const tile of tiles) {
        if (tile.dataset.missing === 'true' || (!grid && tile.dataset.active !== 'true')) continue;
        const slot = grid ? Number(tile.dataset.camTile) - 1 : 0;
        const media = tile.querySelector('video, img, canvas');
        if (media && !(media instanceof HTMLImageElement)) moving = true;
        if (sampleCamera(ctx, media, slot % 2 * w, Math.floor(slot / 2) * h, w, h)) ready = true;
      }
    }
    interval = moving || !ready ? 1000 / 24 - 1 : 250;
    if (!ready) return smooth.fill(0);
    let pixels;
    try {
      pixels = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
    } catch (error) {
      // A cross-origin source may be visible but not readable.
      if (error.name !== 'SecurityError') throw error;
      buffer.width = SAMPLE_W;
      lastView = key;
      lastSample = Infinity;
      return smooth.fill(0);
    }
    lastView = key;
    for (let i = 0, p = 0; i < field.length; i++, p += 4) {
      const luma = pixels[p + 3] ? (pixels[p] * 0.21 + pixels[p + 1] * 0.72 + pixels[p + 2] * 0.07) / 255 : 0.4;
      const motion = changed ? 0 : Math.min(0.24, Math.abs(luma - previous[i]));
      previous[i] = luma;
      field[i] = luma - 0.4 + motion;
    }
    // Smooth the brightness field in space and time to avoid shimmering edges.
    for (let i = 0; i < field.length; i++) {
      const left = i % SAMPLE_W ? i - 1 : i;
      const right = (i + 1) % SAMPLE_W ? i + 1 : i;
      const top = i >= SAMPLE_W ? i - SAMPLE_W : i;
      const bottom = i < field.length - SAMPLE_W ? i + SAMPLE_W : i;
      const local = (field[i] * 2 + field[left] + field[right] + field[top] + field[bottom]) / 6;
      smooth[i] += (local - smooth[i]) * (changed ? 1 : 0.55);
    }
    return smooth;
  };
}

// Static geometry is shared by both passes and successive cases. Only the
// small camera field and the moving wavefront change from frame to frame.
let pattern;
function buildPattern() {
  const sweep = new Float32Array(W * H);
  const reveal = new Float32Array(W * H);
  const dots = new Uint8Array(W * H);
  // One repeating 6px tile of diagonal, offset phosphor dots.
  const rgb = new Uint8Array(6 * 6 * 3);
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 6; x++) {
      for (let c = 0; c < 3; c++) {
        const stripe = Math.cos((x - y) * Math.PI / 3 + (c - 1) * 0.85);
        rgb[(y * 6 + x) * 3 + c] = 184 + 40 * stripe + 30 * Math.cos((x + y) * Math.PI / 3);
      }
    }
  }
  for (let y = 0, i = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++, i++) {
      const u = x / W;
      const dx = u - 0.47;
      const dy = v - 0.52 + 0.035 * Math.sin(u * 7);
      const wave = Math.sin(u * 12 + v * 8) + 0.45 * Math.cos(v * 23 - u * 14);
      const edge = Math.sqrt((dx * (dx < 0 ? 0.36 : 0.65)) ** 2 + (dy * (dy < 0 ? 0.46 : 0.68)) ** 2);
      const shadow = Math.exp(-((u - 0.62) ** 2 * 11 + (v - 0.86) ** 2 * 65));
      reveal[i] = edge + 0.23 * shadow + 0.018 * wave - 0.046;
      sweep[i] = u - 0.56 * (v - 0.5) + 0.022 * wave;
      const a = (x + y * 0.38) / 9;
      const b = (y - x * 0.38) / 9;
      dots[i] = 255 * Math.max(0, 1 - 55 * ((a - Math.round(a)) ** 2 + (b - Math.round(b)) ** 2));
    }
  }
  return { sweep, reveal, dots, rgb };
}

function createRenderer(canvas, stage) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const sample = createSampler(stage);
  const frame = ctx.createImageData(W, H);
  const pixels = frame.data;
  pattern ??= buildPattern();
  const { sweep, reveal, dots, rgb } = pattern;
  const row = new Float32Array(SAMPLE_W + 1);

  return (now, elapsed, opening) => {
    const field = sample(now);
    const t = elapsed / 1000;
    const center = 0.04 + t * 0.88;
    for (let y = 0, i = 0, p = 0; y < H; y++) {
      // Interpolate the tiny field, without reading back a full video frame.
      const v = y / SCALE;
      const top = Math.floor(v) * SAMPLE_W;
      const bottom = Math.min(top + SAMPLE_W, field.length - SAMPLE_W);
      for (let j = 0; j < SAMPLE_W; j++) {
        row[j] = field[top + j] + (field[bottom + j] - field[top + j]) * (v % 1);
      }
      row[SAMPLE_W] = row[SAMPLE_W - 1];
      for (let x = 0; x < W; x++, i++, p += 4) {
        const j = Math.floor(x / SCALE);
        const signal = row[j] + (row[j + 1] - row[j]) * (x % SCALE) / SCALE;
        if (opening) {
          const phase = sweep[i] - center - signal * 0.14;
          const d = phase < -0.84 ? phase + 1.68 : phase;
          const band = Math.min(1, Math.max(0, (0.42 - Math.abs(d)) * 4.2));
          const light = band * band * (3 - 2 * band) * (0.91 + signal * 0.22);
          const fringe = d * light * 100;
          const dot = ((y % 6) * 6 + x % 6) * 3;
          pixels[p] = 19 + light * rgb[dot] + fringe;
          pixels[p + 1] = 18 + light * rgb[dot + 1];
          pixels[p + 2] = 23 + light * rgb[dot + 2] - fringe;
          pixels[p + 3] = 211 - signal * 65 + light * 15;
        } else {
          const d = reveal[i] - t - signal * 0.16;
          if (d < -0.18) {
            pixels[p + 3] = 0;
            continue;
          }
          const rim = Math.max(0, 1 - Math.abs(d) / 0.024);
          const halo = Math.max(0, 1 - Math.abs(d) / 0.13);
          const sparkle = dots[i] / 255 * Math.max(0, 1 - Math.abs(d) / 0.18);
          const light = Math.min(1, rim * rim * 0.45 + halo * halo * 0.48 + sparkle * 0.85);
          const cover = Math.min(1, Math.max(0, d / 0.08));
          const alpha = light + (1 - light) * cover;
          const tint = alpha ? light / alpha : 0;
          pixels[p] = 20 + 235 * tint;
          pixels[p + 1] = 18 + 218 * tint;
          pixels[p + 2] = 23 + 190 * tint;
          pixels[p + 3] = 255 * alpha;
        }
      }
    }
    ctx.putImageData(frame, 0, 0);
  };
}

export function startStep1Transition(overlay, hud) {
  const canvas = document.createElement('canvas');
  const draw = createRenderer(canvas, overlay.parentElement);
  let frameId;
  let exit;
  let fade;

  function run(opening) {
    cancelAnimationFrame(frameId);
    fade?.cancel();
    canvas.className = opening ? 'ux-ai-stage__sweep' : 'ux-ai-stage__reveal';
    overlay.append(canvas);
    const start = performance.now() + (opening ? 0 : 200);
    const end = start + (opening ? INTRO_MS : REVEAL_MS);
    let last = -Infinity;
    const tick = (now) => {
      if (now >= end) {
        canvas.remove();
        return;
      }
      if (now - last >= 1000 / 60 - 1) {
        draw(now, now - start, opening);
        last = now;
      }
      frameId = requestAnimationFrame(tick);
    };
    tick(performance.now());
    fade = opening
      ? canvas.animate([{ opacity: 1 }, { opacity: 0 }], { delay: INTRO_MS - 250, duration: 250, fill: 'forwards' })
      : canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
    return end;
  }

  const introEnd = run(true);
  const enter = hud.animate([
    { opacity: 0, transform: 'translateY(8px) scale(0.97)' },
    { opacity: 1, transform: 'none' },
  ], { delay: INTRO_MS, duration: 340, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' });

  return {
    introEnd,
    reveal() {
      exit = hud.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' });
      overlay.dataset.revealing = 'true';
      run(false);
    },
    destroy() {
      cancelAnimationFrame(frameId);
      enter.cancel();
      fade.cancel();
      exit?.cancel();
      canvas.remove();
      delete overlay.dataset.revealing;
    },
  };
}
