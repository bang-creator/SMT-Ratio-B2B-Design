import { caseHasReadableFieldReport, getFieldReportExcerpts } from './field-report.js';

const TOPIC_STOP_WORDS = new Set([
  'with', 'that', 'from', 'into', 'this', 'when', 'line', 'inside', 'vehicle',
  'after', 'before', 'without', 'through', 'while', 'other', 'under', 'across',
  'their', 'there', 'prior', 'during', 'stated', 'driver', 'party', 'insured',
  'counterparty', 'maintained', 'confirmed', 'evidence', 'camera', 'frames',
]);

const TOPIC_SYNONYM_GROUPS = [
  ['green', 'red', 'amber', 'yellow', 'signal', 'light', 'phase', 'intersection', 'stop'],
  ['blinker', 'indicator', 'turn', 'signal', 'merge', 'cut', 'swerve', 'dashed', 'lane'],
  ['speed', 'km', 'kmh', 'accelerate', 'accelerating', 'brake', 'braked', 'stopped'],
  ['left', 'permissive', 'oncoming', 'turn', 'crosswalk', 'blocked', 'sightline'],
  ['roundabout', 'rotary', 'inner', 'outer', 'squeeze', 'divider', 'yield'],
  ['uturn', 'swing', 'radius', 'encroach', 'encroaching'],
  ['reverse', 'reversing', 'aisle', 'parking', 'bay', 'pillar'],
];

const STANCE_PAIRS = [
  {
    a: /\b(no blinker|no turn signal|inactive blinker|zero blinker|without signal|no signal|never signaled)\b/i,
    b: /\b(blinker was (?:on|lit|activated)|turn blinker was activated|signaled \d*s? ?(?:ahead|prior)|used blinker|indicated early)\b/i,
  },
  {
    a: /\b(red phase|solid red|late red|red violation|all-red|red-light|ran red|after (?:the )?red)\b/i,
    b: /\b(still yellow|amber phase|yellow light|amber light|was green|solid green|green phase|green light|green signal)\b/i,
  },
  {
    a: /\b(solid green|green phase|green light|green signal|was green)\b/i,
    b: /\b(still yellow|amber phase|yellow light|amber light)\b/i,
  },
  {
    a: /\b(steady spacing|maintained speed|steady speed|did not accelerate|flat acceleration|within (?:the )?limit)\b/i,
    b: /\b(sped up|closing the gap|accelerated|excess(?:ive)? speed|speeding)\b/i,
  },
  {
    a: /\b(encroach|encroaching|crossed lane|crossed divider|wide swing|cut[- ]in)\b/i,
    b: /\b(stayed (?:strictly )?inside|held inner|within inner lane|never crossed)\b/i,
  },
  {
    a: /\b(stopped|stationary|braked early|yielded)\b/i,
    b: /\b(moving|failed to brake|did not stop|unbraked|entered late)\b/i,
  },
];

const tokenizeTopicWords = (text) => (
  String(text || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !TOPIC_STOP_WORDS.has(w))
);

const scoreTopicOverlap = (textA, textB) => {
  const wordsA = new Set(tokenizeTopicWords(textA));
  const wordsB = new Set(tokenizeTopicWords(textB));
  let score = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) score += 2;
  }
  const lowA = String(textA || '').toLowerCase();
  const lowB = String(textB || '').toLowerCase();
  for (const grp of TOPIC_SYNONYM_GROUPS) {
    const inA = grp.some((k) => wordsA.has(k) || lowA.includes(k));
    const inB = grp.some((k) => wordsB.has(k) || lowB.includes(k));
    if (inA && inB) score += 1;
  }
  return score;
};

const detectStanceConflict = (textA, textB) => {
  const a = String(textA || '');
  const b = String(textB || '');
  return STANCE_PAIRS.some(
    ({ a: reA, b: reB }) => (reA.test(a) && reB.test(b)) || (reA.test(b) && reB.test(a))
  );
};

/** Returns true when at least one video feed is attached to the case. */
export const caseHasVideo = (c) =>
  Array.isArray(c?.videos) && c.videos.some((v) => Boolean(v && v.present));

/** Returns 'video_and_report' | 'video_only' | 'report_only'. */
export const getCaseInputMode = (c) => {
  const hasVid = caseHasVideo(c);
  const hasReport = caseHasReadableFieldReport(c);
  if (hasVid && hasReport) return 'video_and_report';
  if (hasVid) return 'video_only';
  return 'report_only';
};

