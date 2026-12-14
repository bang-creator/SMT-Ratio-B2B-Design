// Keep local files in the case for reruns, but allocate a decoder and object
// URL only while that camera belongs to the current Step 1 preview.
const sources = new WeakMap();

function dispose(media) {
  if (media instanceof HTMLVideoElement) {
    media.onloadedmetadata = null;
    media.pause();
    URL.revokeObjectURL(media.src);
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
    const media = document.createElement(file ? 'video' : 'img');
    media.className = 'ux-ai-camera-preview';
    media.draggable = false;
    media.setAttribute('aria-hidden', 'true');
    if (file) {
      media.muted = true;
      media.playsInline = true;
      media.disablePictureInPicture = true;
      media.onloadedmetadata = () => document.dispatchEvent(new CustomEvent('ux-timeline-meta-sync'));
      media.src = URL.createObjectURL(file);
      sources.set(media, file);
    } else {
      media.alt = '';
      media.src = `./assets/video-thumbs/cam-0${slot}.jpg`;
    }
    tile.prepend(media);
  }
}
