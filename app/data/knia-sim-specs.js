export const createSimPathLut = (segs) => {
    const lut = [];
    let total = 0;
    const push = (x, y, deg) => {
      const prev = lut[lut.length - 1];
      if (prev) total += Math.hypot(x - prev.x, y - prev.y);
      lut.push({ x, y, deg, dist: total });
    };
    segs.forEach((seg) => {
      const kind = seg[0];
      if (kind === 'line') {
        const [, x0, y0, x1, y1, n = 12] = seg;
        const deg = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
        for (let i = (lut.length ? 1 : 0); i <= n; i += 1) {
          const f = i / n;
          push(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, deg);
        }
      } else if (kind === 'quad') {
        const [, x0, y0, cx, cy, x1, y1, n = 40] = seg;
        for (let i = (lut.length ? 1 : 0); i <= n; i += 1) {
          const t = i / n;
          const o = 1 - t;
          const x = o * o * x0 + 2 * o * t * cx + t * t * x1;
          const y = o * o * y0 + 2 * o * t * cy + t * t * y1;
          const dx = 2 * o * (cx - x0) + 2 * t * (x1 - cx);
          const dy = 2 * o * (cy - y0) + 2 * t * (y1 - cy);
          push(x, y, (Math.atan2(dy, dx) * 180) / Math.PI);
        }
      } else if (kind === 'cubic') {
        const [, x0, y0, x1, y1, x2, y2, x3, y3, n = 44] = seg;
        for (let i = (lut.length ? 1 : 0); i <= n; i += 1) {
          const t = i / n;
          const o = 1 - t;
          const x = o * o * o * x0 + 3 * o * o * t * x1 + 3 * o * t * t * x2 + t * t * t * x3;
          const y = o * o * o * y0 + 3 * o * o * t * y1 + 3 * o * t * t * y2 + t * t * t * y3;
          const dx = 3 * o * o * (x1 - x0) + 6 * o * t * (x2 - x1) + 3 * t * t * (x3 - x2);
          const dy = 3 * o * o * (y1 - y0) + 6 * o * t * (y2 - y1) + 3 * t * t * (y3 - y2);
          push(x, y, (Math.atan2(dy, dx) * 180) / Math.PI);
        }
      } else if (kind === 'arc') {
        const [, cx, cy, r, d0, d1, n = 48] = seg;
        const sign = d1 >= d0 ? 1 : -1;
        for (let i = (lut.length ? 1 : 0); i <= n; i += 1) {
          const a = ((d0 + (d1 - d0) * (i / n)) * Math.PI) / 180;
          push(cx + r * Math.cos(a), cy + r * Math.sin(a), (Math.atan2(sign * Math.cos(a), -sign * Math.sin(a)) * 180) / Math.PI);
        }
      }
    });
    lut.total = total;
    return lut;
  };