/** Builds merged AI video evidence list from the selected scenario template (only when video exists). */
export const getVideoEvidenceList = (c, chart) => {
  if (!caseHasVideo(c) || !chart) return [];
  const overrides = c?.evidenceOverridesByChart?.[chart.code] || {};
  const boost = Math.min(6, Math.max(0, Number(c?.guidanceBoostByStep?.[2]) || 0));
  return (chart.evidenceTemplate || []).map((ev) => {
    const merged = overrides[ev.id] ? { ...ev, ...overrides[ev.id] } : { ...ev };
    if (!merged.manual && typeof merged.conf === 'number' && boost > 0) {
      merged.conf = Math.min(99, merged.conf + boost);
    }
    return merged;
  });
};

/** Returns adjuster-created manual facts stored under the active scenario. */
export const getManualFactsList = (c, chart) => {
  if (!chart) return [];
  return (c?.customEvidenceByChart?.[chart.code] || []).map((ev) => ({
    ...ev,
    manual: true,
    conf: null,
  }));
};

const computeStatementFactConf = (seedStr, base = 88, spread = 7) => {
  const s = String(seedStr || 'fact');
  let hash = 0;
  for (let i = 0; i < s.length; i += 1) {
    hash = ((hash * 31) + s.charCodeAt(i)) % 997;
  }
  return base + (hash % Math.max(1, spread));
};

const CATALOG_DISPUTED_QUESTION_BY_ID = {
  'e205-2': 'Did cross-traffic enter on a red light?',
  'e205-1': 'Did Vehicle A enter on a solid green signal?',
  'e252-1': 'Did counterparty signal before changing lanes?',
  'e246-2': 'Did the U-turn stay inside the inner lane?',
  'e203-1': 'Did cross-traffic enter after all-red clearance?',
  'e203-2': 'Did cross-traffic enter after all-red clearance?',
  'e221-1': 'Did the left turn yield to oncoming traffic?',
  'e221-2': 'Did the left turn yield to oncoming traffic?',
  'e263-1': 'Did the outer vehicle encroach across the rotary divider?',
  'e263-2': 'Did the outer vehicle encroach across the rotary divider?',
};

const buildDisputedQuestionTitle = (baseTitle, sources = [], evId = '') => {
  const idKey = String(evId || '').trim();
  if (idKey && CATALOG_DISPUTED_QUESTION_BY_ID[idKey]) {
    return CATALOG_DISPUTED_QUESTION_BY_ID[idKey];
  }
  const combined = `${baseTitle || ''} ${(sources || []).map((s) => `${s.title || ''} ${s.text || ''}`).join(' ')}`;
  if (/\b(red|yellow|amber|green|signal|light|phase|stop[- ]?(?:line|bar))\b/i.test(combined)) {
    return 'Which signal phase applied at stop-line entry?';
  }
  if (/\b(blinker|turn signal|indicator|cut[- ]?in|merge|merging|swerve|lane[- ]change)\b/i.test(combined)) {
    return 'Did the merging vehicle activate its turn signal?';
  }
  if (/\b(speed|km\/h|accelerat|brake|braked|closing the gap)\b/i.test(combined)) {
    return 'Did the approaching vehicle maintain legal speed?';
  }
  if (/\b(encroach|u-turn|divider|inner lane|lane 2|swing radius)\b/i.test(combined)) {
    return 'Did the vehicle stay within its designated lane?';
  }
  const trimmed = String(baseTitle || '').trim();
  if (trimmed.endsWith('?')) return trimmed;
  return `What occurred regarding ${String(trimmed || 'this event').toLowerCase()}?`;
};

