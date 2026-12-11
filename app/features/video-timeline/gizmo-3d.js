const AXES = [
  { id: '+x', dir: [1, 0, 0], positive: true, yawPitch: [Math.PI * 0.5, 0] },
  { id: '-x', dir: [-1, 0, 0], positive: false, yawPitch: [-Math.PI * 0.5, 0] },
  { id: '+y', dir: [0, 1, 0], positive: true, yawPitch: [0, 1.44] },
  { id: '-y', dir: [0, -1, 0], positive: false, yawPitch: [0, -1.44] },
  { id: '+z', dir: [0, 0, 1], positive: true, yawPitch: [0, 0] },
  { id: '-z', dir: [0, 0, -1], positive: false, yawPitch: [Math.PI, 0] },
];

const PRESETS = {
  reset: { yaw: -1.42, pitch: 0.28 },
  isometric: { yaw: -0.78, pitch: 0.615 },
};

const RADIUS_PX = 27;
const MAX_PITCH = 1.44;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngleDelta(from, to) {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

export function init3dGizmo({ rootEl, isReducedMotion = () => false } = {}) {
  if (!rootEl) return null;

  const discEl = rootEl.querySelector('[data-3d-gizmo-disc]');
  const svgEl = rootEl.querySelector('.ux-3d-gizmo__svg');
  const resetBtn = rootEl.querySelector('[data-action="3d-reset"]');
  const isoBtn = rootEl.querySelector('[data-action="3d-isometric"]');
  if (!discEl || !svgEl) return null;

  const nodes = new Map();
  AXES.forEach((def) => {
    const line = svgEl.querySelector(`[data-axis-line="${def.id}"]`);
    const circle = svgEl.querySelector(`[data-axis="${def.id}"]`);
    if (line && circle) nodes.set(def.id, { def, line, circle });
  });

  let yaw = PRESETS.reset.yaw;
  let pitch = PRESETS.reset.pitch;
  let animRaf = 0;

  const setPresetButtons = (activeName) => {
    resetBtn?.setAttribute('aria-pressed', String(activeName === 'reset'));
    isoBtn?.setAttribute('aria-pressed', String(activeName === 'isometric'));
  };

  const renderAxes = () => {
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);

    const rx = cy;
    const ry = 0;
    const rz = -sy;

    const ux = -sp * sy;
    const uy = cp;
    const uz = -sp * cy;

    const fx = cp * sy;
    const fy = sp;
    const fz = cp * cy;

    const projected = AXES.map((def) => {
      const [vx, vy, vz] = def.dir;
      return {
        def,
        sx: (vx * rx + vy * ry + vz * rz) * RADIUS_PX,
        sy: -(vx * ux + vy * uy + vz * uz) * RADIUS_PX,
        z: vx * fx + vy * fy + vz * fz,
      };
    }).sort((a, b) => a.z - b.z);

    projected.forEach((item) => {
      const pair = nodes.get(item.def.id);
      if (!pair) return;
      const sxStr = item.sx.toFixed(2);
      const syStr = item.sy.toFixed(2);
      const opacity = item.def.positive
        ? (item.z < -0.15 ? '0.72' : '1')
        : (item.z < -0.15 ? '0.52' : '0.88');

      pair.line.setAttribute('x2', sxStr);
      pair.line.setAttribute('y2', syStr);
      pair.line.setAttribute('opacity', opacity);
      pair.circle.setAttribute('cx', sxStr);
      pair.circle.setAttribute('cy', syStr);
      pair.circle.setAttribute('opacity', opacity);

      svgEl.appendChild(pair.line);
      svgEl.appendChild(pair.circle);
    });
  };

  const stopAnim = () => {
    if (animRaf) {
      cancelAnimationFrame(animRaf);
      animRaf = 0;
    }
  };

  const animateTo = (targetYaw, targetPitch, presetName = null) => {
    stopAnim();
    setPresetButtons(presetName);
    if (isReducedMotion()) {
      yaw = targetYaw;
      pitch = clamp(targetPitch, -MAX_PITCH, MAX_PITCH);
      renderAxes();
      return;
    }
    const startYaw = yaw;
    const startPitch = pitch;
    const dYaw = normalizeAngleDelta(startYaw, targetYaw);
    const dPitch = clamp(targetPitch, -MAX_PITCH, MAX_PITCH) - startPitch;
    const startMs = performance.now();
    const durationMs = 240;

    const step = (now) => {
      const u = Math.min(1, (now - startMs) / durationMs);
      const ease = 1 - Math.pow(1 - u, 3);
      yaw = startYaw + dYaw * ease;
      pitch = clamp(startPitch + dPitch * ease, -MAX_PITCH, MAX_PITCH);
      renderAxes();
      if (u < 1) {
        animRaf = requestAnimationFrame(step);
      } else {
        animRaf = 0;
      }
    };
    animRaf = requestAnimationFrame(step);
  };

  let pointerId = null;
  let dragged = false;
  let downX = 0;
  let downY = 0;
  let lastX = 0;
  let lastY = 0;
  let pendingAxisId = null;

  const stopBubble = (event) => event.stopPropagation();
  rootEl.addEventListener('click', stopBubble);
  rootEl.addEventListener('dblclick', stopBubble);

  discEl.addEventListener('pointerdown', (event) => {
    if (event.button && event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    stopAnim();
    pointerId = event.pointerId;
    dragged = false;
    downX = event.clientX;
    downY = event.clientY;
    lastX = event.clientX;
    lastY = event.clientY;
    pendingAxisId = event.target?.getAttribute?.('data-axis') ?? null;
    discEl.classList.add('is-dragging');
    discEl.setPointerCapture?.(event.pointerId);
  });

  discEl.addEventListener('pointermove', (event) => {
    if (pointerId === null || event.pointerId !== pointerId) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    if (!dragged && Math.hypot(event.clientX - downX, event.clientY - downY) > 3) {
      dragged = true;
      setPresetButtons(null);
    }
    if (dragged) {
      yaw -= dx * 0.014;
      pitch = clamp(pitch + dy * 0.014, -MAX_PITCH, MAX_PITCH);
      renderAxes();
    }
  });

  const endDrag = (event) => {
    if (pointerId === null || event.pointerId !== pointerId) return;
    event.stopPropagation();
    discEl.classList.remove('is-dragging');
    discEl.releasePointerCapture?.(event.pointerId);
    const axisToSelect = !dragged ? pendingAxisId : null;
    pointerId = null;
    pendingAxisId = null;
    if (axisToSelect) {
      const def = AXES.find((a) => a.id === axisToSelect);
      if (def) animateTo(def.yawPitch[0], def.yawPitch[1], null);
    }
  };

  discEl.addEventListener('pointerup', endDrag);
  discEl.addEventListener('pointercancel', endDrag);

  resetBtn?.addEventListener('click', (event) => {
    event.stopPropagation();
    animateTo(PRESETS.reset.yaw, PRESETS.reset.pitch, 'reset');
  });

  isoBtn?.addEventListener('click', (event) => {
    event.stopPropagation();
    animateTo(PRESETS.isometric.yaw, PRESETS.isometric.pitch, 'isometric');
  });

  renderAxes();
  setPresetButtons('reset');

  return {
    reset: () => animateTo(PRESETS.reset.yaw, PRESETS.reset.pitch, 'reset'),
    isometric: () => animateTo(PRESETS.isometric.yaw, PRESETS.isometric.pitch, 'isometric'),
    getOrientation: () => ({ yaw: Number(yaw.toFixed(3)), pitch: Number(pitch.toFixed(3)) }),
  };
}