export const KNIA_SIM_SPECS = (() => {
    const arrowE = (x, y) => `<path d="M ${x - 7} ${y - 0.7} H ${x + 4.2} L ${x + 1.6} ${y - 3.4} L ${x + 2.6} ${y - 4.3} L ${x + 8.5} ${y} L ${x + 2.6} ${y + 4.3} L ${x + 1.6} ${y + 3.4} L ${x + 4.2} ${y + 0.7} H ${x - 7} Z" fill="var(--ux-sim-arrow)" />`;
    const arrowS = (x, y) => `<path d="M ${x - 0.7} ${y - 7} V ${y + 4.2} L ${x - 3.4} ${y + 1.6} L ${x - 4.3} ${y + 2.6} L ${x} ${y + 8.5} L ${x + 4.3} ${y + 2.6} L ${x + 3.4} ${y + 1.6} L ${x + 0.7} ${y + 4.2} V ${y - 7} Z" fill="var(--ux-sim-arrow)" />`;

    const rbDashes = Array.from({ length: 12 }, (_, i) => {
      const a = (i * 30 * Math.PI) / 180;
      const x = +(122 + 56 * Math.cos(a)).toFixed(1);
      const y = +(90 + 56 * Math.sin(a)).toFixed(1);
      return `<rect x="${x - 3.5}" y="${y - 0.9}" width="7" height="1.8" rx="0.9" transform="rotate(${i * 30 + 90} ${x} ${y})" />`;
    }).join('');

    return {
      narrow_road: {
        viewBox: '50 -20 220 220',
        lutA: createSimPathLut([['line', 32, 102, 288, 90, 24]]),
        lutB: createSimPathLut([['line', 288, 78, 32, 90, 24]]),
        stopA: 110, stopB: 110, decelA: true,
        gradA: 'url(#ux-knia-a-e)', gradB: 'url(#ux-knia-b-nw)',
        impact: [160, 90],
        envHtml: `<g mask="url(#ux-knia-road-mask)">
          <rect x="0" y="55" width="320" height="70" fill="url(#ux-knia-asphalt-grad)" />
          ${arrowE(86, 102)}<g transform="rotate(180 234 78)">${arrowE(234, 78)}</g>
        </g>`,
      },
      tbone_green: {
        viewBox: '50 -20 220 220',
        lutA: createSimPathLut([['line', 42, 108, 304, 108, 16]]),
        lutB: createSimPathLut([['line', 142, -32, 142, 244, 24]]),
        stopA: 68.5,
        stopB: 134,
        decelA: true,
        gradA: 'url(#ux-knia-a-e)',
        gradB: 'url(#ux-knia-b-s)',
        impact: [132.5, 108],
        breachY: 34,
        envHtml: `
          <use href="#ux-knia-cross-grid" />
          <rect x="126" y="34" width="32" height="2" rx="1" fill="var(--ux-sim-stopbar)" />
          <rect data-sim-breach x="125" y="33.4" width="34" height="3.2" rx="1.6" fill="var(--ux-sim-sig-red)" opacity="0.22" />
          ${arrowE(76, 108)}${arrowS(142, 20)}
          <use href="#ux-knia-sig-green" transform="translate(88, 146)" />
          <use href="#ux-knia-sig-red" transform="translate(96, 28)" />
        `,
      },
      tbone_red: {
        viewBox: '50 -20 220 220',
        lutA: createSimPathLut([['line', 58, 108, 304, 108, 16]]),
        lutB: createSimPathLut([['line', 142, -32, 142, 244, 24]]),
        stopA: 84,
        stopB: 108.5,
        gradA: 'url(#ux-knia-a-e)',
        gradB: 'url(#ux-knia-b-s)',
        impact: [142, 98.5],
        breachY: 34,
        envHtml: `
          <use href="#ux-knia-cross-grid" />
          <rect x="126" y="-70" width="32" height="104" fill="url(#ux-knia-red-corridor)" mask="url(#ux-knia-road-mask)" />
          <rect x="126" y="34" width="32" height="2" rx="1" fill="var(--ux-sim-stopbar)" />
          <rect data-sim-breach x="125" y="33.4" width="34" height="3.2" rx="1.6" fill="var(--ux-sim-sig-red)" opacity="0.26" />
          ${arrowE(76, 108)}${arrowS(142, 20)}
          <use href="#ux-knia-sig-green" transform="translate(88, 146)" />
          <use href="#ux-knia-sig-red" transform="translate(96, 28)" />
        `,
      },
      lane_cutin: {
        viewBox: '54 -20 220 220',
        lutA: createSimPathLut([['line', 40, 123, 304, 123, 16]]),
        lutB: createSimPathLut([
          ['line', 34, 57, 94, 57, 12],
          ['cubic', 94, 57, 152, 57, 158, 118, 224, 123, 40],
          ['line', 224, 123, 304, 123, 12],
        ]),
        stopA: 108.8,
        stopFracB: 0.57,
        decelA: true,
        gradA: 'url(#ux-knia-a-e)',
        gradB: 'url(#ux-knia-b-e)',
        impact: [169, 115],
        envHtml: `
          <use href="#ux-knia-highway-grid" />
          ${arrowE(74, 57)}${arrowE(74, 123)}${arrowE(254, 123)}
        `,
      },
      rear_end: {
        viewBox: '74 -20 220 220',
        lutA: createSimPathLut([['line', 220, 123, 286, 123, 4]]),
        lutB: createSimPathLut([['line', 46, 123, 276, 123, 16]]),
        stopA: 0,
        stopB: 130,
        stationaryA: true,
        gradA: 'url(#ux-knia-a-e)',
        gradB: 'url(#ux-knia-b-e)',
        impact: [198, 123],
        envHtml: `
          <use href="#ux-knia-highway-grid" />
          <g fill="var(--ux-sim-marking)" mask="url(#ux-knia-road-mask)">
            <rect x="264" y="32" width="12" height="5" rx="1" />
            <rect x="264" y="46" width="12" height="5" rx="1" />
            <rect x="264" y="60" width="12" height="5" rx="1" />
            <rect x="264" y="74" width="12" height="5" rx="1" />
            <rect x="264" y="102" width="12" height="5" rx="1" />
            <rect x="264" y="116" width="12" height="5" rx="1" />
            <rect x="264" y="130" width="12" height="5" rx="1" />
            <rect x="264" y="144" width="12" height="5" rx="1" />
          </g>
          <rect x="256" y="94" width="2" height="58" rx="1" fill="var(--ux-sim-stopbar)" />
          ${arrowE(96, 123)}
        `,
      },
      left_turn: {
        viewBox: '56 -20 220 220',
        lutA: createSimPathLut([['line', 34, 108, 304, 108, 16]]),
        lutB: createSimPathLut([
          ['line', 286, 72, 210, 72, 16],
          ['quad', 210, 72, 142, 72, 142, 174, 48],
          ['line', 142, 174, 142, 244, 12],
        ]),
        stopA: 84.8,
        stopB: 131.2,
        decelA: true,
        blinkB: 'left',
        gradA: 'url(#ux-knia-a-e)',
        gradB: 'url(#ux-knia-b-curve)',
        impact: [141, 104],
        envHtml: `
          <use href="#ux-knia-cross-grid" />
          <rect x="214" y="56" width="2" height="32" rx="1" fill="var(--ux-sim-stopbar)" />
          ${arrowE(76, 108)}
          <path d="M 250 71.3 V 72.7 H 235.5 Q 229.7 72.7 229.7 78.5 V 81.2 L 232.2 78.7 L 233.2 79.6 L 229 85.2 L 224.8 79.6 L 225.8 78.7 L 228.3 81.2 V 78.5 Q 228.3 71.3 235.5 71.3 Z" fill="var(--ux-sim-arrow)" />
          <use href="#ux-knia-sig-green" transform="translate(88, 146)" />
          <g transform="translate(230, 28)">
            <use href="#ux-knia-sig-green" />
            <rect x="19" y="-6.5" width="13" height="13" rx="3.2" fill="url(#ux-knia-turn-sign)" />
            <path d="M 27.6 3.2 V -2.0 H 24.4 L 25.8 -0.6 L 25.0 0.2 L 21.8 -2.6 L 25.0 -5.4 L 25.8 -4.6 L 24.4 -3.2 H 28.8 V 3.2 Z" fill="var(--ux-sim-badge-text)" />
          </g>
        `,
      },
      roundabout: {
        viewBox: '34 -20 220 220',
        lutA: createSimPathLut([['arc', 122, 90, 68, 96, -46, 48]]),
        lutB: createSimPathLut([
          ['line', 290, 70, 214, 70, 14],
          ['quad', 214, 70, 190, 70, 172, 34, 24],
        ]),
        stopFracA: 0.626,
        stopFracB: 0.60,
        decelA: true,
        gradA: 'url(#ux-knia-a-ccw)',
        gradB: 'url(#ux-knia-b-nw)',
        impact: [192, 75],
        envHtml: `
          <g mask="url(#ux-knia-road-mask)">
            <path d="M 174 50 H 320 V 130 H 174 Z" fill="url(#ux-knia-asphalt-grad)" />
            <circle cx="122" cy="90" r="84" fill="url(#ux-knia-asphalt-grad)" />
            <circle cx="122" cy="90" r="28" fill="var(--ux-sim-stage-bg)" />
            <g fill="var(--ux-sim-marking)">${rbDashes}</g>
            <g fill="var(--ux-sim-centerline)" fill-opacity="0.58">
              <rect x="218" y="88.4" width="102" height="1.1" rx="0.55" />
              <rect x="218" y="91.0" width="102" height="1.1" rx="0.55" />
            </g>
            <g fill="var(--ux-sim-stopbar)">
              <rect x="208" y="56" width="2" height="6" rx="1" />
              <rect x="208" y="66" width="2" height="6" rx="1" />
              <rect x="208" y="76" width="2" height="6" rx="1" />
            </g>
          </g>
          <path d="M 250 69.3 H 238.8 L 241.4 66.6 L 240.4 65.7 L 234.5 70 L 240.4 74.3 L 241.4 73.4 L 238.8 70.7 H 250 Z" fill="var(--ux-sim-arrow)" />
        `,
      },
      uturn: {
        viewBox: '48 -20 220 220',
        lutA: createSimPathLut([['line', 34, 148, 304, 148, 16]]),
        lutB: createSimPathLut([
          ['line', 284, 76, 168, 76, 16],
          ['arc', 168, 112, 36, -90, -270, 40],
          ['line', 168, 148, 286, 148, 14],
        ]),
        stopA: 72.3,
        stopFracB: 0.59,
        decelA: true,
        blinkB: 'left',
        gradA: 'url(#ux-knia-a-e)',
        gradB: 'url(#ux-knia-b-uturn)',
        impact: [128, 142],
        envHtml: `
          <g mask="url(#ux-knia-road-mask)">
            <rect x="0" y="22" width="320" height="144" fill="url(#ux-knia-asphalt-grad)" />
            <g fill="var(--ux-sim-centerline)" fill-opacity="0.60">
              <rect x="0" y="92.6" width="124" height="1.1" rx="0.55" />
              <rect x="0" y="95.3" width="124" height="1.1" rx="0.55" />
              <rect x="196" y="92.6" width="124" height="1.1" rx="0.55" />
              <rect x="196" y="95.3" width="124" height="1.1" rx="0.55" />
            </g>
            <g fill="var(--ux-sim-marking)">
              <rect x="132" y="93.6" width="14" height="2" rx="1" />
              <rect x="154" y="93.6" width="14" height="2" rx="1" />
              <rect x="176" y="93.6" width="14" height="2" rx="1" />
              <rect x="24" y="58" width="18" height="1.5" rx="0.75" />
              <rect x="82" y="58" width="18" height="1.5" rx="0.75" />
              <rect x="220" y="58" width="18" height="1.5" rx="0.75" />
              <rect x="24" y="130" width="18" height="1.5" rx="0.75" />
              <rect x="220" y="130" width="18" height="1.5" rx="0.75" />
            </g>
          </g>
          ${arrowE(68, 148)}
          <g transform="translate(161, 11)">
            <rect x="-7" y="-7" width="14" height="14" rx="3.5" fill="url(#ux-knia-turn-sign)" />
            <path d="M 3.2 3.4 V -0.4 A 3.0 3.0 0 1 0 -2.8 -0.4 V 1.4 L -4.4 -0.2 L -5.2 0.6 L -2.2 3.8 L 0.8 0.6 L 0 -0.2 L -1.4 1.4 V -0.4 A 1.6 1.6 0 1 1 1.8 -0.4 V 3.4 Z" fill="var(--ux-sim-badge-text)" />
          </g>
        `,
      },
      parking_back: {
        viewBox: '58 -15 220 220',
        lutA: createSimPathLut([['line', 190, 138, 190, 34, 16]]),
        lutB: createSimPathLut([['line', 40, 52, 300, 52, 16]]),
        stopA: 64,
        stopB: 118.5,
        reverseA: true,
        decelA: true,
        gradA: 'url(#ux-knia-a-n)',
        gradB: 'url(#ux-knia-b-e)',
        impact: [180.5, 55],
        envHtml: `
          <g mask="url(#ux-knia-road-mask)">
            <path d="M 0 14 H 320 V 90 H 280 V 176 H 40 V 90 H 0 Z" fill="url(#ux-knia-asphalt-grad)" />
            <g fill="var(--ux-sim-marking)">
              <rect x="40" y="90" width="1.6" height="82" rx="0.8" />
              <rect x="100" y="90" width="1.6" height="82" rx="0.8" />
              <rect x="160" y="90" width="1.6" height="82" rx="0.8" />
              <rect x="220" y="90" width="1.6" height="82" rx="0.8" />
              <rect x="280" y="90" width="1.6" height="82" rx="0.8" />
            </g>
            <g fill="var(--ux-sim-centerline)" fill-opacity="0.48">
              <rect x="56" y="164" width="28" height="2.4" rx="1.2" />
              <rect x="116" y="164" width="28" height="2.4" rx="1.2" />
              <rect x="176" y="164" width="28" height="2.4" rx="1.2" />
              <rect x="236" y="164" width="28" height="2.4" rx="1.2" />
            </g>
          </g>
          ${arrowE(76, 52)}
        `,
      },
      crosswalk: {
        viewBox: '50 -14 220 220',
        lutA: createSimPathLut([
          ['line', 34, 108, 104, 108, 14],
          ['quad', 104, 108, 142, 108, 142, 174, 36],
          ['line', 142, 174, 142, 244, 12],
        ]),
        lutB: createSimPathLut([['line', 196, 136, 114, 136, 16]]),
        stopA: 86.2,
        stopB: 54,
        decelA: true,
        blinkA: 'right',
        pedB: true,
        gradA: 'url(#ux-knia-a-se)',
        gradB: 'url(#ux-knia-b-nw)',
        impact: [140, 128],
        envHtml: `
          <use href="#ux-knia-cross-grid" />
          <g fill="var(--ux-sim-marking)" opacity="0.85">
            <rect x="129" y="130" width="4" height="12" rx="1" />
            <rect x="138" y="130" width="4" height="12" rx="1" />
            <rect x="147" y="130" width="4" height="12" rx="1" />
            <rect x="169" y="130" width="4" height="12" rx="1" />
            <rect x="178" y="130" width="4" height="12" rx="1" />
            <rect x="187" y="130" width="4" height="12" rx="1" />
          </g>
          <path d="M 68 107.3 H 77.5 Q 84.7 107.3 84.7 114.5 V 117.2 L 87.2 114.7 L 88.2 115.6 L 84 121.2 L 79.8 115.6 L 80.8 114.7 L 83.3 117.2 V 114.5 Q 83.3 108.7 77.5 108.7 H 68 Z" fill="var(--ux-sim-arrow)" />
          <use href="#ux-knia-sig-green" transform="translate(88, 146)" />
          <g transform="translate(208, 144)">
            <circle cx="0" cy="0" r="6" fill="url(#ux-knia-glow-green)" />
            <circle cx="0" cy="0" r="2.6" fill="var(--ux-sim-sig-green)" />
          </g>
        `,
      },
      uncontrolled: {
        viewBox: '50 -20 220 220',
        lutA: createSimPathLut([['line', 42, 108, 304, 108, 16]]),
        lutB: createSimPathLut([['line', 142, -32, 142, 244, 24]]),
        stopA: 68.5,
        stopB: 134,
        decelA: true,
        gradA: 'url(#ux-knia-a-e)',
        gradB: 'url(#ux-knia-b-s)',
        impact: [132.5, 108],
        envHtml: `
          <use href="#ux-knia-cross-grid" />
          <rect x="126" y="34" width="32" height="2" rx="1" fill="var(--ux-sim-stopbar)" />
          ${arrowE(76, 108)}${arrowS(142, 20)}
        `,
      },
    };
  })();
