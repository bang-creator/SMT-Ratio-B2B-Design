// The demo's last scan frame is the close approach, before the lens is obscured.
const DEMO_FRAMES = [0, 3.125, 6.25, 226 / 24];
const DEMO_CONTACT = DEMO_FRAMES.at(-1);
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
  media.remove();
}

export function clearCameraPreviews(stage) {
  stage?.querySelectorAll('.ux-ai-camera-preview').forEach(dispose);
}

export function syncCameraPreviews(stage, cameras, analysing) {
  for (const tile of stage.querySelectorAll('[data-cam-tile]')) {
    const slot = tile.dataset.camTile;
    const camera = cameras?.find((cam) => String(cam.slot) === slot);
    const file = camera?.localFile;
    const old = tile.querySelector('.ux-ai-camera-preview');
    if (old) {
      if (camera?.present && sources.get(old) === file) continue;
      dispose(old);
    }
    if (!camera?.present || (!file && !analysing) || tile.querySelector('video, img, canvas')) continue;
    const demo = !file && slot === '1';
    const media = document.createElement(file || demo ? 'video' : 'img');
    media.className = 'ux-ai-camera-preview';
    media.draggable = false;
    media.setAttribute('aria-hidden', 'true');
    if (file || demo) {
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
      media.src = `./assets/video-thumbs/cam-0${slot}.jpg`;
    }
    tile.prepend(media);
  }
}

// Keep the prototype's existing timeline and align its impact marker with
// the frame used for the reveal. User-supplied clips retain their own time.
export function previewTime(clip, time, cam, speed) {
  const demo = clip.hasAttribute('data-scan-demo');
  let rate = 1;
  if (demo) {
    rate = time < cam.impactLocalSec
      ? DEMO_CONTACT / cam.impactLocalSec
      : (clip.duration - DEMO_CONTACT) / (cam.durationSec - cam.impactLocalSec);
  }
  if (clip.playbackRate !== speed * rate) clip.playbackRate = speed * rate;
  return demo ? DEMO_CONTACT + (time - cam.impactLocalSec) * rate : time;
}

export function scanDemo(stage, elapsed) {
  const clip = stage.querySelector('video[data-scan-demo]');
  if (!clip || !clip.paused || clip.readyState < 1 || clip.seeking) return;
  const frame = DEMO_FRAMES[Math.min(DEMO_FRAMES.length - 1, Math.floor(elapsed / 500))];
  if (Math.abs(clip.currentTime - frame) > 0.01) clip.currentTime = frame;
}
