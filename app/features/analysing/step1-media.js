// The demo's last scan frame is the close approach, before the lens is obscured.
const DEMO_FRAMES = [0, 3.125, 6.25, 226 / 24];
const sources = new WeakMap();
let demoBlob;

// Local preview servers may not support byte-range requests. A single compact
// blob keeps the four keyframe seeks local, including on subsequent runs.
function loadDemo(media) {
  demoBlob ??= fetch('./assets/analysis/case-176.mp4').then((response) => {
    if (!response.ok) throw new Error('Demo video unavailable');
    return response.blob();
  });
  demoBlob.then((blob) => {
    if (media.isConnected) media.src = URL.createObjectURL(blob);
  }).catch(() => { demoBlob = null; });
}

function dispose(media) {
  if (media instanceof HTMLVideoElement) {
    media.onloadedmetadata = null;
    media.pause();
    if (media.src) URL.revokeObjectURL(media.src);
    media.removeAttribute('src');
    media.load();
  }
  media.parentElement?.removeAttribute('data-still');
  media.remove();
}

export function clearCameraPreviews(stage) {
  stage?.querySelectorAll('.ux-ai-camera-preview').forEach(dispose);
}

export function syncCameraPreviews(stage, cameras, showSampleAngles = false) {
  for (const tile of stage.querySelectorAll('[data-cam-tile]')) {
    const slot = tile.dataset.camTile;
    const camera = cameras?.find((cam) => String(cam.slot) === slot);
    const file = camera?.localFile;
    const still = showSampleAngles && !camera?.present && slot !== '1';
    const source = still ? `./assets/analysis/sample-angle-${slot}.jpg` : file;
    const old = tile.querySelector('.ux-ai-camera-preview');
    if (old) {
      if ((camera?.present || still) && sources.get(old) === source) continue;
      dispose(old);
    }
    if ((!camera?.present && !still) || tile.querySelector('video, img, canvas')) continue;
    const demo = !file && slot === '1';
    const media = document.createElement(file || demo ? 'video' : 'img');
    media.className = 'ux-ai-camera-preview';
    media.draggable = false;
    media.setAttribute('aria-hidden', 'true');
    if (file || demo) {
      if (demo) media.poster = './assets/analysis/keyframes/front-8.5.jpg';
      media.muted = true;
      media.playsInline = true;
      media.disablePictureInPicture = true;
      media.onloadedmetadata = () => document.dispatchEvent(new CustomEvent('ux-timeline-meta-sync'));
      if (demo) {
        media.dataset.scanDemo = '';
        loadDemo(media);
      } else {
        media.src = URL.createObjectURL(file);
        sources.set(media, file);
      }
    } else {
      media.alt = '';
      if (still) {
        tile.setAttribute('data-still', '');
        sources.set(media, source);
      }
      media.src = source || `./assets/video-thumbs/cam-0${slot}.jpg`;
    }
    tile.prepend(media);
  }
}

export function previewTime(clip, time, cam, speed) {
  if (clip.playbackRate !== speed) clip.playbackRate = speed;
  return time;
}

export function scanDemo(stage, elapsed) {
  const clip = stage.querySelector('[data-cam-tile][data-active="true"] video.ux-ai-camera-preview');
  if (!clip || !clip.paused || clip.readyState < 1 || clip.seeking) return;
  const index = Math.min(DEMO_FRAMES.length - 1, Math.floor(elapsed / 500));
  const frame = clip.hasAttribute('data-scan-demo')
    ? DEMO_FRAMES[index]
    : Math.max(0, Math.min(clip.duration - 0.05, (clip.duration * index) / DEMO_FRAMES.length));
  if (Math.abs(clip.currentTime - frame) > 0.01) clip.currentTime = frame;
}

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

export function drawCameras(ctx, stage, width, height, tiles = stage.querySelectorAll('[data-cam-tile]')) {
  const view = stage.dataset.viewMode;
  ctx.clearRect(0, 0, width, height);
  let ready = false;
  let moving = view === '3d';
  if (view === '3d') {
    ready = sampleCamera(ctx, stage.querySelector('[data-video-3d-media]'), 0, 0, width, height);
  } else {
    const grid = view === 'grid';
    const w = grid ? width / 2 : width;
    const h = grid ? height / 2 : height;
    for (const tile of tiles) {
      if (tile.dataset.missing === 'true' || (!grid && tile.dataset.active !== 'true')) continue;
      const slot = grid ? Number(tile.dataset.camTile) - 1 : 0;
      const media = tile.querySelector('video, img, canvas');
      if (media && !(media instanceof HTMLImageElement) && !media.paused) moving = true;
      if (sampleCamera(ctx, media, slot % 2 * w, Math.floor(slot / 2) * h, w, h)) ready = true;
    }
  }
  return { moving, ready };
}
