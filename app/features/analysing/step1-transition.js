import { buildLight } from './step1-light.js';
import { scanDemo } from './step1-media.js';

const INTRO_MS = 2000;
const REVEAL_MS = 28 / 30 * 1000;

// Read a small copy of the visible camera(s), using the same crop as object-fit: cover.
const SAMPLE_W = 128;
const SAMPLE_H = 72;
const SCALE = 5;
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
  const blur = new Float32Array(previous.length);
  let lastSample = -Infinity;
  let lastRead = -Infinity;
  let stillFrame = null;
  let stillTime = -1;
  let lastView = '';
  let interval = 0;

  return (now, opening) => {
    const view = stage.dataset.viewMode;
    const key = view + stage.dataset.activeCam + opening;
    const changed = key !== lastView;
    if (!ctx || (!changed && now - lastSample < interval)) return smooth;
    lastSample = now;
    const paused = view === 'single' && tiles.find((tile) => tile.dataset.active === 'true')?.querySelector('video');
    if (!changed && paused && paused === stillFrame && paused.paused && stillTime === paused.currentTime) {
      return smooth;
    }
    stillFrame = null;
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
        if (media && !(media instanceof HTMLImageElement) && !media.paused) moving = true;
        if (sampleCamera(ctx, media, slot % 2 * w, Math.floor(slot / 2) * h, w, h)) ready = true;
      }
    }
    interval = moving || !ready || opening ? 1000 / 24 - 1 : 250;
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
    if (paused?.paused && !paused.seeking && paused.readyState >= 2) {
      stillFrame = paused;
      stillTime = paused.currentTime;
    }
    const first = changed || now - lastRead > 500;
    lastRead = now;
    lastView = key;
    for (let i = 0, p = 0; i < field.length; i++, p += 4) {
      const luma = pixels[p + 3] ? (pixels[p] * 0.21 + pixels[p + 1] * 0.72 + pixels[p + 2] * 0.07) / 255 : 0.4;
      const motion = first ? 0 : Math.min(0.24, Math.abs(luma - previous[i]));
      previous[i] = luma;
      const peak = Math.max(pixels[p], pixels[p + 1], pixels[p + 2]);
      const saturation = 1 - Math.min(pixels[p], pixels[p + 1], pixels[p + 2]) / Math.max(peak, 40);
      // A colourful foreground subject can be darker than the sky behind it.
      const subject = ease((saturation - 0.34) * 2.2);
      field[i] = opening ? luma - 0.4 + motion : (luma - 0.45) * 0.52 + subject * 0.8 + motion;
    }
    // Suppress fine texture so the rim follows broad contours.
    for (let pass = 0; pass < (opening ? 1 : 3); pass++) {
      for (let i = 0; i < field.length; i++) {
        const left = i % SAMPLE_W > 1 ? i - 2 : i;
        const right = i % SAMPLE_W < SAMPLE_W - 2 ? i + 2 : i;
        blur[i] = (field[left] + 2 * field[i] + field[right]) / 4;
      }
      for (let i = 0; i < field.length; i++) {
        const top = i >= 2 * SAMPLE_W ? i - 2 * SAMPLE_W : i;
        const bottom = i < field.length - 2 * SAMPLE_W ? i + 2 * SAMPLE_W : i;
        field[i] = (blur[top] + 2 * blur[i] + blur[bottom]) / 4;
      }
    }
    for (let i = 0; i < field.length; i++) {
      const left = i % SAMPLE_W ? i - 1 : i;
      const right = (i + 1) % SAMPLE_W ? i + 1 : i;
      const top = i >= SAMPLE_W ? i - SAMPLE_W : i;
      const bottom = i < field.length - SAMPLE_W ? i + SAMPLE_W : i;
      const local = (field[i] * 2 + field[left] + field[right] + field[top] + field[bottom]) / 6;
      smooth[i] += (local - smooth[i]) * (first ? 1 : 0.55);
    }
    return smooth;
  };
}

// Static geometry is shared by both passes and successive cases. Only the
// small camera field and the moving wavefront change from frame to frame.
let pattern;

function ease(x) {
  const t = Math.min(1, Math.max(0, x));
  return t*t*(3-2*t);
}

function createRenderer(canvas, stage) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const sample = createSampler(stage);
  const frame = ctx.createImageData(W, H);
  const pixels = frame.data;
  pattern ??= buildLight(W, H);
  const { leadTime, trailTime, returnTime, reveal, dots, phosphor } = pattern;
  const row = new Float32Array(SAMPLE_W + 1);

  return (now, elapsed, opening) => {
    const field = sample(now, opening);
    const t = elapsed / 1000;
    const tick = t * 60;
    const flare = 1.26 - 0.57 * ease((t - 0.13) / 0.29);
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
          const time = tick + signal * 3.1;
          const rise = time - leadTime[i];
          const fall = trailTime[i] - time;
          const second = time - returnTime[i];
          const pass = ease(0.5 + rise / 26) * ease(0.5 + fall / 17);
          const light = Math.max(pass, ease(0.5 + second / 21));
          const rim = light * (1 - light);
          const fringe = rim * (fall < rise && second < -7 ? -52 : 36);
          const power = light * (0.96 + 0.035 * signal);
          pixels[p] = 16 + power * phosphor[i*3] + fringe;
          pixels[p + 1] = 16 + power * phosphor[i*3 + 1];
          pixels[p + 2] = 19 + power * phosphor[i*3 + 2] - fringe;
          pixels[p + 3] = 212 + light * 25 - signal * 25 - rim * 52;
        } else {
          const d = reveal[i] - t - signal * 0.125;
          if (d < -0.2) {
            pixels[p + 3] = 0;
            continue;
          }
          const rim = Math.max(0, 1 - Math.abs(d) / 0.018);
          const halo = Math.max(0, 1 - Math.abs(d) / 0.115);
          const sparkle = dots[i] / 255 * Math.max(0, 1 - Math.abs(d) / 0.2);
          const light = Math.min(1, (rim * rim * 0.32 + halo * halo * 0.54) * flare + sparkle * 0.81);
          const cover = ease(0.19 + d / 0.096);
          const alpha = light + (1 - light) * cover;
          const tint = alpha ? light / alpha : 0;
          pixels[p] = 20 + 235 * tint;
          pixels[p + 1] = 18 + 224 * tint;
          pixels[p + 2] = 23 + 191 * tint;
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

  function run(opening, onFinish) {
    cancelAnimationFrame(frameId);
    fade?.cancel();
    canvas.className = opening ? 'ux-ai-stage__sweep' : 'ux-ai-stage__reveal';
    overlay.append(canvas);
    const start = performance.now();
    const end = start + (opening ? INTRO_MS : REVEAL_MS);
    let last = -Infinity;
    const tick = (now) => {
      if (now >= end) {
        canvas.remove();
        if (opening) overlay.parentElement.dispatchEvent(new CustomEvent('ux-step1-video-play'));
        onFinish?.();
        return;
      }
      if (now - last >= 1000 / 60 - 1) {
        if (opening) scanDemo(overlay.parentElement, Math.max(0, now - start));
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
    reveal(onFinish) {
      exit = hud.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' });
      overlay.dataset.revealing = 'true';
      run(false, onFinish);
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
