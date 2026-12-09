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

export const computeNegotiatedRatio = (c) => {
    const baseOpp = c.baseOpponentPct;
    const baseOur = c.baseInsuredPct;
    const active = (c.factors || []).filter((f) => !f.archivedUnder);
    const sumAbsDelta = (items) => items.reduce((acc, f) => acc + Math.abs(Number(f.delta) || 0), 0);

    const agreedItems = active.filter((f) => f.status === 'agreed');
    const pendingItems = active.filter((f) => f.status === 'negotiating');
    const excludedItems = active.filter((f) => f.status === 'excluded');

    const agreedOppAdd = sumAbsDelta(agreedItems.filter(isCounterpartyMod));
    const agreedOurAdd = sumAbsDelta(agreedItems.filter((f) => !isCounterpartyMod(f)));
    const pendingOppAdd = sumAbsDelta(pendingItems.filter(isCounterpartyMod));
    const pendingOurAdd = sumAbsDelta(pendingItems.filter((f) => !isCounterpartyMod(f)));

    const netOppShift = agreedOppAdd - agreedOurAdd;
    const calcOpp = Math.max(0, Math.min(100, baseOpp + netOppShift));
    const calcOur = 100 - calcOpp;
    const hasOverride = Number.isFinite(c?.finalOverrideInsuredPct);
    const finalOur = hasOverride ? Math.max(0, Math.min(100, Math.round(Number(c.finalOverrideInsuredPct)))) : calcOur;
    const finalOpp = 100 - finalOur;
    const maxOpp = Math.max(0, Math.min(100, calcOpp + pendingOppAdd));
    const minOpp = Math.max(0, Math.min(100, calcOpp - pendingOurAdd));
    const minOur = 100 - maxOpp;
    const maxOur = 100 - minOpp;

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