const deriveOptionStanceLabel = (sources = [], fallbackTitle = '', evId = '') => {
  const combined = (sources || []).map((s) => `${s.title || ''} ${s.text || ''}`).join(' ');
  if (/\b(red phase|solid red|late red|red violation|all-red|red-light|ran red|after (?:the )?red|red[- ]runner|red locks?)\b/i.test(combined)) {
    return 'Entered after red light';
  }
  if (/\b(still yellow|amber phase|yellow light|amber light)\b/i.test(combined)) {
    return 'Entered on yellow light';
  }
  if (/\b(solid green|green phase|green light|green signal|was green)\b/i.test(combined)) {
    return 'Entered on solid green';
  }
  if (/\b(no blinker|no turn signal|inactive blinker|zero blinker|without signal|no signal|never signaled)\b/i.test(combined)) {
    return 'Changed lanes without turn signal';
  }
  if (/\b(blinker was (?:on|lit|activated)|turn blinker was activated|signaled \d*s? ?(?:ahead|prior)|used blinker|indicated early)\b/i.test(combined)) {
    return 'Activated turn signal before merge';
  }
  if (/\b(encroach|encroaching|crossed lane|crossed divider|wide swing|cut[- ]in)\b/i.test(combined)) {
    return 'Encroached across lane divider';
  }
  if (/\b(stayed (?:strictly )?inside|held inner|within inner lane|never crossed)\b/i.test(combined)) {
    return 'Stayed within inner lane';
  }
  if (/\b(sped up|closing the gap|accelerated|excess(?:ive)? speed|speeding)\b/i.test(combined)) {
    return 'Accelerated into gap';
  }
  if (/\b(steady spacing|maintained speed|steady speed|did not accelerate|flat acceleration|within (?:the )?limit)\b/i.test(combined)) {
    return 'Maintained steady speed';
  }
  const idKey = String(evId || '').trim();
  const lead = sources?.[0];
  return lead?.title || fallbackTitle || (idKey ? `Account for ${idKey}` : 'Confirmed account');
};

const applyVideoOverrideFlags = (options = []) => {
  const hasVideoOpt = options.some((o) => Boolean(o.hasVideoSource));
  const isConflictGroup = options.length > 1;
  for (const opt of options) {
    if (isConflictGroup) {
      opt.badgeLabel = null;
      opt.badgeTone = null;
    }
    opt.overridesVideo = Boolean(hasVideoOpt && !opt.hasVideoSource);
  }
  return options;
};

const toFieldReportSource = (excerpt) => ({
  kind: 'report',
  id: excerpt.id,
  party: 'adjuster',
  roleLabel: 'Field report',
  section: excerpt.section || '',
  title: excerpt.title,
  text: excerpt.text || excerpt.statement || '',
  status: excerpt.status || 'unknown',
  evidenceNote: excerpt.evidenceNote || '',
  conf: null,
});

const toVideoSource = (ev) => ({
  kind: 'video',
  id: ev.id,
  roleLabel: 'Video',
  title: ev.title,
  text: ev.supportText,
  conf: typeof ev.conf === 'number' ? ev.conf : null,
  videoEv: ev,
});

const buildStandaloneReportFact = (excerpt, { unknownNote } = {}) => {
  const source = toFieldReportSource(excerpt);
  const status = excerpt.status === 'matched' || excerpt.status === 'unmatched' ? excerpt.status : 'unknown';
  const opt = {
    id: `opt-${excerpt.id}`,
    kind: 'report',
    label: source.section || 'Field report',
    badgeLabel: status === 'matched' ? 'Matched' : (status === 'unmatched' ? 'Unmatched' : 'Unknown'),
    badgeTone: status === 'matched' ? 'green' : (status === 'unmatched' ? 'yellow' : 'default'),
    hasVideoSource: false,
    overridesVideo: false,
    conf: null,
    sources: [source],
  };
  const factConf = computeStatementFactConf(excerpt.id || excerpt.title, 82, 11);
  return {
    id: `fact-rep-${excerpt.id}`,
    factKey: `fact-rep-${excerpt.id}`,
    title: excerpt.title || 'Field report finding',
    source: 'report_group',
    sourceTag: 'Field report',
    manual: false,
    isTemplateEditable: false,
    rawVideoEv: null,
    rawManualEv: null,
    status,
    hasConflict: false,
    unknownNote: unknownNote || excerpt.evidenceNote || 'Insufficient visual detail on attached camera feeds.',
    crossCheckNote: '',
    conf: factConf,
    options: [opt],
    statementIds: [excerpt.id],
    videoIds: [],
  };
};

