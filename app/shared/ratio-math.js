import { KNIA_CHART_CATALOG } from '../data/knia-catalog.js';
import { isCounterpartyMod } from './formatters.js';

export const getChartsForCase = (c) => {
    const manualSet = new Set(c.manualCharts || []);
    const ctxList = Array.isArray(c?.step1Contexts) ? c.step1Contexts.filter((item) => item?.text) : [];
    const ctxBoost = ctxList.reduce((sum, item) => sum + (item.mode === 'none' ? 2 : 4), 0);
    const legacyBoost = Number(c?.guidanceBoostByStep?.[1]) || 0;
    const baseBoost = Math.min(7, Math.max(0, ctxBoost || legacyBoost));
    const ctxBlob = ctxList.map((item) => item.text.toLowerCase()).join(' ');
    const aiMatches = c.lowMatchSimulation
      ? []
      : KNIA_CHART_CATALOG
          .map((ch) => {
            const rawFit = ch.fitByScenario?.[c.scenario] ?? 0;
            let kwBonus = 0;
            if (ctxBlob) {
              const haystack = `${ch.title || ''} ${(ch.criteria || []).join(' ')} ${ch.kniaProse || ''}`.toLowerCase();
              const hits = ['red', 'green', 'left', 'right', 'cut-in', 'u-turn', 'rotary', 'reverse', 'speed', 'lane', 'rear', 'brake', 'signal']
                .filter((kw) => ctxBlob.includes(kw) && haystack.includes(kw)).length;
              kwBonus = Math.min(4, hits * 2);
            }
            const fit = rawFit >= 20 ? Math.min(99, rawFit + baseBoost + kwBonus) : rawFit;
            return { ...ch, fit, manual: Boolean(ch.isManual) };
          })
          .filter((ch) => ch.fit >= 20 && !ch.isManual && !manualSet.has(ch.code))
          .sort((a, b) => b.fit - a.fit)
          .slice(0, 5);

    const aiCodes = new Set(aiMatches.map((x) => x.code));
    const manualCodes = [...manualSet];
    if (c.selectedChart && !aiCodes.has(c.selectedChart) && !manualSet.has(c.selectedChart)) {
      manualCodes.unshift(c.selectedChart);
    }
    const manualExtras = manualCodes
      .filter((code) => !aiCodes.has(code))
      .map((code) => KNIA_CHART_CATALOG.find((x) => x.code === code))
      .filter(Boolean)
      .map((ch) => ({ ...ch, fit: null, manual: true }));

    return [...manualExtras, ...aiMatches];
  };

export const getTopConfidenceChartCode = (c, candidates = getChartsForCase(c)) => {
    if (!candidates.length) return c?.selectedChart || null;
    const pool = candidates.filter((ch) => !ch.manual);
    const list = pool.length ? pool : candidates;
    const topObj = list.reduce(
      (best, ch) => ((Number(ch.fit) || 0) > (Number(best.fit) || 0) ? ch : best),
      list[0]
    );
    return topObj?.code || c?.selectedChart || null;
  };

export const getSelectedChart = (c) => {
    if (!c || !c.selectedChart) return null;
    return getChartsForCase(c).find((ch) => ch.code === c.selectedChart)
      || KNIA_CHART_CATALOG.find((ch) => ch.code === c.selectedChart)
      || null;
  };

export const fitTier = (fit) => {
    if (fit >= 70) return { label: `${fit}%`, cls: 'green', meterCls: '' };
    if (fit >= 40) return { label: `${fit}%`, cls: 'yellow', meterCls: 'ux-fit-meter--med' };
    return { label: `${fit}%`, cls: 'red', meterCls: 'ux-fit-meter--low' };
  };

export const parseRatioInsuredPct = (ratioStr, fallback = 20) => {
    const m = String(ratioStr || '').match(/(\d{1,3})\s*:/);
    if (!m) return fallback;
    const n = parseInt(m[1], 10);
    return Number.isNaN(n) ? fallback : Math.max(0, Math.min(100, n));
  };

const roundHalfUp = (n) => Math.floor((Number(n) || 0) + 0.5);

