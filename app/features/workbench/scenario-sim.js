import { KNIA_SIM_SPECS } from '../../data/knia-sim-specs.js';
import { esc } from '../../shared/formatters.js';

export function registerScenarioSim(ctx) {
  const KNIA_SIM_PLAY_MS = 3500;
  const KNIA_SIM_LOOP_HOLD_MS = 900;

  const KNIA_SIM_IMPACT_T = 0.78;

  const KNIA_SIM_SETTLE_T = 0.86;

  const KNIA_SIM_CHEV_STEP = 34;

  const KNIA_SIM_SLOT_COUNT = 6;

  const kniaSimStates = new WeakMap();

  const sampleSimLut = (lut, targetDist) => {
    const d = Math.max(0, Math.min(lut.total, targetDist));
    let lo = 0;
    let hi = lut.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (lut[mid].dist <= d) lo = mid;
      else hi = mid;
    }
    const a = lut[lo];
    const b = lut[hi];
    const f = (d - a.dist) / Math.max(1e-5, b.dist - a.dist);
    let dDeg = b.deg - a.deg;
    if (dDeg > 180) dDeg -= 360;
    if (dDeg < -180) dDeg += 360;
    return {
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      deg: a.deg + dDeg * f,
      dist: d,
    };
  };

  const buildRibbonPolyOnLut = (lut, dStart, dEnd, halfW = 10) => {
    const endDist = Math.min(lut.total, dEnd);
    const startDist = Math.max(0, Math.min(endDist - 1, dStart));
    if (endDist - startDist <= 2) return '';
    const steps = 16;
    const leftPts = [];
    const rightPts = [];
    for (let i = 0; i <= steps; i += 1) {
      const pt = sampleSimLut(lut, startDist + ((endDist - startDist) * i) / steps);
      const rad = (pt.deg * Math.PI) / 180;
      const nx = -Math.sin(rad);
      const ny = Math.cos(rad);
      leftPts.push([+(pt.x + nx * halfW).toFixed(1), +(pt.y + ny * halfW).toFixed(1)]);
      rightPts.push([+(pt.x - nx * halfW).toFixed(1), +(pt.y - ny * halfW).toFixed(1)]);
    }
    return `M ${leftPts.map((p) => `${p[0]} ${p[1]}`).join(' L ')} L ${[...rightPts].reverse().map((p) => `${p[0]} ${p[1]}`).join(' L ')} Z`;
  };

  const simSmoothStep = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  const simApproachCurve = (u) => (u - 0.14 * u * u * u) / 0.86;

  const ensureKniaSimDefs = () => {
    if (document.getElementById('ux-knia-sim-defs')) return;
    const cwBars = (xStart, yStart, horizontal) => {
      const offsets = [0, 9, 18, 40, 49, 58];
      return offsets.map((off) => (
        horizontal
          ? `<rect x="${xStart}" y="${yStart + off}" width="10" height="4" rx="1" />`
          : `<rect x="${xStart + off}" y="${yStart}" width="4" height="10" rx="1" />`
      )).join('');
    };
    const host = document.createElement('div');
    host.innerHTML = `
      <svg id="ux-knia-sim-defs" class="ux-as-sim-defs" aria-hidden="true">
        <defs>
          <filter id="ux-knia-car-shadow" x="-35%" y="-55%" width="170%" height="210%">
            <feDropShadow dx="0" dy="2" stdDeviation="2.0" flood-color="var(--ux-sim-shadow)" flood-opacity="0.46" />
          </filter>

          <radialGradient id="ux-knia-asphalt-grad" cx="50%" cy="50%" r="62%">
            <stop offset="0%" stop-color="var(--ux-sim-road-core)" />
            <stop offset="56%" stop-color="var(--ux-sim-road-mid)" />
            <stop offset="100%" stop-color="var(--ux-sim-road-outer)" />
          </radialGradient>

          <linearGradient id="ux-knia-sig-housing" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="var(--ux-sim-sig-top)" />
            <stop offset="100%" stop-color="var(--ux-sim-sig-bot)" />
          </linearGradient>
          <linearGradient id="ux-knia-turn-sign" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="var(--ux-sim-info)" />
            <stop offset="100%" stop-color="var(--ux-sim-info-deep)" />
          </linearGradient>

          <radialGradient id="ux-knia-glow-green">
            <stop offset="0%" stop-color="var(--ux-sim-sig-green)" stop-opacity="0.95" />
            <stop offset="45%" stop-color="var(--ux-sim-sig-green)" stop-opacity="0.40" />
            <stop offset="100%" stop-color="var(--ux-sim-sig-green)" stop-opacity="0" />
          </radialGradient>
          <radialGradient id="ux-knia-glow-red">
            <stop offset="0%" stop-color="var(--ux-sim-sig-red)" stop-opacity="0.95" />
            <stop offset="45%" stop-color="var(--ux-sim-sig-red)" stop-opacity="0.42" />
            <stop offset="100%" stop-color="var(--ux-sim-sig-red)" stop-opacity="0" />
          </radialGradient>
          <radialGradient id="ux-knia-impact-wave">
            <stop offset="0%" stop-color="var(--ux-sim-impact)" stop-opacity="0" />
            <stop offset="68%" stop-color="var(--ux-sim-impact)" stop-opacity="0.06" />
            <stop offset="88%" stop-color="var(--ux-sim-impact)" stop-opacity="0.54" />
            <stop offset="100%" stop-color="var(--ux-sim-impact)" stop-opacity="0" />
          </radialGradient>
          <radialGradient id="ux-knia-impact-core">
            <stop offset="0%" stop-color="var(--ux-sim-badge-text)" stop-opacity="0.98" />
            <stop offset="32%" stop-color="var(--ux-sim-impact)" stop-opacity="0.90" />
            <stop offset="66%" stop-color="var(--ux-sim-impact-core)" stop-opacity="0.32" />
            <stop offset="100%" stop-color="var(--ux-sim-impact-core)" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="ux-knia-red-corridor" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="var(--ux-sim-sig-red)" stop-opacity="0.0" />
            <stop offset="100%" stop-color="var(--ux-sim-sig-red)" stop-opacity="0.16" />
          </linearGradient>

          <linearGradient id="ux-knia-pearl-a" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="var(--ux-sim-car-a-0)" />
            <stop offset="28%" stop-color="var(--ux-sim-car-a-1)" />
            <stop offset="78%" stop-color="var(--ux-sim-car-a-2)" />
            <stop offset="100%" stop-color="var(--ux-sim-car-a-3)" />
          </linearGradient>
          <linearGradient id="ux-knia-silver-b" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="var(--ux-sim-car-b-0)" />
            <stop offset="30%" stop-color="var(--ux-sim-car-b-1)" />
            <stop offset="78%" stop-color="var(--ux-sim-car-b-2)" />
            <stop offset="100%" stop-color="var(--ux-sim-car-b-3)" />
          </linearGradient>
          <linearGradient id="ux-knia-hood-sheen" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="var(--ux-sim-sheen)" stop-opacity="0.0" />
            <stop offset="60%" stop-color="var(--ux-sim-sheen)" stop-opacity="0.22" />
            <stop offset="100%" stop-color="var(--ux-sim-sheen)" stop-opacity="0.0" />
          </linearGradient>
          <linearGradient id="ux-knia-glass" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="var(--ux-sim-glass-0)" />
            <stop offset="55%" stop-color="var(--ux-sim-glass-1)" />
            <stop offset="100%" stop-color="var(--ux-sim-glass-2)" />
          </linearGradient>
          <linearGradient id="ux-knia-sunroof" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="var(--ux-sim-sheen)" stop-opacity="0.14" />
            <stop offset="48%" stop-color="var(--ux-sim-glass-1)" stop-opacity="0.96" />
            <stop offset="100%" stop-color="var(--ux-sim-glass-2)" stop-opacity="0.98" />
          </linearGradient>

          <linearGradient id="ux-knia-chevron-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="var(--ux-sim-chevron)" stop-opacity="0.0" />
            <stop offset="58%" stop-color="var(--ux-sim-chevron)" stop-opacity="0.34" />
            <stop offset="100%" stop-color="var(--ux-sim-chevron)" stop-opacity="0.72" />
          </linearGradient>
          <path id="ux-knia-chevron" d="M -3.4 -4.8 L 3.8 0 L -3.4 4.8 L -1.1 0 Z" fill="url(#ux-knia-chevron-grad)" />

          <radialGradient id="ux-knia-stage-mask-grad" cx="50%" cy="50%" r="72%">
            <stop offset="0%" stop-color="var(--ux-sim-mask-white)" stop-opacity="1" />
            <stop offset="100%" stop-color="var(--ux-sim-mask-white)" stop-opacity="1" />
          </radialGradient>
          <mask id="ux-knia-road-mask">
            <rect x="0" y="-70" width="320" height="320" fill="url(#ux-knia-stage-mask-grad)" />
          </mask>

          <!-- Directional subtle party ribbon fills (A Purple, B Yellow) -->
          <linearGradient id="ux-knia-a-e" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="var(--ux-sim-party-a)" stop-opacity="0.24" />
            <stop offset="55%" stop-color="var(--ux-sim-party-a)" stop-opacity="0.10" />
            <stop offset="100%" stop-color="var(--ux-sim-party-a)" stop-opacity="0.0" />
          </linearGradient>
          <linearGradient id="ux-knia-a-n" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stop-color="var(--ux-sim-party-a)" stop-opacity="0.24" />
            <stop offset="55%" stop-color="var(--ux-sim-party-a)" stop-opacity="0.10" />
            <stop offset="100%" stop-color="var(--ux-sim-party-a)" stop-opacity="0.0" />
          </linearGradient>
          <linearGradient id="ux-knia-a-se" gradientUnits="userSpaceOnUse" x1="70" y1="108" x2="142" y2="174">
            <stop offset="0%" stop-color="var(--ux-sim-party-a)" stop-opacity="0.24" />
            <stop offset="58%" stop-color="var(--ux-sim-party-a)" stop-opacity="0.10" />
            <stop offset="100%" stop-color="var(--ux-sim-party-a)" stop-opacity="0.0" />
          </linearGradient>
          <linearGradient id="ux-knia-a-ccw" gradientUnits="userSpaceOnUse" x1="122" y1="158" x2="190" y2="54">
            <stop offset="0%" stop-color="var(--ux-sim-party-a)" stop-opacity="0.24" />
            <stop offset="58%" stop-color="var(--ux-sim-party-a)" stop-opacity="0.10" />
            <stop offset="100%" stop-color="var(--ux-sim-party-a)" stop-opacity="0.0" />
          </linearGradient>

          <linearGradient id="ux-knia-b-s" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="var(--ux-sim-party-b)" stop-opacity="0.26" />
            <stop offset="58%" stop-color="var(--ux-sim-party-b)" stop-opacity="0.11" />
            <stop offset="100%" stop-color="var(--ux-sim-party-b)" stop-opacity="0.0" />
          </linearGradient>
          <linearGradient id="ux-knia-b-e" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="var(--ux-sim-party-b)" stop-opacity="0.26" />
            <stop offset="58%" stop-color="var(--ux-sim-party-b)" stop-opacity="0.11" />
            <stop offset="100%" stop-color="var(--ux-sim-party-b)" stop-opacity="0.0" />
          </linearGradient>
          <linearGradient id="ux-knia-b-curve" x1="85%" y1="12%" x2="20%" y2="92%">
            <stop offset="0%" stop-color="var(--ux-sim-party-b)" stop-opacity="0.26" />
            <stop offset="58%" stop-color="var(--ux-sim-party-b)" stop-opacity="0.11" />
            <stop offset="100%" stop-color="var(--ux-sim-party-b)" stop-opacity="0.0" />
          </linearGradient>
          <linearGradient id="ux-knia-b-nw" x1="100%" y1="65%" x2="0%" y2="0%">
            <stop offset="0%" stop-color="var(--ux-sim-party-b)" stop-opacity="0.26" />
            <stop offset="58%" stop-color="var(--ux-sim-party-b)" stop-opacity="0.11" />
            <stop offset="100%" stop-color="var(--ux-sim-party-b)" stop-opacity="0.0" />
          </linearGradient>
          <linearGradient id="ux-knia-b-uturn" gradientUnits="userSpaceOnUse" x1="220" y1="76" x2="140" y2="148">
            <stop offset="0%" stop-color="var(--ux-sim-party-b)" stop-opacity="0.26" />
            <stop offset="60%" stop-color="var(--ux-sim-party-b)" stop-opacity="0.11" />
            <stop offset="100%" stop-color="var(--ux-sim-party-b)" stop-opacity="0.0" />
          </linearGradient>

          <!-- Sculpted 44x19 sedan hull (borderless fills) -->
          <g id="ux-knia-sedan-hull">
            <path d="M 5.2 -9.0 C 5.8 -11.6 3.5 -11.9 3.2 -9.3 Z" fill="currentColor" />
            <path d="M 5.2 9.0 C 5.8 11.6 3.5 11.9 3.2 9.3 Z" fill="currentColor" />
            <path d="M -21.5 -7.0 C -21.3 -8.8 -16.4 -9.5 -7.5 -9.5 L 7.8 -9.5 C 16.5 -9.5 21.1 -7.9 21.7 -3.6 C 22 -1.2 22 1.2 21.7 3.6 C 21.1 7.9 16.5 9.5 7.8 9.5 L -7.5 9.5 C -16.4 9.5 -21.3 8.8 -21.5 7.0 C -22 2.4 -22 -2.4 -21.5 -7.0 Z" />
          </g>

          <g id="ux-knia-car-a-body" filter="url(#ux-knia-car-shadow)">
            <g color="var(--ux-sim-car-a-2)" fill="url(#ux-knia-pearl-a)">
              <use href="#ux-knia-sedan-hull" />
            </g>
            <path d="M 9.2 -5.8 Q 16 -5.0 20.4 -2.8 L 20.4 2.8 Q 16 5.0 9.2 5.8 Z" fill="url(#ux-knia-hood-sheen)" />
            <path d="M -17.0 -5.4 C -11.5 -6.4 1.5 -6.4 8.8 -5.5 C 10.1 -2.4 10.1 2.4 8.8 5.5 C 1.5 6.4 -11.5 6.4 -17.0 5.4 C -17.8 2.0 -17.8 -2.0 -17.0 -5.4 Z" fill="url(#ux-knia-glass)" />
            <rect x="-10.2" y="-5.3" width="11.8" height="10.6" rx="2.2" fill="url(#ux-knia-pearl-a)" />
            <rect x="-9.0" y="-4.1" width="9.2" height="8.2" rx="1.6" fill="url(#ux-knia-sunroof)" />
            <rect x="19.2" y="-6.6" width="2.5" height="1.2" rx="0.6" transform="rotate(36 20.4 -6.0)" fill="var(--ux-sim-badge-text)" opacity="0.85" />
            <rect x="19.2" y="5.4" width="2.5" height="1.2" rx="0.6" transform="rotate(-36 20.4 6.0)" fill="var(--ux-sim-badge-text)" opacity="0.85" />
          </g>

          <g id="ux-knia-car-b-body" filter="url(#ux-knia-car-shadow)">
            <g color="var(--ux-sim-car-b-2)" fill="url(#ux-knia-silver-b)">
              <use href="#ux-knia-sedan-hull" />
            </g>
            <path d="M 9.2 -5.8 Q 16 -5.0 20.4 -2.8 L 20.4 2.8 Q 16 5.0 9.2 5.8 Z" fill="url(#ux-knia-hood-sheen)" opacity="0.65" />
            <path d="M -17.0 -5.4 C -11.5 -6.4 1.5 -6.4 8.8 -5.5 C 10.1 -2.4 10.1 2.4 8.8 5.5 C 1.5 6.4 -11.5 6.4 -17.0 5.4 C -17.8 2.0 -17.8 -2.0 -17.0 -5.4 Z" fill="url(#ux-knia-glass)" />
            <rect x="-10.2" y="-5.3" width="11.8" height="10.6" rx="2.2" fill="url(#ux-knia-silver-b)" />
            <rect x="-9.0" y="-4.1" width="9.2" height="8.2" rx="1.6" fill="url(#ux-knia-sunroof)" />
            <rect x="19.2" y="-6.6" width="2.5" height="1.2" rx="0.6" transform="rotate(36 20.4 -6.0)" fill="var(--ux-sim-badge-text)" opacity="0.75" />
            <rect x="19.2" y="5.4" width="2.5" height="1.2" rx="0.6" transform="rotate(-36 20.4 6.0)" fill="var(--ux-sim-badge-text)" opacity="0.75" />
            <rect x="-21.4" y="-5.6" width="1.2" height="11.2" rx="0.6" fill="var(--ux-sim-sig-red)" opacity="0.68" />
          </g>

          <!-- Minimalist Pedestrian Actor (for KNIA-102 crosswalk) -->
          <g id="ux-knia-ped-b" filter="url(#ux-knia-car-shadow)">
            <rect x="-5.5" y="-9.5" width="11" height="19" rx="5.5" fill="url(#ux-knia-silver-b)" />
          </g>

          <!-- Reusable 3-lamp Korean Signal Heads -->
          <g id="ux-knia-sig-green">
            <rect x="-15" y="-5.5" width="30" height="11" rx="5.5" fill="url(#ux-knia-sig-housing)" />
            <circle cx="-8.5" cy="0" r="2.6" fill="var(--ux-sim-lamp-off)" />
            <circle cx="0" cy="0" r="2.6" fill="var(--ux-sim-lamp-off)" />
            <circle cx="8.5" cy="0" r="6.5" fill="url(#ux-knia-glow-green)" />
            <circle cx="8.5" cy="0" r="2.8" fill="var(--ux-sim-sig-green)" />
          </g>
          <g id="ux-knia-sig-red">
            <rect x="-15" y="-5.5" width="30" height="11" rx="5.5" fill="url(#ux-knia-sig-housing)" />
            <circle cx="-8.5" cy="0" r="6.5" fill="url(#ux-knia-glow-red)" />
            <circle cx="-8.5" cy="0" r="2.8" fill="var(--ux-sim-sig-red)" />
            <circle cx="0" cy="0" r="2.6" fill="var(--ux-sim-lamp-off)" />
            <circle cx="8.5" cy="0" r="2.6" fill="var(--ux-sim-lamp-off)" />
          </g>

          <!-- Standard 4-way Korean Intersection Grid (320x320 square centered on y=90) -->
          <g id="ux-knia-cross-grid" mask="url(#ux-knia-road-mask)">
            <path d="M 124 -70 H 196 V 54 H 320 V 126 H 196 V 250 H 124 V 126 H 0 V 54 H 124 Z" fill="url(#ux-knia-asphalt-grad)" />
            <g fill="var(--ux-sim-centerline)" fill-opacity="0.58">
              <rect x="0" y="88.1" width="104" height="1.1" rx="0.55" />
              <rect x="0" y="90.8" width="104" height="1.1" rx="0.55" />
              <rect x="216" y="88.1" width="104" height="1.1" rx="0.55" />
              <rect x="216" y="90.8" width="104" height="1.1" rx="0.55" />
              <rect x="158.1" y="-70" width="1.1" height="104" rx="0.55" />
              <rect x="160.8" y="-70" width="1.1" height="104" rx="0.55" />
              <rect x="158.1" y="146" width="1.1" height="104" rx="0.55" />
              <rect x="160.8" y="146" width="1.1" height="104" rx="0.55" />
            </g>
            <g fill="var(--ux-sim-marking)">
              ${cwBars(110, 59, true)}
              ${cwBars(200, 59, true)}
              ${cwBars(129, 40, false)}
              ${cwBars(129, 130, false)}
            </g>
            <rect x="104" y="92" width="2" height="32" rx="1" fill="var(--ux-sim-stopbar)" />
          </g>

          <!-- Highway 2-Lane Corridor Grid (320x180: lane_cutin, rear_end) -->
          <g id="ux-knia-highway-grid" mask="url(#ux-knia-road-mask)">
            <rect x="0" y="24" width="320" height="132" fill="url(#ux-knia-asphalt-grad)" />
            <g fill="var(--ux-sim-marking)">
              <rect x="8" y="89" width="18" height="2" rx="1" />
              <rect x="40" y="89" width="18" height="2" rx="1" />
              <rect x="72" y="89" width="18" height="2" rx="1" />
              <rect x="104" y="89" width="18" height="2" rx="1" />
              <rect x="136" y="89" width="18" height="2" rx="1" />
              <rect x="168" y="89" width="18" height="2" rx="1" />
              <rect x="200" y="89" width="18" height="2" rx="1" />
              <rect x="232" y="89" width="18" height="2" rx="1" />
              <rect x="264" y="89" width="18" height="2" rx="1" />
              <rect x="296" y="89" width="18" height="2" rx="1" />
            </g>
          </g>
        </defs>
      </svg>
    `;
    if (host.firstElementChild) document.body.appendChild(host.firstElementChild);
  };

  const applyScenarioSimFrame = (svgEl, progress, nowMs = 0) => {
    if (!svgEl) return;
    const simType = svgEl.dataset.uxSimType || 'tbone_green';
    const spec = KNIA_SIM_SPECS[simType] || KNIA_SIM_SPECS.tbone_green;
    const preU = Math.min(1, progress / KNIA_SIM_IMPACT_T);
    const postU = progress > KNIA_SIM_IMPACT_T
      ? Math.min(1, (progress - KNIA_SIM_IMPACT_T) / (KNIA_SIM_SETTLE_T - KNIA_SIM_IMPACT_T))
      : 0;
    const settle = simSmoothStep(0, 1, postU) * 1.1;

    const dynEl = svgEl.querySelector('[data-sim-dyn]');
    if (dynEl) {
      const autoPlay = svgEl.dataset.uxSimPlaying === 'true';
      const entryAlpha = autoPlay && progress < 0.06 ? simSmoothStep(0, 0.06, progress) : 1;
      dynEl.setAttribute('opacity', entryAlpha.toFixed(2));
    }

    const endDistA = spec.stopFracA !== undefined ? spec.lutA.total * spec.stopFracA : (spec.stopA ?? 0);
    const moveRatioA = spec.decelA ? simApproachCurve(preU) : preU;
    const distA = spec.stationaryA ? 0 : moveRatioA * endDistA + settle;
    const poseA = sampleSimLut(spec.lutA, distA);
    const carDegA = spec.reverseA ? poseA.deg + 180 : poseA.deg;

    const endDistB = spec.stopFracB !== undefined ? spec.lutB.total * spec.stopFracB : (spec.stopB ?? 0);
    const distB = preU * endDistB + settle * 0.6;
    const poseB = sampleSimLut(spec.lutB, distB);
    const carDegB = spec.pedB ? 0 : poseB.deg;

    const carAEl = svgEl.querySelector('[data-sim-car-a]');
    const badgeAEl = svgEl.querySelector('[data-sim-badge-a]');
    const brakeAEl = svgEl.querySelector('[data-sim-brake-a]');
    const revAEl = svgEl.querySelector('[data-sim-rev-a]');
    if (carAEl) carAEl.setAttribute('transform', `translate(${poseA.x.toFixed(1)}, ${poseA.y.toFixed(1)}) rotate(${carDegA.toFixed(1)})`);
    if (badgeAEl) badgeAEl.setAttribute('transform', `translate(${spec.reverseA ? '3.5' : '-4.4'}, 0) rotate(${(-carDegA).toFixed(1)})`);
    if (brakeAEl) {
      const braking = spec.stationaryA || (spec.decelA && preU >= 0.65) || progress >= KNIA_SIM_IMPACT_T;
      brakeAEl.setAttribute('opacity', braking ? '1' : '0.45');
    }
    if (revAEl) revAEl.setAttribute('opacity', spec.reverseA ? '0.95' : '0');

    const carBEl = svgEl.querySelector('[data-sim-car-b]');
    const badgeBEl = svgEl.querySelector('[data-sim-badge-b]');
    if (carBEl) carBEl.setAttribute('transform', `translate(${poseB.x.toFixed(1)}, ${poseB.y.toFixed(1)}) rotate(${carDegB.toFixed(1)})`);
    if (badgeBEl) badgeBEl.setAttribute('transform', spec.pedB ? 'translate(0, 0)' : `translate(-4.4, 0) rotate(${(-carDegB).toFixed(1)})`);

    const blinkOn = progress >= 1.0 ? '0.82' : (Math.sin(nowMs * 0.014) > 0 ? '0.95' : '0.18');
    svgEl.querySelectorAll('[data-sim-blink-a]').forEach((el) => el.setAttribute('opacity', spec.blinkA ? blinkOn : '0'));
    svgEl.querySelectorAll('[data-sim-blink-b]').forEach((el) => el.setAttribute('opacity', spec.blinkB ? blinkOn : '0'));

    if (spec.breachY !== undefined) {
      const breachEl = svgEl.querySelector('[data-sim-breach]');
      if (breachEl) breachEl.setAttribute('opacity', poseB.y + 22 >= spec.breachY ? '0.92' : '0.22');
    }

    const updateRibbon = (rbSelector, chPrefix, lut, dist, hidden, halfW = 10) => {
      const rbEl = svgEl.querySelector(rbSelector);
      if (rbEl) {
        if (hidden) {
          rbEl.setAttribute('d', '');
        } else {
          const ribStart = Math.min(lut.total - 6, dist + (halfW <= 6 ? 6 : 15));
          rbEl.setAttribute('d', buildRibbonPolyOnLut(lut, ribStart, lut.total, halfW));
        }
      }
      const ribStart = dist + (halfW <= 6 ? 6 : 15);
      const ribLen = Math.max(0, lut.total - ribStart);
      const flow = (dist * 0.35) % KNIA_SIM_CHEV_STEP;
      for (let i = 0; i < KNIA_SIM_SLOT_COUNT; i += 1) {
        const chEl = svgEl.querySelector(`[data-sim-ch-${chPrefix}="${i}"]`);
        if (!chEl) continue;
        const sLocal = flow + i * KNIA_SIM_CHEV_STEP;
        if (hidden || sLocal <= 4 || sLocal >= ribLen - 4) {
          chEl.setAttribute('opacity', '0');
          continue;
        }
        const fadeIn = simSmoothStep(4, 22, sLocal);
        const fadeOut = 1 - simSmoothStep(ribLen * 0.40, ribLen - 4, sLocal);
        const alpha = fadeIn * fadeOut * 0.54;
        if (alpha <= 0.01) {
          chEl.setAttribute('opacity', '0');
          continue;
        }
        const cPt = sampleSimLut(lut, ribStart + sLocal);
        chEl.setAttribute('transform', `translate(${cPt.x.toFixed(1)}, ${cPt.y.toFixed(1)}) rotate(${cPt.deg.toFixed(1)})`);
        chEl.setAttribute('opacity', alpha.toFixed(2));
      }
    };

    updateRibbon('[data-sim-rb-a]', 'a', spec.lutA, distA, Boolean(spec.stationaryA), 10);
    updateRibbon('[data-sim-rb-b]', 'b', spec.lutB, distB, false, spec.pedB ? 5.5 : 10);

    const impEl = svgEl.querySelector('[data-sim-impact]');
    const impR1 = svgEl.querySelector('[data-sim-imp-r1]');
    const impR2 = svgEl.querySelector('[data-sim-imp-r2]');
    if (impEl && impR1 && impR2) {
      if (progress < KNIA_SIM_IMPACT_T) {
        impEl.setAttribute('opacity', '0');
      } else {
        const age = Math.min(1, (progress - KNIA_SIM_IMPACT_T) / (1 - KNIA_SIM_IMPACT_T));
        const ease = 1 - Math.pow(1 - age, 2.2);
        impEl.setAttribute('opacity', '1');
        impR1.setAttribute('r', (6 + ease * 17).toFixed(1));
        impR1.setAttribute('opacity', ((1 - age) * 0.90).toFixed(2));
        const age2 = Math.max(0, Math.min(1, (age - 0.16) / 0.84));
        const ease2 = 1 - Math.pow(1 - age2, 2.2);
        impR2.setAttribute('r', (9 + ease2 * 23).toFixed(1));
        impR2.setAttribute('opacity', (age > 0.16 ? (1 - age2) * 0.55 : 0).toFixed(2));
      }
    }
  };

  const isSimReducedMotion = () => (
    document.documentElement.dataset.reducedMotion === 'true'
    || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  const stopScenarioSimulation = (svgEl) => {
    if (!svgEl) return;
    const state = kniaSimStates.get(svgEl);
    if (state?.rafId) cancelAnimationFrame(state.rafId);
    svgEl.dataset.uxSimPlaying = 'false';
    kniaSimStates.set(svgEl, { progress: 1.0, rafId: 0 });
    applyScenarioSimFrame(svgEl, 1.0, performance.now());
  };

  const playScenarioSimulation = (svgEl, { force = false } = {}) => {
    if (!svgEl) return;
    const prev = kniaSimStates.get(svgEl);
    if (prev?.rafId) cancelAnimationFrame(prev.rafId);
    if (!force && (isSimReducedMotion() || svgEl.closest('[hidden]'))) {
      stopScenarioSimulation(svgEl);
      return;
    }
    const state = { progress: 0.0, holdMs: 0, lastTs: performance.now(), rafId: 0 };
    svgEl.dataset.uxSimPlaying = 'true';
    kniaSimStates.set(svgEl, state);
    applyScenarioSimFrame(svgEl, 0.0, state.lastTs);
    const shouldLoop = () => svgEl.dataset.uxSimLoop === 'true' && !isSimReducedMotion();
    const tick = (now) => {
      if (!svgEl.isConnected || svgEl.closest('[hidden]')) {
        svgEl.dataset.uxSimPlaying = 'false';
        state.rafId = 0;
        return;
      }
      const dt = Math.min(48, now - state.lastTs);
      state.lastTs = now;
      if (state.progress < 1.0) {
        state.progress = Math.min(1.0, state.progress + dt / KNIA_SIM_PLAY_MS);
        applyScenarioSimFrame(svgEl, state.progress, now);
        if (state.progress < 1.0 || shouldLoop()) {
          state.rafId = requestAnimationFrame(tick);
        } else {
          svgEl.dataset.uxSimPlaying = 'false';
          state.rafId = 0;
        }
        return;
      }
      if (!shouldLoop()) {
        svgEl.dataset.uxSimPlaying = 'false';
        state.rafId = 0;
        return;
      }
      state.holdMs += dt;
      if (state.holdMs < KNIA_SIM_LOOP_HOLD_MS) {
        applyScenarioSimFrame(svgEl, 1.0, now);
      } else {
        state.progress = 0.0;
        state.holdMs = 0;
        applyScenarioSimFrame(svgEl, 0.0, now);
      }
      state.rafId = requestAnimationFrame(tick);
    };
    state.rafId = requestAnimationFrame(tick);
  };

  const mountScenarioSimulations = (rootEl) => {
    if (!rootEl) return;
    rootEl.querySelectorAll('svg[data-ux-sim-type]').forEach((svgEl) => {
      if (svgEl.dataset.uxSimAuto === 'true') {
        playScenarioSimulation(svgEl, { force: false });
      } else {
        applyScenarioSimFrame(svgEl, 1.0, performance.now());
      }
    });
  };

  const buildScenarioSimulationSvg = (ch, { animated = true, loop = false } = {}) => {
    ensureKniaSimDefs();
    const sim = KNIA_SIM_SPECS[ch.simType] ? ch.simType : 'tbone_green';
    const spec = KNIA_SIM_SPECS[sim];
    const chevSlots = (prefix) => Array.from({ length: KNIA_SIM_SLOT_COUNT }, (_, i) => (
      `<use data-sim-ch-${prefix}="${i}" href="#ux-knia-chevron" opacity="0" />`
    )).join('');
    const poseA = sampleSimLut(spec.lutA, spec.stationaryA ? 0 : (spec.stopFracA !== undefined ? spec.lutA.total * spec.stopFracA : spec.stopA) + 1.1);
    const carDegA = spec.reverseA ? poseA.deg + 180 : poseA.deg;
    const poseB = sampleSimLut(spec.lutB, (spec.stopFracB !== undefined ? spec.lutB.total * spec.stopFracB : spec.stopB) + 0.66);
    const carDegB = spec.pedB ? 0 : poseB.deg;
    const rbStartA = Math.min(spec.lutA.total - 6, poseA.dist + 15);
    const rbPathA = spec.stationaryA ? '' : buildRibbonPolyOnLut(spec.lutA, rbStartA, spec.lutA.total, 10);
    const rbStartB = Math.min(spec.lutB.total - 6, poseB.dist + (spec.pedB ? 6 : 15));
    const rbPathB = buildRibbonPolyOnLut(spec.lutB, rbStartB, spec.lutB.total, spec.pedB ? 5.5 : 10);
    const [impX, impY] = spec.impact;
    const viewBox = spec.viewBox || '50 -20 220 220';
    const blinkCyA = spec.blinkA === 'right' ? 7.6 : -7.6;
    const blinkRCyA = spec.blinkA === 'right' ? 7.2 : -7.2;

    return `
      <svg viewBox="${esc(viewBox)}" preserveAspectRatio="xMidYMid meet" class="ux-as-sim__svg" data-ux-sim-type="${esc(sim)}" data-ux-sim-auto="${animated ? 'true' : 'false'}" data-ux-sim-loop="${loop ? 'true' : 'false'}" fill="none" aria-hidden="true">
        ${spec.envHtml}
        <g data-sim-dyn>
          <path data-sim-rb-a d="${rbPathA}" fill="${spec.gradA}" />
          ${chevSlots('a')}
          <path data-sim-rb-b d="${rbPathB}" fill="${spec.gradB}" />
          ${chevSlots('b')}

          <g data-sim-car-b transform="translate(${poseB.x.toFixed(1)}, ${poseB.y.toFixed(1)}) rotate(${carDegB.toFixed(1)})">
            <use href="${spec.pedB ? '#ux-knia-ped-b' : '#ux-knia-car-b-body'}" />
            ${spec.pedB ? '' : `
              <circle data-sim-blink-b cx="19.5" cy="-7.6" r="2.2" fill="var(--ux-sim-impact-core)" opacity="${spec.blinkB ? '0.82' : '0'}" />
              <circle data-sim-blink-b cx="-19.5" cy="-7.2" r="2.0" fill="var(--ux-sim-impact-core)" opacity="${spec.blinkB ? '0.82' : '0'}" />
            `}
            <g data-sim-badge-b transform="${spec.pedB ? 'translate(0, 0)' : `translate(-4.4, 0) rotate(${(-carDegB).toFixed(1)})`}">
              <circle r="${spec.pedB ? '5.4' : '6'}" fill="var(--ux-sim-party-b-solid)" />
              <text x="0" y="0.4" text-anchor="middle" dominant-baseline="central" class="ux-as-sim__badge-text">B</text>
            </g>
          </g>

          <g data-sim-car-a transform="translate(${poseA.x.toFixed(1)}, ${poseA.y.toFixed(1)}) rotate(${carDegA.toFixed(1)})">
            <use href="#ux-knia-car-a-body" />
            <rect data-sim-brake-a x="-21.4" y="-5.6" width="1.5" height="11.2" rx="0.75" fill="var(--ux-sim-sig-red)" opacity="${spec.stationaryA || spec.decelA ? '1' : '0.45'}" />
            <g data-sim-rev-a opacity="${spec.reverseA ? '0.95' : '0'}">
              <rect x="-21.8" y="-5.0" width="1.6" height="2.6" rx="0.7" fill="var(--ux-sim-badge-text)" />
              <rect x="-21.8" y="2.4" width="1.6" height="2.6" rx="0.7" fill="var(--ux-sim-badge-text)" />
            </g>
            <circle data-sim-blink-a cx="19.5" cy="${blinkCyA}" r="2.2" fill="var(--ux-sim-impact-core)" opacity="${spec.blinkA ? '0.82' : '0'}" />
            <circle data-sim-blink-a cx="-19.5" cy="${blinkRCyA}" r="2.0" fill="var(--ux-sim-impact-core)" opacity="${spec.blinkA ? '0.82' : '0'}" />
            <g data-sim-badge-a transform="translate(${spec.reverseA ? '3.5' : '-4.4'}, 0) rotate(${(-carDegA).toFixed(1)})">
              <circle r="6" fill="var(--ux-sim-party-a-solid)" />
              <text x="0" y="0.4" text-anchor="middle" dominant-baseline="central" class="ux-as-sim__badge-text">A</text>
            </g>
          </g>

          <g data-sim-impact transform="translate(${impX}, ${impY})" opacity="1">
            <circle data-sim-imp-r1 r="23" fill="url(#ux-knia-impact-wave)" opacity="0" />
            <circle data-sim-imp-r2 r="32" fill="url(#ux-knia-impact-wave)" opacity="0" />
            <circle r="9.5" fill="url(#ux-knia-impact-core)" />
          </g>
        </g>
      </svg>
    `;
  };

  let condThumbTipEl = null;

  const getCondThumbTipEl = () => {
    if (condThumbTipEl && condThumbTipEl.isConnected) return condThumbTipEl;
    const tip = document.createElement('div');
    tip.className = 'ux-cond-thumb-tip';
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
    document.body.appendChild(tip);
    condThumbTipEl = tip;
    return tip;
  };

  const renderCondStatementBlockHtml = (stmt) => `
    <div class="ux-cond-thumb-tip__stmt" data-party="${esc(stmt.party || 'insured')}">
      <span class="ux-cond-thumb-tip__stmt-title">${esc(stmt.title || 'Party statement')}</span>
      <p class="ux-cond-thumb-tip__stmt-quote">${esc(stmt.quote || '')}</p>
    </div>
  `;

  const showCondThumbTip = (btn, payload = null) => {
    if (!btn) return;
    const tip = getCondThumbTipEl();
    const status = payload?.status || btn.dataset.status || 'match';
    const matchSource = payload?.matchSource || btn.dataset.matchSource || (status === 'match' ? 'video' : 'none');
    const cam = Math.max(1, Math.min(4, Number(payload?.cam ?? btn.dataset.uxCondCam) || 1));
    const time = payload?.time || btn.dataset.uxCondTime || '12.4';
    const stmt = payload?.statement || null;
    const camShort = ctx.fn.getCamShortName(cam);

    let mode = 'video';
    if (status === 'unmatch' || status === 'unknown') {
      mode = 'reason';
    } else if (matchSource === 'statement' && stmt) {
      mode = 'statement';
    } else if (matchSource === 'both' && stmt) {
      mode = 'both';
    }
    tip.dataset.mode = mode;

    if (mode === 'reason') {
      const statusTitle = status === 'unknown' ? 'Unknown' : 'Unmatch';
      tip.innerHTML = `
        <div class="ux-cond-thumb-tip__head">
          <span class="ux-cond-thumb-tip__status" data-status="${esc(status)}">
            <span class="ux-cond-thumb-tip__dot" aria-hidden="true"></span>
            <span>${statusTitle}</span>
          </span>
          <span class="ux-cond-thumb-tip__sub">AI reasoning</span>
        </div>
        <p class="ux-cond-thumb-tip__reason">${esc(payload?.aiReason || 'Visual verification inconclusive for this criterion.')}</p>
      `;
    } else if (mode === 'statement') {
      tip.innerHTML = `
        <div class="ux-cond-thumb-tip__head">
          <span class="ux-cond-thumb-tip__status" data-status="match">
            <span class="ux-cond-thumb-tip__dot" aria-hidden="true"></span>
            <span>Field report</span>
          </span>
          <span class="ux-cond-thumb-tip__sub">${esc(stmt.roleLabel || 'Report')}</span>
        </div>
        ${renderCondStatementBlockHtml(stmt)}
      `;
    } else if (mode === 'both') {
      tip.innerHTML = `
        <div class="ux-cond-thumb-tip__media">
          <img class="ux-cond-thumb-tip__img" src="./assets/video-thumbs/cam-0${cam}.jpg" alt="" decoding="async" />
        </div>
        <div class="ux-cond-thumb-tip__meta">
          <span class="ux-cond-thumb-tip__cam" data-ux-tip-cam>${esc(camShort)}</span>
          <span class="ux-num" data-ux-tip-time>${esc(`0:${time}`)}</span>
        </div>
        <div class="ux-cond-thumb-tip__divider" aria-hidden="true"></div>
        <div class="ux-cond-thumb-tip__head">
          <span class="ux-cond-thumb-tip__status" data-status="match">
            <span class="ux-cond-thumb-tip__dot" aria-hidden="true"></span>
            <span>Field report</span>
          </span>
          <span class="ux-cond-thumb-tip__sub">${esc(stmt.roleLabel || 'Report')}</span>
        </div>
        ${renderCondStatementBlockHtml(stmt)}
      `;
    } else {
      tip.innerHTML = `
        <div class="ux-cond-thumb-tip__media">
          <img class="ux-cond-thumb-tip__img" src="./assets/video-thumbs/cam-0${cam}.jpg" alt="" decoding="async" />
        </div>
        <div class="ux-cond-thumb-tip__meta">
          <span class="ux-cond-thumb-tip__cam" data-ux-tip-cam>${esc(camShort)}</span>
          <span class="ux-num" data-ux-tip-time>${esc(`0:${time}`)}</span>
        </div>
      `;
    }

    tip.hidden = false;
    tip.dataset.open = 'false';
    const r = btn.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const tipW = tipRect.width || (mode === 'video' ? 184 : 264);
    const tipH = tipRect.height || (mode === 'video' ? 132 : 120);
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const left = Math.max(8, Math.min(vw - tipW - 8, r.left + (r.width - tipW) / 2));
    const aboveTop = r.top - tipH - 8;
    const top = aboveTop >= 8 ? aboveTop : Math.min(vh - tipH - 8, r.bottom + 8);
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
    requestAnimationFrame(() => {
      if (tip.isConnected && !tip.hidden) tip.dataset.open = 'true';
    });
  };

  const hideCondThumbTip = () => {
    if (!condThumbTipEl) return;
    condThumbTipEl.dataset.open = 'false';
    condThumbTipEl.hidden = true;
  };

  ctx.fn.KNIA_SIM_PLAY_MS = KNIA_SIM_PLAY_MS;
  ctx.fn.isSimReducedMotion = isSimReducedMotion;
  ctx.fn.stopScenarioSimulation = stopScenarioSimulation;
  ctx.fn.playScenarioSimulation = playScenarioSimulation;
  ctx.fn.mountScenarioSimulations = mountScenarioSimulations;
  ctx.fn.buildScenarioSimulationSvg = buildScenarioSimulationSvg;
  ctx.fn.showCondThumbTip = showCondThumbTip;
  ctx.fn.hideCondThumbTip = hideCondThumbTip;
}