const groupReportOnlyExcerpts = (excerpts) => {
  const groups = [];
  for (const ex of excerpts) {
    const exText = `${ex.title} ${ex.text}`;
    let matchedGroup = null;
    let bestScore = 0;
    for (const grp of groups) {
      if (ex.factId && grp.explicitFactIds.has(ex.factId)) {
        matchedGroup = grp;
        bestScore = 99;
        break;
      }
      const grpText = grp.items.map((x) => `${x.title} ${x.text}`).join(' ');
      const score = scoreTopicOverlap(exText, grpText);
      if (score >= 3 && score > bestScore) {
        bestScore = score;
        matchedGroup = grp;
      }
    }
    if (matchedGroup) {
      matchedGroup.items.push(ex);
      if (ex.factId) matchedGroup.explicitFactIds.add(ex.factId);
    } else {
      groups.push({
        items: [ex],
        explicitFactIds: new Set(ex.factId ? [ex.factId] : []),
      });
    }
  }

  return groups.map((grp, gIdx) => {
    const items = grp.items;
    if (items.length === 1) {
      return buildStandaloneReportFact(items[0], {
        unknownNote: 'From field report · No video attached.',
      });
    }

    const clusters = [];
    for (const ex of items) {
      const sText = `${ex.title} ${ex.text}`;
      let placed = null;
      for (const cl of clusters) {
        const rep = cl[0];
        const rText = `${rep.title} ${rep.text}`;
        const explicitMismatch = (
          (ex.status === 'matched' && rep.status === 'unmatched')
          || (ex.status === 'unmatched' && rep.status === 'matched')
        );
        if (!explicitMismatch && !detectStanceConflict(sText, rText)) {
          placed = cl;
          break;
        }
      }
      if (placed) placed.push(ex);
      else clusters.push([ex]);
    }

    const leadTitle = items[0].title || `Case fact ${gIdx + 1}`;
    const groupConf = computeStatementFactConf(items.map((s) => s.id).join(':'), 84, 9);
    if (clusters.length === 1) {
      const sources = clusters[0].map(toFieldReportSource);
      return {
        id: `fact-rep-${items[0].id}`,
        factKey: `fact-rep-${items[0].id}`,
        title: leadTitle,
        source: 'report_group',
        sourceTag: 'Field report',
        manual: false,
        isTemplateEditable: false,
        rawVideoEv: null,
        rawManualEv: null,
        status: 'matched',
        hasConflict: false,
        unknownNote: '',
        crossCheckNote: 'Corroborated across field report sections · No video attached.',
        conf: groupConf,
        options: [{
          id: 'opt-agree',
          kind: 'agree',
          label: `${sources.length} field report notes agree`,
          badgeLabel: 'Matched',
          badgeTone: 'green',
          hasVideoSource: false,
          overridesVideo: false,
          conf: groupConf,
          sources,
        }],
        statementIds: items.map((s) => s.id),
        videoIds: [],
      };
    }

    const questionTitle = buildDisputedQuestionTitle(leadTitle, items.map(toFieldReportSource));
    const options = applyVideoOverrideFlags(clusters.map((cl, cIdx) => {
      const sources = cl.map(toFieldReportSource);
      return {
        id: `opt-rep-${cIdx + 1}`,
        kind: 'conflict',
        label: deriveOptionStanceLabel(sources, sources[0]?.title || leadTitle),
        badgeLabel: null,
        badgeTone: null,
        hasVideoSource: false,
        overridesVideo: false,
        conf: null,
        sources,
      };
    }));

    return {
      id: `fact-rep-${items[0].id}`,
      factKey: `fact-rep-${items[0].id}`,
      title: questionTitle,
      source: 'report_group',
      sourceTag: 'Field report',
      manual: false,
      isTemplateEditable: false,
      rawVideoEv: null,
      rawManualEv: null,
      status: 'unmatched',
      hasConflict: true,
      unknownNote: '',
      crossCheckNote: '',
      conf: groupConf,
      options,
      statementIds: items.map((s) => s.id),
      videoIds: [],
    };
  });
};