const hasSignedPct = (f) => (
  f?.signedPct !== null
  && f?.signedPct !== ''
  && Number.isFinite(Number(f?.signedPct))
);

// Catalog rules store the signed change for the owned party. Legacy factors only
// store an unsigned magnitude, so retain their existing party-based behavior.
export const getModifierRulePct = (f) => (
  hasSignedPct(f) ? Number(f.signedPct) : Math.abs(Number(f?.delta) || 0)
);

export const getModifierDisplayPct = (f) => {
  if (hasSignedPct(f)) return Number(f.signedPct);
  const magnitude = Math.abs(Number(f?.delta) || 0);
  return isCounterpartyMod(f) ? -magnitude : magnitude;
};

export const hasSameCatalogModifierForParty = (factors = [], candidate) => {
  if (!candidate?.catalogId) return false;
  return (factors || []).some((factor) => (
    !factor?.archivedUnder
    && factor.catalogId === candidate.catalogId
    && isCounterpartyMod(factor) === isCounterpartyMod(candidate)
  ));
};

const factorPoints = (f) => Math.abs(getModifierRulePct(f));

export const findAgreedOrGroupConflict = (factors = [], candidate) => {
    const group = candidate?.orGroup || null;
    if (!group) return null;
    const candOpp = isCounterpartyMod(candidate);
    const candPts = factorPoints(candidate);
    return (factors || []).find((f) => (
      !f?.archivedUnder
      && f?.id !== candidate?.id
      && f?.status === 'agreed'
      && (f?.orGroup || null) === group
      && isCounterpartyMod(f) === candOpp
      && factorPoints(f) === candPts
    )) || null;
  };

export const findAgreedGroupFactors = (factors = [], candidate) => {
    const group = candidate?.orGroup || null;
    if (!group) return [];
    const candOpp = isCounterpartyMod(candidate);
    return (factors || []).filter((f) => (
      !f?.archivedUnder
      && f?.id !== candidate?.id
      && f?.status === 'agreed'
      && (f?.orGroup || null) === group
      && isCounterpartyMod(f) === candOpp
    ));
  };

export const computePartyModifierTotal = (items = []) => {
    // Step 2: Within each non-null orGroup on this side, keep only 1 factor with max points
    const kept = [];
    const byOrGroup = new Map();
    for (const f of items || []) {
      const group = f?.orGroup || null;
      if (!group) {
        kept.push(f);
        continue;
      }
      const prev = byOrGroup.get(group);
      if (!prev || factorPoints(f) > factorPoints(prev)) {
        byOrGroup.set(group, f);
      }
    }
    for (const f of byOrGroup.values()) kept.push(f);

    // Step 3: Aggregate per side
    let majorPositiveSum = 0;
    let majorNegativeSum = 0;
    let severePositiveMax = 0;
    let severeNegativeMin = 0;
    let otherSum = 0;
    for (const f of kept) {
      const pts = getModifierRulePct(f);
      const cat = f?.category;
      if (cat === 'substantial') {
        if (pts >= 0) majorPositiveSum += pts;
        else majorNegativeSum += pts;
      } else if (cat === 'severe') {
        if (pts >= 0) severePositiveMax = Math.max(severePositiveMax, pts);
        else severeNegativeMin = Math.min(severeNegativeMin, pts);
      }
      else otherSum += pts;
    }
    const majorPositive = Math.min(20, majorPositiveSum);
    const positiveTier = Math.max(majorPositive, severePositiveMax);
    const negativeTier = majorNegativeSum + severeNegativeMin;
    return positiveTier + negativeTier + otherSum;
  };

