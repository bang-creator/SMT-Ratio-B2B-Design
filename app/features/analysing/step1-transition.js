// The prototype's 2D tiles have labels but no media. Keep their preview in
// place after the reveal, for the lifetime of this Step 1 case only.
export function mountCameraPreviews(stage) {
  const previews = [];
  for (const tile of stage.querySelectorAll('[data-cam-tile]')) {
    if (tile.querySelector('video, img, canvas') || tile.dataset.missing === 'true') continue;
    const image = new Image();
    image.draggable = false;
    image.alt = '';
    image.className = 'ux-ai-camera-preview';
    image.src = `./assets/video-thumbs/cam-0${tile.dataset.camTile}.jpg`;
    tile.prepend(image);
    previews.push(image);
  }
  return () => previews.forEach((image) => image.remove());
}

const INTRO_MS = 2000;
const REVEAL_MS = 28 / 30 * 1000;

// A soft wipe follows the picture's broad light/dark contours. The first
// opening is near the horizon, then the left side, right side and foreground.
function createRevealFrame(canvas, stage) {
  canvas.width = 640;
  canvas.height = 360;
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const image = stage.querySelector('[data-active="true"] .ux-ai-camera-preview');
  if (stage.dataset.viewMode === 'single' && image?.naturalWidth) {
    ctx.filter = 'blur(13px)';
    ctx.drawImage(image, 0, 0, w, h);
    ctx.filter = 'none';
  }
  const frame = ctx.getImageData(0, 0, w, h);
  const pixels = frame.data;
  const arrival = new Float32Array(w * h);
  const dots = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++, i++) {
      const u = x / w;
      const dx = u - 0.47;
      const dy = v - 0.52 + 0.035 * Math.sin(u * 7);
      const p = i * 4;
      const luma = pixels[p + 3]
        ? (pixels[p] * 0.21 + pixels[p + 1] * 0.72 + pixels[p + 2] * 0.07) / 255
        : 0.4;
      const wave = Math.sin(u * 12 + v * 8) + 0.45 * Math.cos(v * 23 - u * 14);
      const edge = Math.hypot(dx * (dx < 0 ? 0.36 : 0.65), dy * (dy < 0 ? 0.46 : 0.68));
      const shadow = Math.exp(-((u - 0.62) ** 2 * 11 + (v - 0.86) ** 2 * 65));
      arrival[i] = edge + 0.23 * shadow + 0.018 * wave + (0.4 - luma) * 0.11 - 0.046;
      // A skewed, subpixel-soft dot grid travels with the illuminated rim.
      const a = (x + y * 0.38) / 10;
      const b = (y - x * 0.38) / 10;
      dots[i] = Math.max(0, 1 - 60 * ((a - Math.round(a)) ** 2 + (b - Math.round(b)) ** 2));
    }
  }

  return (elapsed) => {
    const time = elapsed / 1000;
    for (let i = 0, p = 0; i < arrival.length; i++, p += 4) {
      const d = arrival[i] - time;
      if (d < -0.18) {
        pixels[p + 3] = 0;
        continue;
      }
      const rim = Math.max(0, 1 - Math.abs(d) / 0.024);
      const halo = Math.max(0, 1 - Math.abs(d) / 0.13);
      const sparkle = dots[i] * Math.max(0, 1 - Math.abs(d) / 0.18);
      const light = Math.min(1, rim * rim * 0.45 + halo * halo * 0.48 + sparkle * 0.85);
      const cover = Math.min(1, Math.max(0, d / 0.08));
      // Keep the exposed side of the rim translucent without a dark outline.
      const alpha = light + (1 - light) * cover;
      const tint = alpha ? light / alpha : 0;
      pixels[p] = 20 + 235 * tint;
      pixels[p + 1] = 18 + 218 * tint;
      pixels[p + 2] = 23 + 190 * tint;
      pixels[p + 3] = 255 * alpha;
    }
    ctx.putImageData(frame, 0, 0);
  };
}

export function startStep1Transition(overlay, hud) {
  const sweep = document.createElement('video');
  sweep.className = 'ux-ai-stage__sweep';
  sweep.muted = true;
  sweep.playsInline = true;
  sweep.disablePictureInPicture = true;
  sweep.src = './assets/analysis/light-sweep.mp4';
  overlay.append(sweep);
  sweep.play().catch(() => sweep.remove());

  // The first analysis item starts before the intro ends. Its timers are
  // independent from these animations, which live for the entire run.
  const introEnd = performance.now() + INTRO_MS;
  const fade = sweep.animate([
    { opacity: 0.88 }, { opacity: 0.76, offset: 0.42 },
    { opacity: 0.9, offset: 0.86 }, { opacity: 0 },
  ], { duration: INTRO_MS, fill: 'forwards' });
  fade.onfinish = () => {
    sweep.pause();
    sweep.remove();
  };
  const enter = hud.animate([
    { opacity: 0, transform: 'translateY(8px) scale(0.97)' },
    { opacity: 1, transform: 'none' },
  ], { delay: INTRO_MS, duration: 340, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' });

  let frameId;
  let canvas;
  let exit;
  return {
    introEnd,
    reveal() {
      canvas = document.createElement('canvas');
      canvas.className = 'ux-ai-stage__reveal';
      const draw = createRevealFrame(canvas, overlay.parentElement);
      overlay.append(canvas);
      draw(-160);
      exit = hud.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' });
      // Use the existing final hold (1150 ms), without delaying the results.
      canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
      overlay.dataset.revealing = 'true';
      const start = performance.now() + 200;
      const tick = (now) => {
        if (now >= start - 160) draw(now - start);
        if (now < start + REVEAL_MS) frameId = requestAnimationFrame(tick);
      };
      frameId = requestAnimationFrame(tick);
    },
    destroy() {
      cancelAnimationFrame(frameId);
      enter.cancel();
      fade.cancel();
      exit?.cancel();
      sweep.pause();
      sweep.remove();
      canvas?.remove();
      delete overlay.dataset.revealing;
    },
  };
}