const evaluateManualFactCrossCheck = (manualEv, existingFacts) => {
  const manualText = `${manualEv.title || ''} ${manualEv.supportText || ''}`;
  const manualSource = {
    kind: 'manual',
    id: manualEv.id,
    party: 'adjuster',
    roleLabel: 'Manual',
    title: manualEv.title,
    text: manualEv.supportText || '',
    conf: null,
    videoEv: manualEv.type && manualEv.type !== 'text' ? manualEv : null,
  };

  let bestConflictTarget = null;
  let bestAlignTarget = null;
  let bestAlignScore = 0;

  for (const fact of existingFacts) {
    const optTexts = (fact.options || []).flatMap((opt) =>
      (opt.sources || []).map((s) => `${s.title || ''} ${s.text || ''}`)
    );
    const factFullText = `${fact.title || ''} ${optTexts.join(' ')}`;
    const overlap = scoreTopicOverlap(manualText, factFullText);
    const contradicts = detectStanceConflict(manualText, factFullText);
    if (contradicts && (overlap >= 1 || /contradict|dispute|override|actually|incorrect/i.test(manualText))) {
      bestConflictTarget = fact;
      break;
    }
    if (overlap >= 4 && overlap > bestAlignScore) {
      bestAlignScore = overlap;
      bestAlignTarget = fact;
    }
  }

  if (bestConflictTarget) {
    const existingOpt = bestConflictTarget.options?.[0];
    const existingHasVideo = Boolean(existingOpt?.hasVideoSource);
    const existingSummarySources = (existingOpt?.sources || []).map((s) => ({
      ...s,
      videoEv: null,
    }));
    const existingList = existingSummarySources.length ? existingSummarySources : [manualSource];
    const conflictTitle = buildDisputedQuestionTitle(
      bestConflictTarget.title || manualEv.title,
      [manualSource, ...existingList],
      bestConflictTarget.id
    );
    const conflictOptions = applyVideoOverrideFlags([
      {
        id: 'opt-manual-entry',
        kind: 'manual',
        label: deriveOptionStanceLabel([manualSource], manualEv.title || 'Manual observation'),
        badgeLabel: null,
        badgeTone: null,
        hasVideoSource: false,
        overridesVideo: false,
        conf: null,
        sources: [manualSource],
      },
      {
        id: 'opt-existing-fact',
        kind: 'existing',
        label: deriveOptionStanceLabel(existingList, bestConflictTarget.title),
        badgeLabel: null,
        badgeTone: null,
        hasVideoSource: existingHasVideo,
        overridesVideo: false,
        conf: existingOpt?.conf ?? null,
        sources: existingList,
      },
    ]);
    return {
      id: String(manualEv.id),
      factKey: String(manualEv.id),
      title: conflictTitle,
      source: 'manual',
      manual: true,
      isTemplateEditable: false,
      rawVideoEv: null,
      rawManualEv: manualEv,
      status: 'unmatched',
      hasConflict: true,
      unknownNote: '',
      crossCheckNote: `Conflicts with "${bestConflictTarget.title}"`,
      conf: null,
      options: conflictOptions,
      statementIds: [],
      videoIds: [],
    };
  }

  return {
    id: String(manualEv.id),
    factKey: String(manualEv.id),
    title: manualEv.title || 'Manual observation',
    source: 'manual',
    manual: true,
    isTemplateEditable: false,
    rawVideoEv: null,
    rawManualEv: manualEv,
    status: bestAlignTarget ? 'matched' : 'none',
    hasConflict: false,
    unknownNote: '',
    crossCheckNote: bestAlignTarget ? `Aligns with "${bestAlignTarget.title}"` : '',
    conf: null,
    options: [{
      id: 'opt-manual-only',
      kind: 'manual',
      label: 'Manual observation',
      badgeLabel: bestAlignTarget ? 'Matched' : null,
      badgeTone: bestAlignTarget ? 'green' : null,
      hasVideoSource: false,
      overridesVideo: false,
      conf: null,
      sources: [manualSource],
    }],
    statementIds: [],
    videoIds: [],
  };
};

/**
 * Builds unified Case Facts cards for Step 2, merging Video observations,
 * Field report excerpts (primary sources), and Manual observations.
 * Optional Reference party statements are intentionally excluded.
 */