export const computeNegotiatedRatio = (c) => {
    const baseOpp = c.baseOpponentPct;
    const baseOur = c.baseInsuredPct;
    const active = (c.factors || []).filter((f) => !f.archivedUnder);

    // Step 1: Filter Agreed factors
    const agreedItems = active.filter((f) => f.status === 'agreed');
    const pendingItems = active.filter((f) => f.status === 'negotiating');
    const excludedItems = active.filter((f) => f.status === 'excluded');

    const agreedOppList = agreedItems.filter(isCounterpartyMod);
    const agreedOurList = agreedItems.filter((f) => !isCounterpartyMod(f));
    const pendingOppList = pendingItems.filter(isCounterpartyMod);
    const pendingOurList = pendingItems.filter((f) => !isCounterpartyMod(f));

    const agreedOppAdd = agreedItems.length ? computePartyModifierTotal(agreedOppList) : 0;
    const agreedOurAdd = agreedItems.length ? computePartyModifierTotal(agreedOurList) : 0;
    const pendingOppAdd = computePartyModifierTotal([...agreedOppList, ...pendingOppList]) - agreedOppAdd;
    const pendingOurAdd = computePartyModifierTotal([...agreedOurList, ...pendingOurList]) - agreedOurAdd;

    // Step 4 & 5: Convert & round_half_up customer, then counterparty = 100 - customer
    const netOppShift = agreedOppAdd - agreedOurAdd;
    const rawOur = agreedItems.length ? (baseOur + agreedOurAdd - agreedOppAdd) : baseOur;
    const calcOur = roundHalfUp(Math.max(0, Math.min(100, rawOur)));
    const calcOpp = 100 - calcOur;
    const hasOverride = Number.isFinite(c?.finalOverrideInsuredPct);
    const finalOur = hasOverride ? roundHalfUp(Math.max(0, Math.min(100, Number(c.finalOverrideInsuredPct)))) : calcOur;
    const finalOpp = 100 - finalOur;
    const pendingCandidates = [
      calcOur,
      calcOur - pendingOppAdd,
      calcOur + pendingOurAdd,
    ].map((value) => roundHalfUp(Math.max(0, Math.min(100, value))));
    const minOur = Math.min(...pendingCandidates);
    const maxOur = Math.max(...pendingCandidates);
    const minOpp = 100 - maxOur;
    const maxOpp = 100 - minOur;

    return {
      baseOpp,
      baseOur,
      agreedOppAdd,
      agreedOurAdd,
      pendingOppAdd,
      pendingOurAdd,
      netOppShift,
      calcOpp,
      calcOur,
      calcText: `${calcOur} : ${calcOpp}`,
      isOverride: hasOverride,
      overrideReason: c?.finalOverrideReason || '',
      finalOpp,
      finalOur,
      minOpp,
      maxOpp,
      minOur,
      maxOur,
      agreedCount: agreedItems.length,
      pendingCount: pendingItems.length,
      excludedCount: excludedItems.length,
      text: `${finalOur} : ${finalOpp}`,
    };
  };

export const getTopAiSuggestedCharts = (c, limit = 3) => {
  if (!c) return [];
  return getChartsForCase(c).filter((ch) => !ch.manual).slice(0, Math.max(0, limit));
};

export const isSelectedChartInTopAi = (c) => {
  if (!c?.selectedChart) return false;
  return getTopAiSuggestedCharts(c, 3).some((ch) => ch.code === c.selectedChart);
};

export const createDefaultKniaReconciliation = (c) => {
  const inTopAi = isSelectedChartInTopAi(c);
  return {
    match: inTopAi ? 'yes' : 'unknown',
    kniaChart: inTopAi ? c.selectedChart : null,
    reason: '',
    draftKniaChart: null,
    draftReason: '',
  };
};

export const getConfirmedKniaBadge = (c) => {
  if (!c) return null;
  const confList = Array.isArray(c.versioning?.confirmedVersions) ? c.versioning.confirmedVersions : null;
  let rec = null;
  let appliedCode = c.selectedChart || null;
  if (confList && confList.length > 0) {
    const latest = confList[confList.length - 1];
    rec = latest?.snapshot?.kniaReconciliation || null;
    appliedCode = latest?.snapshot?.selectedChart || appliedCode;
  } else if (!confList && (c.stage === 'agreed' || c.stage === 'closed') && c.kniaReconciliation) {
    rec = c.kniaReconciliation;
  }
  if (!rec || rec.match !== 'no') return null;
  if (rec.undetermined) return { label: 'No KNIA', tone: 'default' };
  if (rec.kniaChart && rec.kniaChart !== appliedCode) return { label: 'KNIA mismatch', tone: 'warning' };
  return null;
};
