export const mountSolvingOrb = (canvas, { size = 26, running = true, animateIdle = true, isReducedMotion = () => false } = {}) => {
  if (!canvas) return { setRunning: () => {}, destroy: () => {} };
  const ctx = canvas.getContext('2d');
  if (!ctx) return { setRunning: () => {}, destroy: () => {} };

  const dpr = Math.min(2, (typeof devicePixelRatio !== 'undefined' && devicePixelRatio) || 1);
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);

  const MOVE_COUNT = 14;
  const LAT_RINGS = 6;
  const LON_DENSITY = 16;
  const ACTIVE_SPEED = 1.9;
  const IDLE_SPEED = 0.48;
  const R_BASE = 0.897;
  const R_DEPTH = 2.54;
  const R_ACTIVE = 0.449;
  const R_MIN = 0.35;
  const RS = Math.pow(size / 300, 0.6);
  const RADIUS = (size / 2) * 0.82;
  const CX = size / 2;
  const CY = size / 2;

  const hashD = (a, b) => {
    const h = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
    return h - Math.floor(h);
  };

  const makeProj = (yaw, tilt, cx, cy, scale) => {
    const st = Math.sin(tilt);
    const ct = Math.cos(tilt);
    const sy = Math.sin(yaw);
    const cyw = Math.cos(yaw);
    return (x, y, z) => {
      const x1 = x * cyw + z * sy;
      const z1 = -x * sy + z * cyw;
      const y1 = y * ct - z1 * st;
      const z2 = y * st + z1 * ct;
      return [cx + x1 * scale, cy - y1 * scale, z2];
    };
  };

  const makeMoves = (count) => {
    const out = [];
    for (let i = 0; i < count; i++) {
      const axis = Math.min(2, Math.floor(hashD(i, 2.3) * 3));
      const lo = -1.0 + 0.5 * Math.min(3, Math.floor(hashD(i, 5.9) * 4));
      const dir = hashD(i, 7.7) < 0.5 ? 1 : -1;
      out.push({ axis, lo, hi: lo + 0.5, ang: (dir * Math.PI) / 2 });
    }
    return out;
  };

  const solveCycle = (time, count, slotDur = 0.42, rest = 1.2) => {
    const cyc = 2 * count * slotDur + rest;
    const tc = time % cyc;
    const amount = new Array(count).fill(0);
    let active = -1;
    if (tc < 2 * count * slotDur) {
      const slot = Math.floor(tc / slotDur);
      const p = (tc - slot * slotDur) / slotDur;
      const cl = Math.min(1, p / 0.7);
      const ep = 1 - Math.pow(1 - cl, 3);
      if (slot < count) {
        for (let i = 0; i < slot; i++) amount[i] = 1;
        amount[slot] = ep;
        active = slot;
      } else {
        const u = 2 * count - 1 - slot;
        for (let i = 0; i < u; i++) amount[i] = 1;
        amount[u] = 1 - ep;
        active = u;
      }
    }
    return { amount, active };
  };

  const applyMoves = (pt3, moves, sc) => {
    let [x, y, z] = pt3;
    let inActive = false;
    for (let i = 0; i < moves.length; i++) {
      if (sc.amount[i] <= 0) continue;
      const mv = moves[i];
      const coord = mv.axis === 0 ? x : mv.axis === 1 ? y : z;
      if (coord < mv.lo || coord >= mv.hi) continue;
      if (i === sc.active) inActive = true;
      const a = mv.ang * sc.amount[i];
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      if (mv.axis === 0) {
        const y2 = y * ca - z * sa;
        z = y * sa + z * ca;
        y = y2;
      } else if (mv.axis === 1) {
        const x2 = x * ca + z * sa;
        z = -x * sa + z * ca;
        x = x2;
      } else {
        const x2 = x * ca - y * sa;
        y = x * sa + y * ca;
        x = x2;
      }
    }
    return [x, y, z, inActive];
  };

  const moves = makeMoves(MOVE_COUNT);

  let inkColor = 'currentColor';
  const syncInk = () => {
    const computed = getComputedStyle(canvas).color;
    if (computed) inkColor = computed;
  };
  syncInk();

  let phase = 0;
  let isRunningState = Boolean(running);

  const drawFrame = (t) => {
    const pt = makeProj(t * 0.55, 0.35 + 0.1 * Math.sin(t * 0.9), CX, CY, RADIUS);
    const sc = solveCycle(t, MOVE_COUNT, 0.42, 1.2);
    const dots = [];

    for (let li = 0; li <= LAT_RINGS; li++) {
      const lat = -Math.PI / 2 + (li / LAT_RINGS) * Math.PI;
      const cosLat = Math.cos(lat);
      const sinLat = Math.sin(lat);
      const lonCount = Math.max(1, Math.round(Math.abs(cosLat) * LON_DENSITY));
      for (let lj = 0; lj < lonCount; lj++) {
        const lon = (lj / lonCount) * 2 * Math.PI;
        const [x, y, z, inActive] = applyMoves(
          [cosLat * Math.cos(lon), sinLat, cosLat * Math.sin(lon)],
          moves,
          sc
        );
        const [px, py, zr] = pt(x, y, z);
        const depth = (zr + 1) / 2;
        const white = 0.62 - 0.54 * depth - (inActive ? 0.14 : 0);
        dots.push({
          x: px,
          y: py,
          z: zr,
          r: Math.max(R_MIN, (R_BASE + R_DEPTH * depth + (inActive ? R_ACTIVE : 0)) * RS),
          a: Math.max(0.22, Math.min(1, 1 - Math.min(1, Math.max(0, white)))),
        });
      }
    }

    dots.sort((a, b) => a.z - b.z);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = inkColor;
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];
      ctx.globalAlpha = d.a;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  if (isReducedMotion()) {
    drawFrame(0);
    const themeObs = new MutationObserver(() => { syncInk(); drawFrame(0); });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    return {
      setRunning: () => {},
      destroy: () => themeObs.disconnect(),
    };
  }

  let raf = 0;
  let active = false;
  let lastTs = 0;
  let visible = true;

  const loop = (ts) => {
    if (!active) return;
    const dt = lastTs ? Math.min(0.05, Math.max(0, (ts - lastTs) / 1000)) : 0;
    lastTs = ts;
    phase += dt * (isRunningState ? ACTIVE_SPEED : IDLE_SPEED);
    drawFrame(phase);
    if (active) raf = requestAnimationFrame(loop);
  };

  const startLoop = () => {
    if (active || (!isRunningState && !animateIdle) || document.visibilityState === 'hidden' || !visible) return;
    active = true;
    lastTs = 0;
    raf = requestAnimationFrame(loop);
  };

  const stopLoop = () => {
    active = false;
    lastTs = 0;
    cancelAnimationFrame(raf);
  };

  const themeObs = new MutationObserver(() => {
    syncInk();
    drawFrame(phase);
  });
  themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });

  const io = typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver(([entry]) => {
        visible = Boolean(entry?.isIntersecting);
        if (visible) startLoop();
        else stopLoop();
      })
    : null;
  io?.observe(canvas);

  const onVis = () => {
    if (document.visibilityState === 'hidden') stopLoop();
    else if (visible) startLoop();
  };
  document.addEventListener('visibilitychange', onVis);

  drawFrame(phase);
  if (!io) startLoop();

  return {
    setRunning: (next) => {
      isRunningState = Boolean(next);
      if (isRunningState || animateIdle) startLoop();
      else stopLoop();
    },
    destroy: () => {
      stopLoop();
      io?.disconnect();
      themeObs.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    },
  };
};