export const buildCaseFacts = (c, chart) => {
  if (c?.videoFacts) return c.videoFacts;
  if (!c || !chart) return [];
  const hasVid = caseHasVideo(c);
  const reportExcerpts = getFieldReportExcerpts(c);
  const manualList = getManualFactsList(c, chart);
  const facts = [];

  if (hasVid) {
    const videoEvs = getVideoEvidenceList(c, chart);
    const attachedMap = new Map(videoEvs.map((ev) => [String(ev.id), []]));
    const unmappedExcerpts = [];

    for (const ex of reportExcerpts) {
      if (ex.factId && attachedMap.has(String(ex.factId))) {
        attachedMap.get(String(ex.factId)).push(ex);
        continue;
      }
      if (ex.status === 'unknown') {
        unmappedExcerpts.push(ex);
        continue;
      }
      let bestEv = null;
      let bestScore = 0;
      const exText = `${ex.title} ${ex.text}`;
      for (const ev of videoEvs) {
        const sc = scoreTopicOverlap(exText, `${ev.title} ${ev.supportText}`);
        if (sc > bestScore) {
          bestScore = sc;
          bestEv = ev;
        }
      }
      if (bestEv && bestScore >= 2) {
        attachedMap.get(String(bestEv.id)).push(ex);
      } else {
        unmappedExcerpts.push(ex);
      }
    }

    for (const ev of videoEvs) {
      const evId = String(ev.id);
      const excerpts = attachedMap.get(evId) || [];
      const agreeEx = excerpts.filter((s) => s.status === 'matched');
      const conflictEx = excerpts.filter((s) => s.status === 'unmatched');
      const videoSource = toVideoSource(ev);
      const agreeSources = [videoSource, ...agreeEx.map(toFieldReportSource)];
      const hasConflict = conflictEx.length > 0;
      const agreeCount = agreeSources.length;

      const videoOption = {
        id: 'opt-video-agree',
        kind: 'agree',
        label: hasConflict
          ? deriveOptionStanceLabel(agreeSources, ev.title, evId)
          : (agreeCount >= 2 ? 'Video & Field report agree' : 'Video observation'),
        badgeLabel: !hasConflict && agreeCount >= 2 ? 'Matched' : null,
        badgeTone: !hasConflict && agreeCount >= 2 ? 'green' : null,
        hasVideoSource: true,
        overridesVideo: false,
        conf: videoSource.conf,
        sources: agreeSources,
      };

      const options = [videoOption];
      const conflictSources = conflictEx.map(toFieldReportSource);
      if (hasConflict) {
        if (conflictEx.length === 1) {
          const cs = conflictSources[0];
          options.push({
            id: `opt-conflict-${conflictEx[0].id}`,
            kind: 'conflict',
            label: deriveOptionStanceLabel([cs], cs.title || ev.title),
            badgeLabel: null,
            badgeTone: null,
            hasVideoSource: false,
            overridesVideo: true,
            conf: null,
            sources: [cs],
          });
        } else {
          options.push({
            id: `opt-conflict-${evId}`,
            kind: 'conflict',
            label: deriveOptionStanceLabel(conflictSources, conflictSources[0]?.title || ev.title),
            badgeLabel: null,
            badgeTone: null,
            hasVideoSource: false,
            overridesVideo: true,
            conf: null,
            sources: conflictSources,
          });
        }
        applyVideoOverrideFlags(options);
      }

      const sourceTag = excerpts.length > 0 ? 'Both' : 'Video';
      const factStatus = hasConflict ? 'unmatched' : (agreeEx.length > 0 ? 'matched' : 'none');
      const factTitle = hasConflict
        ? buildDisputedQuestionTitle(ev.title, [...agreeSources, ...conflictSources], evId)
        : ev.title;
      facts.push({
        id: evId,
        factKey: evId,
        title: factTitle,
        source: 'video_group',
        sourceTag,
        manual: false,
        isTemplateEditable: true,
        rawVideoEv: ev,
        rawManualEv: null,
        status: factStatus,
        hasConflict,
        unknownNote: '',
        crossCheckNote: '',
        conf: videoSource.conf,
        options,
        statementIds: excerpts.map((s) => s.id),
        videoIds: [evId],
      });
    }

    for (const ex of unmappedExcerpts) {
      facts.push(buildStandaloneReportFact(ex));
    }
  } else {
    facts.push(...groupReportOnlyExcerpts(reportExcerpts));
  }

  for (const manualEv of manualList) {
    const evaluated = evaluateManualFactCrossCheck(manualEv, facts);
    evaluated.sourceTag = 'Manual';
    facts.push(evaluated);
  }

  return facts;
};

/** Returns stored conflict resolution for a fact, if any. */
export const getFactResolution = (c, chartCode, factId) =>
  c?.factResolutionMap?.[`${chartCode}:${factId}`] || null;

