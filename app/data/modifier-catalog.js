import { esc } from '../shared/formatters.js';

export const MODIFIER_CATEGORIES = {
  substantial: { key: 'substantial', label: 'Substantial', tone: 'warning' },
  severe: { key: 'severe', label: 'Severe', tone: 'danger' },
  independent: { key: 'independent', label: 'Independent', tone: 'purple' },
};

export const MODIFIER_CATEGORY_LIST = [
  MODIFIER_CATEGORIES.substantial,
  MODIFIER_CATEGORIES.severe,
  MODIFIER_CATEGORIES.independent,
];

export const EXCLUSIVE_BADGE = { label: 'Exclusive', tone: 'default' };

export const MODIFIER_CATALOG = [
  // Substantial
  {
    id: 'mod-no-turn-signal',
    reason: 'No turn signal prior to maneuver',
    category: 'substantial',
    exclusive: false,
    orGroup: null,
    points: 10,
    keywords: ['blinker', 'turn signal', 'signal', 'merge', 'cut-in', 'lane change', 'lane'],
  },
  {
    id: 'mod-speed-10',
    reason: 'Speeding (+10 to +20 km/h over limit)',
    category: 'substantial',
    exclusive: true,
    orGroup: 'speed',
    points: 10,
    keywords: ['speed', 'km/h', 'optical flow', 'velocity', 'fast'],
  },
  {
    id: 'mod-late-braking',
    reason: 'Delayed braking or lookout failure',
    category: 'substantial',
    exclusive: false,
    orGroup: null,
    points: 10,
    keywords: ['reaction', 'lookout', 'evasive', 'steering', 'braking', 'lag', 'brake'],
  },
  {
    id: 'mod-blind-spot-accel',
    reason: 'Acceleration into blind-spot gap',
    category: 'substantial',
    exclusive: false,
    orGroup: null,
    points: 10,
    keywords: ['blind-spot', 'blind spot', 'gap', 'acceleration', 'accelerate'],
  },
  {
    id: 'mod-improper-lane-pos',
    reason: 'Improper lane positioning before turn',
    category: 'substantial',
    exclusive: false,
    orGroup: null,
    points: 10,
    keywords: ['lane divider', 'inner lane', 'positioning', 'lane discipline', 'overlap'],
  },
  {
    id: 'mod-no-headlights-night',
    reason: 'Unlit headlights in low visibility',
    category: 'substantial',
    exclusive: true,
    orGroup: 'attention',
    points: 10,
    keywords: ['night', 'dusk', 'low-light', 'glare', 'headlight', 'twilight'],
  },
  {
    id: 'mod-distracted-driving',
    reason: 'Distracted driving / inattention',
    category: 'substantial',
    exclusive: true,
    orGroup: 'attention',
    points: 10,
    keywords: ['gaze', 'distract', 'inattention', 'phone'],
  },

  // Severe
  {
    id: 'mod-speed-20',
    reason: 'Excessive speeding (+20 km/h over limit)',
    category: 'severe',
    exclusive: true,
    orGroup: 'speed',
    points: 20,
    keywords: ['+20', 'excessive speed', 'reckless'],
  },
  {
    id: 'mod-red-signal-breach',
    reason: 'Clear red-light violation',
    category: 'severe',
    exclusive: true,
    orGroup: 'signal',
    points: 20,
    keywords: ['red', 'solid green', 'signal', 'stop bar', 'overhead signal'],
  },
  {
    id: 'mod-illegal-uturn',
    reason: 'Illegal U-turn across multi-lane corridor',
    category: 'severe',
    exclusive: true,
    orGroup: 'maneuver',
    points: 20,
    keywords: ['u-turn', '2-lane', 'swing', 'median'],
  },
  {
    id: 'mod-dui',
    reason: 'Driving under the influence (DUI)',
    category: 'severe',
    exclusive: true,
    orGroup: 'impairment',
    points: 20,
    keywords: ['dui', 'alcohol', 'intoxicated'],
  },
  {
    id: 'mod-unlicensed',
    reason: 'Unlicensed vehicle operation',
    category: 'severe',
    exclusive: false,
    orGroup: null,
    points: 20,
    keywords: ['unlicensed', 'license'],
  },

  // Independent
  {
    id: 'mod-obstructed-sightline',
    reason: 'Obstructed intersection sightline',
    category: 'independent',
    exclusive: false,
    orGroup: null,
    points: 5,
    keywords: ['sightline', 'pillar', 'occlusion', 'obstructed', 'visibility', 'corner'],
  },
  {
    id: 'mod-narrow-merge-taper',
    reason: 'Constrained merge taper geometry',
    category: 'independent',
    exclusive: false,
    orGroup: null,
    points: 5,
    keywords: ['taper', 'narrow', 'pocket', 'banpo', 'merge geometry'],
  },
  {
    id: 'mod-late-amber-entry',
    reason: 'Late entry during amber signal transition',
    category: 'independent',
    exclusive: false,
    orGroup: null,
    points: 10,
    keywords: ['amber', 'yellow', 'delayed oncoming', 'turn entry', 'permissive'],
  },
  {
    id: 'mod-sudden-braking',
    reason: 'Abrupt braking without hazard',
    category: 'independent',
    exclusive: true,
    orGroup: 'braking',
    points: 10,
    keywords: ['abrupt', 'sudden stop', 'unannounced stop', 'heavy braking'],
  },
  {
    id: 'mod-yield-line-breach',
    reason: 'Failure to yield at rotary or bay entrance',
    category: 'independent',
    exclusive: false,
    orGroup: null,
    points: 10,
    keywords: ['yield', 'rotary', 'roundabout', 'aisle', 'bay', 'reverse', 'backing'],
  },
  {
    id: 'mod-wide-turn-sweep',
    reason: 'Wide turn encroachment into adjacent lane',
    category: 'independent',
    exclusive: false,
    orGroup: null,
    points: 5,
    keywords: ['wide turn', 'sweep', 'outer-lane', 'encroachment'],
  },
];

export const getModifierCategoryMeta = (category) => (
  MODIFIER_CATEGORIES[category] || MODIFIER_CATEGORIES.substantial
);

export const getCatalogModifierById = (id) => (
  MODIFIER_CATALOG.find((item) => item.id === id) || null
);

export const findCatalogModifierByTitle = (title) => {
  const clean = String(title || '').trim().toLowerCase();
  if (!clean) return null;
  const exact = MODIFIER_CATALOG.find((item) => item.reason.toLowerCase() === clean);
  if (exact) return exact;
  return matchCatalogModifierForText(clean);
};

export const matchCatalogModifierForText = (text, excludeIds = new Set()) => {
  const hay = String(text || '').toLowerCase();
  if (!hay.trim()) return null;
  let best = null;
  let bestScore = 0;
  for (const item of MODIFIER_CATALOG) {
    if (excludeIds && typeof excludeIds.has === 'function' && excludeIds.has(item.id)) continue;
    let score = 0;
    if (hay.includes(item.reason.toLowerCase())) score += 10;
    for (const kw of item.keywords || []) {
      if (hay.includes(kw.toLowerCase())) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return bestScore > 0 ? best : null;
};

export const renderModifierBadgesHtml = (item) => {
  const meta = getModifierCategoryMeta(item?.category);
  const catBadge = `<ds-badge pill tone="${esc(meta.tone)}">${esc(meta.label)}</ds-badge>`;
  if (!item?.exclusive) return catBadge;
  return `${catBadge}<ds-badge pill tone="${esc(EXCLUSIVE_BADGE.tone)}">${esc(EXCLUSIVE_BADGE.label)}</ds-badge>`;
};