/** Saves conflict resolution for a fact on the case object. */
export const setFactResolution = (c, chartCode, factId, resolution) => {
  if (!c) return;
  if (!c.factResolutionMap) c.factResolutionMap = {};
  const key = `${chartCode}:${factId}`;
  if (!resolution) {
    delete c.factResolutionMap[key];
  } else {
    c.factResolutionMap[key] = {
      optionId: String(resolution.optionId),
      reason: String(resolution.reason || '').trim(),
      overridesVideo: Boolean(resolution.overridesVideo),
      resolvedAt: resolution.resolvedAt || '',
    };
  }
};

/** Returns true if a fact has no conflict or has a valid saved resolution. */
export const isFactResolved = (c, chartCode, fact) => {
  if (!fact?.hasConflict) return true;
  const res = getFactResolution(c, chartCode, fact.id);
  if (!res || !res.optionId) return false;
  const chosenOpt = (fact.options || []).find((o) => o.id === res.optionId);
  if (!chosenOpt) return false;
  if (chosenOpt.overridesVideo && !String(res.reason || '').trim()) return false;
  return true;
};

/** Returns the active option object for a fact (chosen option if resolved, or primary option). */
export const getFactActiveOption = (c, chartCode, fact) => {
  if (!fact?.options?.length) return null;
  if (fact.hasConflict) {
    const res = getFactResolution(c, chartCode, fact.id);
    const chosen = res ? fact.options.find((o) => o.id === res.optionId) : null;
    const option = chosen || fact.options[0];
    return fact.extraSources?.length ? { ...option, sources: [...option.sources, ...fact.extraSources] } : option;
  }
  return fact.options[0];
};

// A checked conflict can still be waiting for the user's choice.
export const needsFactChoice = (c, chartCode, fact) =>
  fact.hasConflict && c.selectedFactMap?.[`${chartCode}:${fact.id}`] === true
  && !isFactResolved(c, chartCode, fact);

/** Returns true if a fact card is selected for Step 3 analysis. */
export const isFactSelected = (c, chartCode, fact) => {
  if (!fact || fact.empty) return false;
  if (fact.hasConflict && !isFactResolved(c, chartCode, fact)) return false;
  const key = `${chartCode}:${fact.id}`;
  if (c?.selectedFactMap && typeof c.selectedFactMap[key] === 'boolean') {
    return c.selectedFactMap[key];
  }
  if (fact.hasConflict) return false;
  if (fact.status === 'unknown') return false;
  return true;
};

/** Returns all selected Fact Cards annotated with their active option and resolution. */
export const getSelectedFacts = (c, chart) => {
  if (!c || !chart) return [];
  return buildCaseFacts(c, chart)
    .filter((fact) => isFactSelected(c, chart.code, fact))
    .map((fact) => ({
      ...fact,
      chosenOption: getFactActiveOption(c, chart.code, fact),
      resolution: getFactResolution(c, chart.code, fact.id),
    }));
};

/** Compatibility helper returning video/manual evidence items covered by selected facts. */
export const getSelectedVideoEvidenceFromFacts = (c, chart) => {
  const selected = getSelectedFacts(c, chart);
  const result = [];
  for (const fact of selected) {
    if (fact.manual && fact.rawManualEv) {
      result.push(fact.rawManualEv);
      continue;
    }
    const videoSrc = (fact.chosenOption?.sources || []).find((s) => s.kind === 'video' && s.videoEv);
    if (videoSrc?.videoEv) {
      result.push(videoSrc.videoEv);
    }
  }
  return result;
};

/** Compatibility helper returning field report excerpts included by selected facts. */
export const getSelectedStatementsFromFacts = (c, chart) => {
  if (!c || !chart) return getFieldReportExcerpts(c);
  const selected = getSelectedFacts(c, chart);
  const pickedIds = new Set();
  for (const fact of selected) {
    for (const src of fact.chosenOption?.sources || []) {
      if ((src.kind === 'report' || src.kind === 'statement') && src.id) pickedIds.add(String(src.id));
    }
  }
  return getFieldReportExcerpts(c).filter((s) => pickedIds.has(String(s.id)));
};

export const getSelectedReportExcerptsFromFacts = getSelectedStatementsFromFacts;

/** Deterministic Step 3 signature derived from selected facts and their resolved options. */
export const computeStep3FactsSignature = (c, chart) => {
  if (!c || !chart) return 'none';
  const selected = getSelectedFacts(c, chart);
  const parts = selected.map((f) => {
    const optId = f.chosenOption?.id || 'default';
    return `${f.id}@${optId}`;
  });
  return `${chart.code}|facts:${parts.join(',')}`;
};
