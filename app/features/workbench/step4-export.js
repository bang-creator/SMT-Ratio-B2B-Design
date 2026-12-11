import { KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';
import { CASE_SCENARIO_PROFILES } from '../../data/analysing-profiles.js';
import {
  ICON_ALERT_CIRCLE,
  ICON_ALERT_TRIANGLE,
  ICON_CHECK,
  ICON_CHEVRON_DOWN_SM,
  ICON_COPY_SM,
  ICON_EXPORT_DOC,
  ICON_EDIT_SM,
  ICON_INFO_CIRCLE,
  ICON_RETRY_SM,
} from '../../data/icons.js';
import { bindZeroJumpTabStage, esc, formatAddPct, isCounterpartyMod, nowStamp, renderSplitBarHtml } from '../../shared/formatters.js';
import { computeNegotiatedRatio } from '../../shared/ratio-math.js';

export function registerStep4Export(ctx) {
  const {
    closeDialogSmooth,
    dialogs,
    logActivity,
    openDialogSmooth,
    showUxToast,
  } = ctx;

  let activeEditTarget = null;
  let editDialogBound = false;
  let pendingConfirmation = null;

  const getChartForCase = (c) =>
    KNIA_CHART_CATALOG.find((x) => x.code === (c?.selectedChart || 'KNIA-205')) || KNIA_CHART_CATALOG[0];

  const getSelectedEvidence = (c, chart) =>
    ctx.fn.getSelectedEvidenceList ? ctx.fn.getSelectedEvidenceList(c, chart) : [];

  const getActiveModifiers = (c) =>
    (c?.factors || []).filter((f) => !f.archivedUnder && f.status !== 'excluded');

  const computeSourceSnapshot = (c) => {
    const chart = getChartForCase(c);
    const evList = getSelectedEvidence(c, chart);
    const calc = computeNegotiatedRatio(c);
    const mods = getActiveModifiers(c);
    const videoSig = (c.videos || []).map((v) => `${v.slot}:${v.present ? 1 : 0}`).join(',');
    const evSig = evList.map((e) => `${e.id}:${e.type === 'range' ? `${e.startTime}-${e.endTime}` : e.time}`).join(',');
    const modSig = mods.map((m) => `${m.id}:${m.status}:${m.delta}:${m.side}`).join(',');
    const fingerprint = `${chart.code}|${calc.text}|${evSig}|${modSig}|${videoSig}`;
    return {
      fingerprint,
      chartCode: chart.code,
      chartLabel: scenarioLabel(chart),
      chartTitle: chart.title,
      baseRatio: chart.baseRatio,
      finalRatio: calc.text,
      finalOur: calc.finalOur,
      finalOpp: calc.finalOpp,
      evidenceCount: evList.length,
      evidenceSummary: evList.map((e) => e.title).slice(0, 3),
      modifiersCount: mods.length,
      modifiersSummary: mods.map((m) => `${m.title} (${formatAddPct(Math.abs(Number(m.delta) || 0))})`).slice(0, 3),
    };
  };

  const buildDefaultNextAction = (c, chart) =>
    `Proceed with ${scenarioLabel(chart)} settlement notice to ${c.customerName || 'the insured party'} and confirm counterparty insurer acknowledgment within 5 business days.`;

  const buildAiNoticeSummary = (c, chart, snap, fields) => {
    const rawInterp = String(fields?.explanation || c?.interpretation || '').trim();
    const evPhrase = snap.evidenceCount > 0
      ? `${snap.evidenceCount} verified evidence cue${snap.evidenceCount === 1 ? '' : 's'}`
      : 'synchronized camera feeds';
    const baseText = `Case ${c.id} assessment completed under ${scenarioLabel(chart)} (${chart.title}) with a final fault split of Insured ${snap.finalOur}% : Counterparty ${snap.finalOpp}% based on ${evPhrase}.`;
    return rawInterp ? `${baseText} ${rawInterp}` : baseText;
  };

  const ensureExportState = (c) => {
    if (!c) return null;
    if (c.exportState) return c.exportState;

    const snap = computeSourceSnapshot(c);
    const chart = getChartForCase(c);
    const profile = CASE_SCENARIO_PROFILES[c.scenario] || CASE_SCENARIO_PROFILES['Intersection T-bone'];
    const initialConfirmed = Boolean(c.isClosed);
    const stamp = nowStamp();
    const defaultExplanation = c.interpretation
      || `${scenarioLabel(chart)} (${chart.title}) matches verified camera feeds (${profile.signalState.toLowerCase()}). Final fault split ${snap.finalRatio} reflects confirmed base ratio ${snap.baseRatio} and reviewed modifiers.`;
    const defaultNextAction = buildDefaultNextAction(c, chart);
    const defaultNotes = `Internal review completed for ${c.id}. Raw 4-camera clips retained in evidence vault; excluded from external notice.`;

    const versions = [];
    if (c.versions && c.versions.length > 0) {
      versions.push({
        ver: 'v0',
        status: 'superseded',
        createdAt: c.versions[0]?.createdAt || 'Yesterday 16:30:05',
        confirmedAt: c.versions[0]?.createdAt || 'Yesterday 16:30:05',
        sourceFingerprint: snap.fingerprint,
        snapshot: { ...snap },
        fields: {
          explanation: c.versions[0]?.interpretation || defaultExplanation,
          nextAction: defaultNextAction,
          internalNotes: 'Initial Step 2 corroboration snapshot.',
        },
        exportedPdf: false,
      });
    }

    const curVer = `v${versions.length + 1}`;
    versions.unshift({
      ver: curVer,
      status: initialConfirmed ? 'confirmed' : 'draft',
      createdAt: stamp,
      confirmedAt: initialConfirmed ? stamp : null,
      sourceFingerprint: snap.fingerprint,
      snapshot: { ...snap },
      fields: {
        explanation: defaultExplanation,
        nextAction: defaultNextAction,
        internalNotes: defaultNotes,
      },
      exportedPdf: Boolean(c.isClosed),
    });

    const latestConfirmedVer = initialConfirmed ? versions[0] : null;
    const noticeNextAction = latestConfirmedVer?.fields?.nextAction || defaultNextAction;

    c.exportState = {
      activeTab: 'report',
      reportStatus: initialConfirmed ? 'confirmed' : 'draft',
      currentVer: curVer,
      updatedAt: stamp,
      fields: {
        explanation: defaultExplanation,
        nextAction: defaultNextAction,
        internalNotes: defaultNotes,
      },
      reportVersions: versions,
      sourceChanges: [],
      versionHistoryOpen: false,
      linkHistoryOpen: false,
      noticeHistoryOpen: false,
      notice: {
        status: 'draft',
        versionNum: 1,
        blocks: {
          result: true,
          ratio: true,
          nextAction: true,
          resultLink: true,
        },
        customText: {
          result: buildAiNoticeSummary(c, chart, snap, { explanation: defaultExplanation }),
          ratio: `Insured ${snap.finalOur}% : Counterparty ${snap.finalOpp}%`,
        },
        customEdited: {
          result: false,
          ratio: false,
          nextAction: false,
        },
        confirmedNextAction: noticeNextAction,
        channels: { email: true, kakao: true },
        validationError: '',
        channelResults: { email: 'pending', kakao: 'pending' },
        links: [
          {
            id: 'v1',
            url: `https://result.smtratio.app/r/${String(c.id || 'case').toLowerCase()}-8k2m`,
            status: 'active',
            createdAt: stamp,
            expiresAt: '2026-12-16 23:59',
          },
        ],
        history: [],
      },
    };
    return c.exportState;
  };

  const getLatestConfirmedVersion = (st) =>
    (st?.reportVersions || []).find((v) => v.status === 'confirmed' || v.status === 'stale') || null;

  const computeChangesBetween = (prevSnap, liveSnap) => {
    const changes = [];
    if (!prevSnap || !liveSnap) return changes;
    if (prevSnap.chartCode !== liveSnap.chartCode) {
      changes.push({
        field: 'Accident scenario (Chart)',
        before: `${prevSnap.chartLabel} (${prevSnap.baseRatio})`,
        after: `${liveSnap.chartLabel} (${liveSnap.baseRatio})`,
      });
    }
    if (prevSnap.evidenceCount !== liveSnap.evidenceCount) {
      changes.push({
        field: 'Selected evidence',
        before: `${prevSnap.evidenceCount} cues selected`,
        after: `${liveSnap.evidenceCount} cues selected`,
      });
    }
    if (prevSnap.finalRatio !== liveSnap.finalRatio) {
      changes.push({
        field: 'Final fault ratio',
        before: prevSnap.finalRatio,
        after: liveSnap.finalRatio,
      });
    }
    if (prevSnap.modifiersCount !== liveSnap.modifiersCount) {
      changes.push({
        field: 'Adjustment modifiers',
        before: `${prevSnap.modifiersCount} active`,
        after: `${liveSnap.modifiersCount} active`,
      });
    }
    if (changes.length === 0 && prevSnap.fingerprint !== liveSnap.fingerprint) {
      changes.push({
        field: 'Source case telemetry',
        before: 'Confirmed snapshot state',
        after: 'Updated in upstream module',
      });
    }
    return changes;
  };

  const syncExportStaleness = (c) => {
    const st = ensureExportState(c);
    if (!st) return st;
    const liveSnap = computeSourceSnapshot(c);
    const activeVer = st.reportVersions.find((v) => v.ver === st.currentVer);

    if (st.reportStatus === 'confirmed' && activeVer && activeVer.sourceFingerprint !== liveSnap.fingerprint) {
      st.reportStatus = 'stale';
      activeVer.status = 'stale';
      st.sourceChanges = computeChangesBetween(activeVer.snapshot, liveSnap);
      logActivity(c.id, 'REPORT', `Report ${st.currentVer} flagged Needs review after upstream source update`, 'System');
    } else if (st.reportStatus === 'stale' && activeVer) {
      st.sourceChanges = computeChangesBetween(activeVer.snapshot, liveSnap);
      if (st.sourceChanges.length === 0) {
        st.sourceChanges = [
          {
            field: 'Upstream source modified',
            before: activeVer.snapshot?.finalRatio || liveSnap.finalRatio,
            after: 'Requires new report confirmation',
          },
        ];
      }
    } else if (st.reportStatus === 'draft' && activeVer) {
      activeVer.snapshot = { ...liveSnap };
      activeVer.sourceFingerprint = liveSnap.fingerprint;
      activeVer.fields = { ...st.fields };
      if (!st.notice.customEdited?.nextAction) {
        st.notice.confirmedNextAction = getLatestConfirmedVersion(st)?.fields?.nextAction || st.fields.nextAction;
      }
    }
    return st;
  };

  const getActiveLink = (st) => st?.notice?.links?.[0] || null;

  const ensureEditDialogWired = () => {
    if (editDialogBound || !dialogs.exportEdit) return;
    editDialogBound = true;
    const dlg = dialogs.exportEdit;
    const saveBtn = dlg.querySelector('[data-ux-export-edit-save]');
    const textareaEl = dlg.querySelector('#ux-export-edit-textarea');

    saveBtn?.addEventListener('click', () => {
      if (!activeEditTarget) {
        closeDialogSmooth(dlg);
        return;
      }
      const { caseRef, scope, key, label } = activeEditTarget;
      const st = ensureExportState(caseRef);
      if (scope === 'report' && (caseRef.isClosed || st.reportStatus !== 'draft')) {
        activeEditTarget = null;
        closeDialogSmooth(dlg);
        showUxToast('Create a new report version before editing.');
        return;
      }
      if (scope === 'notice' && (caseRef.isClosed || st.reportStatus !== 'confirmed' || st.notice.status !== 'draft')) {
        activeEditTarget = null;
        closeDialogSmooth(dlg);
        showUxToast('Open an editable notice draft before changing its wording.');
        return;
      }
      const val = String(textareaEl?.value || '').trim();
      if (!val) {
        showUxToast(`${label} cannot be empty.`);
        return;
      }
      const stamp = nowStamp();
      if (scope === 'report') {
        st.fields[key] = val;
        st.updatedAt = stamp;
        const cur = st.reportVersions.find((v) => v.ver === st.currentVer);
        if (cur) {
          cur.fields[key] = val;
          cur.updatedAt = stamp;
        }
        if (key === 'explanation') {
          caseRef.interpretation = val;
          if (!st.notice.customEdited?.result) {
            st.notice.customText.result = buildAiNoticeSummary(
              caseRef,
              getChartForCase(caseRef),
              computeSourceSnapshot(caseRef),
              st.fields
            );
          }
        }
        if (key === 'nextAction' && !st.notice.customEdited?.nextAction) {
          st.notice.confirmedNextAction = val;
        }
        logActivity(caseRef.id, 'REPORT', `Updated ${label.toLowerCase()} in ${st.currentVer}`, 'Adjuster');
        showUxToast(`${label} saved to report ${st.currentVer}.`);
      } else if (scope === 'notice') {
        st.notice.customEdited = st.notice.customEdited || {};
        if (key === 'nextAction') {
          st.notice.confirmedNextAction = val;
          st.notice.customEdited.nextAction = true;
        } else {
          st.notice.customText[key] = val;
          st.notice.customEdited[key] = true;
        }
        logActivity(caseRef.id, 'REPORT', `Updated notice "${label}" wording`, 'Adjuster');
        showUxToast(`Updated "${label}" for customer notice draft.`);
      }
      activeEditTarget = null;
      closeDialogSmooth(dlg);
      renderStep4(caseRef);
    });
  };

  const openEditFieldModal = (c, scope, key, label, currentVal) => {
    ensureEditDialogWired();
    const dlg = dialogs.exportEdit;
    if (!dlg) return;
    activeEditTarget = { caseRef: c, scope, key, label };
    const titleEl = dlg.querySelector('[data-ux-export-edit-title]');
    const subEl = dlg.querySelector('[data-ux-export-edit-sub]');
    const textareaEl = dlg.querySelector('#ux-export-edit-textarea');
    if (titleEl) titleEl.textContent = `Edit ${label}`;
    if (subEl) {
      subEl.textContent = '';
      subEl.hidden = true;
    }
    if (textareaEl) textareaEl.value = currentVal || '';
    openDialogSmooth(dlg);
  };

  const openReadOnlySectionModal = (c, sectionKey) => {
    const dlg = dialogs.pdfPreview;
    if (!dlg || !c) return;
    const titleEl = dlg.querySelector('[data-ux-pdf-title]');
    const bodyEl = dlg.querySelector('[data-ux-pdf-body]');
    if (!titleEl || !bodyEl) return;
    const confirmPreviewBtn = dlg.querySelector('[data-ux-pdf-confirm]');
    if (confirmPreviewBtn) confirmPreviewBtn.hidden = true;
    const videos = Array.isArray(c.videos) ? c.videos : [];
    const presentCount = videos.filter((v) => v.present).length;
    const missingVideos = videos.filter((v) => !v.present).map((v) => v.label || v.slot);

    if (sectionKey === 'scenario') {
      const chart = getChartForCase(c);
      titleEl.textContent = `Accident scenario · ${scenarioLabel(chart)}`;
      bodyEl.innerHTML = `
        <div class="ux-s4-preview-sheet">
          <p class="ux-s4-scenario-criteria">${esc((chart.criteria || []).join(' · ') || 'No scenario criteria recorded.')}</p>
        </div>
      `;
    } else if (sectionKey === 'accidentInfo') {
      titleEl.textContent = 'Accident information';
      const rows = [
        ['Case ID', c.id || '—'],
        ['Insured customer', c.customerName || 'Insured party'],
        ['Policy number', c.policyNo || 'POL-2026'],
        ['Vehicle plate', c.plate || '—'],
        ['Accident time', c.accidentTime || 'Recent'],
        ['Location', c.location || 'Intersection zone'],
        ['Scenario', c.scenario || '—'],
        ['Camera feeds', `${presentCount} of ${videos.length || 4} channels synced`],
      ];
      bodyEl.innerHTML = `
        <div class="ux-s4-preview-sheet">
          <div class="ux-s4-detail-list">
            ${rows.map(([lbl, val]) => `
              <div class="ux-s4-detail-item">
                <span class="ux-s4-detail-item__label">${esc(lbl)}</span>
                <span class="ux-s4-detail-item__val">${esc(val)}</span>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else if (sectionKey === 'mainEvents') {
      titleEl.textContent = 'Main events';
      const events = Array.isArray(c.events) && c.events.length
        ? c.events
        : [
          { time: '00:09.8', title: 'Intersection approach & entry' },
          { time: '00:12.4', title: 'Primary impact point' },
        ];
      bodyEl.innerHTML = `
        <div class="ux-s4-preview-sheet">
          <div class="ux-s4-detail-list">
            ${events.map((ev) => `
              <div class="ux-s4-detail-item">
                <span class="ux-s4-detail-item__val">${esc(ev.title || ev.label || 'Keyframe event')}</span>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else {
      titleEl.textContent = 'Uncertainty / missing data';
      const limitationNote = c.haltReason || 'Exterior cameras omit driver gaze and CAN brake pressure telemetry.';
      const channelStatus = missingVideos.length
        ? `Missing camera channels: ${missingVideos.join(', ')}`
        : 'All 4 synced camera channels present.';
      bodyEl.innerHTML = `
        <div class="ux-s4-preview-sheet">
          <div class="ux-s4-detail-list">
            <div class="ux-s4-detail-item">
              <div class="ux-s4-detail-item__head">
                <span class="ux-s4-detail-item__val">${esc(limitationNote)}</span>
                ${c.isClosed ? '' : `<ds-button variant="ghost" size="xs" icon-only data-ux-s4-edit-limitation aria-label="Edit limitation">${ICON_EDIT_SM}</ds-button>`}
              </div>
            </div>
            <div class="ux-s4-detail-item">
              <span class="ux-s4-detail-item__label">Camera coverage</span>
              <span class="ux-s4-detail-item__val">${esc(channelStatus)}</span>
            </div>
          </div>
        </div>
      `;
    }
    if (sectionKey === 'uncertainty' && !c.isClosed) {
      bodyEl.querySelector('[data-ux-s4-edit-limitation]')?.addEventListener('click', () => {
        const detail = bodyEl.querySelector('.ux-s4-detail-item');
        if (!detail) return;
        const currentValue = c.haltReason || 'Exterior cameras omit driver gaze and CAN brake pressure telemetry.';
        detail.innerHTML = `
          <ds-textarea class="ux-s4-limitation-editor" rows="3" aria-label="Limitation text"></ds-textarea>
          <div class="ux-s4-inline-editor-actions">
            <ds-button variant="secondary" size="xs" data-ux-s4-cancel-limitation>Cancel</ds-button>
            <ds-button variant="primary" size="xs" data-ux-s4-save-limitation>Save</ds-button>
          </div>
        `;
        const editor = detail.querySelector('.ux-s4-limitation-editor');
        if (editor) editor.value = currentValue;
        detail.querySelector('[data-ux-s4-cancel-limitation]')?.addEventListener('click', () => openReadOnlySectionModal(c, 'uncertainty'));
        detail.querySelector('[data-ux-s4-save-limitation]')?.addEventListener('click', () => {
          c.haltReason = String(editor?.value || '').trim();
          logActivity(c.id, 'REPORT', 'Updated uncertainty note', 'Adjuster');
          openReadOnlySectionModal(c, 'uncertainty');
        });
      });
    }
    openDialogSmooth(dlg);
  };

  const openSelectedEvidenceModal = (c) => {
    const dlg = dialogs.pdfPreview;
    const titleEl = dlg?.querySelector('[data-ux-pdf-title]');
    const bodyEl = dlg?.querySelector('[data-ux-pdf-body]');
    if (!dlg || !titleEl || !bodyEl) return;
    const confirmPreviewBtn = dlg.querySelector('[data-ux-pdf-confirm]');
    if (confirmPreviewBtn) confirmPreviewBtn.hidden = true;
    const chart = getChartForCase(c);
    const evidence = getSelectedEvidence(c, chart);
    titleEl.textContent = 'Selected evidence';
    bodyEl.innerHTML = `
      <div class="ux-s4-evidence-list">
        ${evidence.length ? evidence.map((item, index) => `
          <article class="ux-ev-item">
            <div class="ux-ev-item__head">
              <span class="ux-ev-item__title">${esc(item.title || `Evidence ${index + 1}`)}</span>
              ${Number.isFinite(Number(item.conf)) ? `<span class="ux-metric-meter__val ux-num">${esc(item.conf)}%</span>` : ''}
            </div>
            <p class="ux-ev-item__desc">${esc(item.supportText || item.description || '')}</p>
            <div class="ux-ev-item__tags">
              ${item.time ? `<span class="ux-ev-tag ux-num">${esc(item.time)}</span>` : ''}
              ${item.frame ? `<span class="ux-ev-tag ux-num">${esc(item.frame)}</span>` : ''}
              ${item.cam ? `<span class="ux-ev-tag">Camera ${esc(item.cam)}</span>` : ''}
            </div>
          </article>
        `).join('') : '<p class="ux-subtitle">No evidence selected.</p>'}
      </div>
    `;
    openDialogSmooth(dlg);
  };

  const openStep4PreviewModal = (c, mode = 'report', snapshotOverride = null) => {
    const dlg = dialogs.pdfPreview;
    if (!dlg) return;
    const st = syncExportStaleness(c);
    const snapObj = snapshotOverride || st.reportVersions.find((v) => v.ver === st.currentVer) || st.reportVersions[0];
    const snap = snapObj?.snapshot || computeSourceSnapshot(c);
    const fields = snapObj?.fields || st.fields;
    const titleEl = dlg.querySelector('[data-ux-pdf-title]');
    const bodyEl = dlg.querySelector('[data-ux-pdf-body]');
    if (!titleEl || !bodyEl) return;
    const confirmPreviewBtn = dlg.querySelector('[data-ux-pdf-confirm]');
    if (confirmPreviewBtn) {
      confirmPreviewBtn.hidden = mode !== 'report' || st.reportStatus !== 'draft' || c.isClosed;
      confirmPreviewBtn.onclick = () => {
        closeDialogSmooth(dlg);
        confirmStep4Report(c);
      };
    }

    if (mode === 'changes') {
      titleEl.textContent = `Source changes since ${st.currentVer} · ${c.id}`;
      const rowsHtml = (st.sourceChanges || []).map((ch) => `
        <div class="ux-s4-diff-row">
          <span class="ux-s4-diff-row__field">${esc(ch.field)}</span>
          <div class="ux-s4-diff-row__vals">
            <span class="ux-s4-diff-row__before">${esc(ch.before)}</span>
            <span class="ux-s4-diff-row__arrow" aria-hidden="true">→</span>
            <span class="ux-s4-diff-row__after">${esc(ch.after)}</span>
          </div>
        </div>
      `).join('');
      bodyEl.innerHTML = `
        <div class="ux-s4-preview-stack">
          <ds-callout tone="warning" title="Report ${esc(st.currentVer)} no longer matches upstream analysis">
            <span slot="icon" aria-hidden="true">${ICON_ALERT_TRIANGLE}</span>
            <p class="ux-s4-callout-text">Customer notices are blocked until you create and confirm a new report version.</p>
          </ds-callout>
          <div class="ux-s4-preview-sheet">${rowsHtml || '<p class="ux-subtitle">Upstream case data changed.</p>'}</div>
        </div>
      `;
    } else if (mode === 'customer-page' || mode === 'notice') {
      const n = st.notice;
      const isPage = mode === 'customer-page';
      titleEl.textContent = isPage ? `Customer result link · ${c.id}` : `Customer notice preview · v${n.versionNum}`;
      bodyEl.innerHTML = `
        <div class="ux-s4-preview-stack">
          <ds-callout tone="info" title="${isPage ? 'View-only customer portal' : 'Customer-facing message preview'}">
            <span slot="icon" aria-hidden="true">${ICON_INFO_CIRCLE}</span>
            <p class="ux-s4-callout-text">No login required · Video &amp; internal adjuster notes excluded.</p>
          </ds-callout>
          <div class="ux-s4-customer-paper">
            <div class="ux-s4-customer-paper__head">
              <strong>Accident case result · ${esc(c.id)}</strong>
              <span class="ux-s4-customer-paper__meta">Customer: ${esc(c.customerName || 'Insured')} · Policy ${esc(c.policyNo || 'POL-2026')}</span>
            </div>
            ${n.blocks.result ? `<div class="ux-s4-customer-paper__sec"><span class="ux-s4-customer-paper__lbl">Processing result &amp; conclusion</span><p>${esc(n.customText.result)}</p></div>` : ''}
            ${n.blocks.ratio ? `<div class="ux-s4-customer-paper__ratio"><span class="ux-s4-customer-paper__lbl">Final fault ratio</span><strong>${esc(n.customText.ratio)}</strong></div>` : ''}
            ${n.blocks.nextAction ? `<div class="ux-s4-customer-paper__sec"><span class="ux-s4-customer-paper__lbl">Next action</span><p>${esc(n.confirmedNextAction)}</p></div>` : ''}
          </div>
        </div>
      `;
    } else {
      const readOnlyStatus = snapObj?.status === 'confirmed' || (snapObj?.status === 'superseded' && snapObj?.confirmedAt)
        ? `Confirmed snapshot · ${snapObj.ver}`
        : (snapObj?.status === 'stale' ? `Stale snapshot · ${snapObj.ver}` : `Draft preview · ${snapObj?.ver || st.currentVer}`);
      titleEl.textContent = `Internal report · ${snapObj?.ver || st.currentVer} · ${String(c.id || '').replace(/^CASE-/, '')}`;
      bodyEl.innerHTML = `
        <div class="ux-s4-preview-stack">
          <ds-callout tone="neutral" title="${esc(readOnlyStatus)}">
            <span slot="icon" aria-hidden="true">${ICON_INFO_CIRCLE}</span>
            <p class="ux-s4-callout-text">Report summary for review.</p>
          </ds-callout>
          <div class="ux-s4-report-paper">
            <div class="ux-s4-report-paper__head">
              <div>
                <strong>SMT Ratio · Internal Assessment Dossier</strong>
                <span class="ux-s4-report-paper__sub">${esc(c.id)} · ${esc(c.plate || '')} · ${esc(c.location || '')}</span>
              </div>
              <ds-badge pill tone="${snapObj?.status === 'confirmed' ? 'green' : 'default'}">${esc(snapObj?.ver || st.currentVer)}</ds-badge>
            </div>
            <div class="ux-s4-report-paper__metrics">
              <div><span>Chart / KNIA</span><strong>${esc(snap.chartLabel)}</strong></div>
              <div><span>Base ratio</span><strong>${esc(snap.baseRatio)}</strong></div>
              <div><span>Final ratio</span><strong>${esc(snap.finalRatio)}</strong></div>
              <div><span>Evidence</span><strong>${snap.evidenceCount} selected</strong></div>
            </div>
            <div class="ux-s4-report-paper__sec"><strong>Scenario</strong><p>${esc(snap.chartTitle)}</p></div>
            <div class="ux-s4-report-paper__sec"><strong>Selected evidence</strong><p>${esc((snap.evidenceSummary || []).join(' · ') || 'No evidence selected')}</p></div>
            <div class="ux-s4-report-paper__sec"><strong>Adjustment factors</strong><p>${esc((snap.modifiersSummary || []).join(' · ') || 'No active adjustment factors')}</p></div>
            <div class="ux-s4-report-paper__sec"><strong>Employee explanation</strong><p>${esc(fields.explanation)}</p></div>
            <div class="ux-s4-report-paper__sec"><strong>Next action</strong><p>${esc(fields.nextAction)}</p></div>
            <div class="ux-s4-report-paper__sec"><strong>Internal notes (not shared)</strong><p>${esc(fields.internalNotes)}</p></div>
            <div class="ux-s4-report-paper__foot">
              Metadata: Version ${esc(snapObj?.ver || st.currentVer)} · Chart ${esc(snap.chartCode)} · ${snap.evidenceCount} evidence cues · ${snapObj?.confirmedAt ? `Confirmed ${esc(snapObj.confirmedAt)}` : 'Unconfirmed draft'}
            </div>
          </div>
        </div>
      `;
    }
    openDialogSmooth(dlg);
  };

  const confirmStep4Report = (c) => {
    if (!c || c.isClosed) return;
    const st = syncExportStaleness(c);
    if (st.reportStatus !== 'draft' || !dialogs.exportConfirm) return;
    const snap = computeSourceSnapshot(c);
    const summary = dialogs.exportConfirm.querySelector('[data-ux-export-confirm-summary]');
    if (!summary) return;
    summary.innerHTML = `
      <div class="ux-s4-confirm-summary">
        <p>Confirm ${esc(st.currentVer)} for ${esc(c.id)}. The confirmed version will be read-only.</p>
        <dl>
          <div><dt>Scenario</dt><dd>${esc(snap.chartLabel)} · ${esc(snap.chartTitle)}</dd></div>
          <div><dt>Final ratio</dt><dd>Insured ${snap.finalOur}% · Counterparty ${snap.finalOpp}%</dd></div>
          <div><dt>Evidence</dt><dd>${snap.evidenceCount} selected</dd></div>
        </dl>
      </div>
    `;
    pendingConfirmation = c;
    openDialogSmooth(dialogs.exportConfirm);
  };

  dialogs.exportConfirm?.querySelector('[data-ux-export-confirm-submit]')?.addEventListener('click', () => {
    const c = pendingConfirmation;
    pendingConfirmation = null;
    closeDialogSmooth(dialogs.exportConfirm);
    if (!c || c.isClosed) return;
    const st = syncExportStaleness(c);
    if (st.reportStatus !== 'draft') return;
    finalizeStep4Report(c);
  });

  const finalizeStep4Report = (c) => {
    if (!c) return;
    const st = syncExportStaleness(c);
    if (c.isClosed || st.reportStatus !== 'draft') return;
    const liveSnap = computeSourceSnapshot(c);
    const stamp = nowStamp();
    st.reportStatus = 'confirmed';
    st.updatedAt = stamp;
    st.sourceChanges = [];

    const cur = st.reportVersions.find((v) => v.ver === st.currentVer);
    if (cur) {
      cur.status = 'confirmed';
      cur.confirmedAt = stamp;
      cur.updatedAt = stamp;
      cur.sourceFingerprint = liveSnap.fingerprint;
      cur.snapshot = { ...liveSnap };
      cur.fields = { ...st.fields };
    }
    const liveChart = getChartForCase(c);
    if (!st.notice.customEdited?.nextAction) {
      st.notice.confirmedNextAction = st.fields.nextAction;
    }
    if (!st.notice.customEdited?.ratio) {
      st.notice.customText.ratio = `Insured ${liveSnap.finalOur}% : Counterparty ${liveSnap.finalOpp}%`;
    }
    if (!st.notice.customEdited?.result) {
      st.notice.customText.result = buildAiNoticeSummary(c, liveChart, liveSnap, st.fields);
    }
    logActivity(c.id, 'REPORT', `Confirmed internal report ${st.currentVer} (${liveSnap.chartLabel} · ${liveSnap.finalRatio})`, 'Adjuster');
    showUxToast(`Report ${st.currentVer} confirmed. PDF export and Customer notice are now unlocked.`);
    renderStep4(c);
  };

  const createNewStep4ReportVersion = (c) => {
    if (!c) return;
    const st = ensureExportState(c);
    if (c.isClosed) return;
    const liveSnap = computeSourceSnapshot(c);
    const stamp = nowStamp();
    st.reportVersions.forEach((v) => {
      if (v.status === 'confirmed') v.status = 'superseded';
    });
    const nextNum = st.reportVersions.length + 1;
    const nextVer = `v${nextNum}`;
    st.currentVer = nextVer;
    st.reportStatus = 'draft';
    st.activeTab = 'report';
    st.updatedAt = stamp;
    st.sourceChanges = [];
    if (st.notice.status !== 'draft') {
      st.notice.versionNum += 1;
      st.notice.status = 'draft';
      st.notice.channelResults = { email: 'pending', kakao: 'pending' };
      st.notice.validationError = '';
    }
    st.reportVersions.unshift({
      ver: nextVer,
      status: 'draft',
      createdAt: stamp,
      confirmedAt: null,
      updatedAt: stamp,
      sourceFingerprint: liveSnap.fingerprint,
      snapshot: { ...liveSnap },
      fields: { ...st.fields },
      exportedPdf: false,
    });
    logActivity(c.id, 'REPORT', `Created new report draft ${nextVer} from current case data`, 'Adjuster');
    showUxToast(`Created new report draft ${nextVer} with latest analysis data.`);
    renderStep4(c);
  };

  const exportStep4Pdf = (c, archiveMode = false) => {
    if (!c) return;
    const st = syncExportStaleness(c);
    if (!archiveMode && st.reportStatus !== 'confirmed') {
      showUxToast('Confirm the internal report before exporting the official PDF.');
      return;
    }
    const cur = st.reportVersions.find((v) => v.ver === st.currentVer);
    if (cur) cur.exportedPdf = true;
    const label = archiveMode ? `Archived previous snapshot ${st.currentVer} (internal only)` : `Exported official PDF for ${st.currentVer}`;
    logActivity(c.id, 'REPORT', label, 'Adjuster');
    showUxToast(archiveMode ? `Downloaded stale ${st.currentVer} for internal archive only.` : `PDF exported for ${c.id} (${st.currentVer}).`);
    renderStep4(c);
  };

  const copySecureLink = async (url) => {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
      showUxToast('Result view link copied to clipboard.');
    } catch {
      showUxToast(`Link ready: ${url}`);
    }
  };

  const renderReportTabHtml = (c, st, snap) => {
    const isDraft = st.reportStatus === 'draft';
    const isConfirmed = st.reportStatus === 'confirmed';
    const isStale = st.reportStatus === 'stale';
    const curVerObj = st.reportVersions.find((v) => v.ver === st.currentVer) || st.reportVersions[0];
    const canEdit = isDraft && !c.isClosed;
    const ratioCalc = computeNegotiatedRatio(c);
    const evidenceSummary = `${snap.evidenceCount} selected`;
    const signedAdjustment = ratioCalc.netOppShift >= 0 ? `+${ratioCalc.netOppShift}%` : `${ratioCalc.netOppShift}%`;

    const bannerHtml = isStale
      ? `
        <ds-callout tone="warning" title="Needs review · ${esc(st.currentVer)}" class="ux-s4-callout">
          <span slot="icon" aria-hidden="true">${ICON_ALERT_TRIANGLE}</span>
          <p class="ux-s4-callout-text">Chart, evidence, ratio, modifiers, or video changed after confirmation. Notice sending is blocked.</p>
          <div slot="action" class="ux-s4-callout-actions">
            <ds-button variant="secondary" size="sm" data-ux-s4-act="view-changes">View changes</ds-button>
            <ds-button variant="primary" size="sm" data-ux-s4-act="new-version">Create new report version</ds-button>
          </div>
        </ds-callout>
      `
      : '';

    return `
      <div class="ux-s4-stack">
        ${bannerHtml}

        <div class="ux-s4-metrics">
          <div class="ux-s4-metric">
            <span class="ux-s4-metric__lbl">Chart / KNIA</span>
            <strong class="ux-s4-metric__val ux-s4-metric__val--chart ux-num">${esc(snap.chartLabel)}</strong>
            <span class="ux-s4-metric__sub">${esc(snap.chartTitle)}</span>
          </div>
          <div class="ux-s4-metric ux-s4-metric--primary">
            <span class="ux-s4-metric__lbl">Final ratio</span>
            <strong class="ux-s4-metric__val ux-num">${esc(snap.finalRatio)}</strong>
            ${renderSplitBarHtml({ cls: 'ux-s4-ratio-bar ux-ratio-bar--neutral', attrs: 'data-ux-s4-ratio-bar' })}
          </div>
          <div class="ux-s4-metric">
            <span class="ux-s4-metric__lbl">Evidence</span>
            <strong class="ux-s4-metric__val ux-num">${snap.evidenceCount} selected</strong>
            <span class="ux-s4-metric__sub ux-num">${snap.modifiersCount} adjustment factor${snap.modifiersCount === 1 ? '' : 's'} · <strong class="ux-s4-adjustment-total">${esc(signedAdjustment)}</strong></span>
          </div>
          <div class="ux-s4-metric">
            <span class="ux-s4-metric__lbl">${isConfirmed ? 'PDF status' : 'Updated'}</span>
            <strong class="ux-s4-metric__val">${isConfirmed ? (curVerObj?.exportedPdf ? 'Exported' : 'Ready') : esc(st.updatedAt)}</strong>
          </div>
        </div>

        <div class="ux-s4-grid ux-s4-report-grid">
          <div class="ux-s4-col">
            <section class="ux-s4-card ux-s4-card--primary" aria-label="Accident and scenario">
              <div class="ux-s4-card__head"><h4 class="ux-s4-card__title">Accident and scenario</h4></div>
              <div class="ux-s4-rows">
                <div class="ux-s4-row">
                  <div class="ux-s4-row__head"><span class="ux-s4-row__title">Accident information</span><ds-button variant="secondary" size="xs" data-ux-s4-view-section="accidentInfo" aria-label="View accident information">View details</ds-button></div>
                </div>
                <div class="ux-s4-row">
                  <div class="ux-s4-row__head"><span class="ux-s4-row__title">Main events</span><ds-button variant="secondary" size="xs" data-ux-s4-view-section="mainEvents">View events</ds-button></div>
                </div>
                <div class="ux-s4-row">
                  <div class="ux-s4-row__head"><span class="ux-s4-row__title">Chart &amp; KNIA basis</span><ds-button variant="secondary" size="xs" data-ux-s4-view-section="scenario">View details</ds-button></div>
                  <p class="ux-s4-row__desc">${esc(snap.chartTitle)}</p>
                </div>
              </div>
            </section>

            <section class="ux-s4-card ux-s4-card--primary" aria-label="Evidence and adjustments">
              <div class="ux-s4-card__head"><h4 class="ux-s4-card__title">Evidence and adjustments</h4></div>
              <div class="ux-s4-rows">
                <div class="ux-s4-row">
                  <div class="ux-s4-row__head"><span class="ux-s4-row__title">Selected evidence</span><ds-button variant="secondary" size="xs" data-ux-s4-view-evidence>View details</ds-button></div>
                  <p class="ux-s4-row__desc">${esc(evidenceSummary)}</p>
                </div>
                <div class="ux-s4-row">
                  <div class="ux-s4-row__head"><span class="ux-s4-row__title">Adjustment factors &amp; ratio</span></div>
                  <p class="ux-s4-row__desc">${snap.modifiersCount} adjustment factor${snap.modifiersCount === 1 ? '' : 's'} · <strong class="ux-s4-adjustment-total">${esc(signedAdjustment)}</strong></p>
                </div>
                <div class="ux-s4-row">
                  <div class="ux-s4-row__head"><span class="ux-s4-row__title">Uncertainty / missing data</span><ds-button variant="secondary" size="xs" data-ux-s4-view-section="uncertainty" aria-label="View uncertainty and missing data">View details</ds-button></div>
                </div>
              </div>
            </section>

            <section class="ux-s4-card ux-s4-card--primary" aria-label="Employee assessment">
              <div class="ux-s4-card__head"><h4 class="ux-s4-card__title">Employee assessment</h4><span class="ux-s4-tag-muted">${canEdit ? 'Draft' : 'Read-only'}</span></div>
              <div class="ux-s4-rows">
                ${[
                  ['explanation', 'Employee explanation'],
                  ['nextAction', 'Next action'],
                  ['internalNotes', 'Internal notes'],
                ].map(([key, label]) => `
                  <div class="ux-s4-row">
                    <div class="ux-s4-row__head">
                      <span class="ux-s4-row__title">${esc(label)}</span>
                      ${canEdit ? `<button type="button" class="ux-s4-inline-action" data-ux-s4-edit-report="${key}" aria-label="Edit ${esc(label)}">Edit</button>` : ''}
                    </div>
                    <p class="ux-s4-row__desc">${esc(st.fields[key] || 'Not provided')}</p>
                  </div>
                `).join('')}
              </div>
            </section>
          </div>

          <div class="ux-s4-col">
            <section class="ux-s4-card ux-s4-card--secondary" aria-label="Report status">
              <div class="ux-s4-card__head">
                <h4 class="ux-s4-card__title">Report status</h4>
                <ds-badge pill tone="${isStale ? 'yellow' : isConfirmed ? 'green' : 'default'}">${isStale ? 'Needs review' : isConfirmed ? 'Confirmed' : 'Draft'}</ds-badge>
              </div>
              ${isStale ? `
                <div class="ux-s4-stale-box">
                  <div class="ux-s4-stale-box__title"><span aria-hidden="true">${ICON_ALERT_TRIANGLE}</span><span>Source data changed</span></div>
                  <p class="ux-s4-stale-box__desc">${esc(st.sourceChanges[0]?.field || 'Source data')} changed after ${esc(st.currentVer)} was confirmed.</p>
                  <ds-button variant="secondary" size="sm" data-ux-s4-act="view-changes">View changes</ds-button>
                </div>
              ` : `
                <p class="ux-s4-row__desc">${isConfirmed ? 'This version is confirmed and read-only.' : 'Review the report before confirming this version.'}</p>
                <p class="ux-s4-row__desc">${isConfirmed ? 'Source data has not changed since confirmation.' : 'The draft reflects the current source data.'}</p>
                <div class="ux-s4-card__actions">
                  <ds-button variant="secondary" size="sm" data-ux-s4-act="preview-report">Preview report</ds-button>
                  ${isConfirmed ? `<ds-button variant="secondary" size="sm" data-ux-s4-act="export-pdf">${ICON_EXPORT_DOC}<span>Export PDF</span></ds-button>` : ''}
                </div>
              `}
            </section>

            <section class="ux-s4-card ux-s4-card--secondary" aria-label="Version history">
              <div class="ux-s4-card__head">
                <h4 class="ux-s4-card__title">Version history</h4>
                ${!c.isClosed && (isConfirmed || isStale) ? '<ds-button variant="secondary" size="sm" data-ux-s4-act="new-version">Create new version</ds-button>' : ''}
              </div>
              <div class="ux-s4-history-list">
                  ${st.reportVersions.map((v, idx) => `
                    <div class="ux-s4-history-row ux-s4-history-row--version">
                      <button type="button" class="ux-s4-history-link" data-ux-s4-open-ver="${idx}">${esc(v.ver)} · ${esc(v.status === 'confirmed' ? 'Confirmed' : v.status === 'stale' ? 'Needs review' : v.status === 'draft' ? 'Current draft' : 'Archived')}</button>
                      <span class="ux-s4-history-date ux-num">${esc(v.createdAt)}</span>
                    </div>
                  `).join('')}
              </div>
            </section>
          </div>
        </div>

      </div>
    `;
  };

  const renderNoticeTabHtml = (c, st) => {
    const isLocked = st.reportStatus !== 'confirmed';
    const isStale = st.reportStatus === 'stale';
    const n = st.notice;
    const link = getActiveLink(st);
    const linkBad = link && (link.status === 'revoked' || link.status === 'expired');
    const lockAttr = isLocked || c.isClosed ? 'disabled' : '';
    const editAttr = isLocked || c.isClosed || n.status !== 'draft' ? 'disabled' : '';

    const topBannerHtml = isStale
      ? `
        <ds-callout tone="warning" title="Customer notice locked · Source report ${esc(st.currentVer)} needs review" class="ux-s4-callout">
          <span slot="icon" aria-hidden="true">${ICON_ALERT_TRIANGLE}</span>
          <p class="ux-s4-callout-text">Chart, evidence, ratio, or analysis data changed. Confirm a new report version before editing, linking, or sending.</p>
          <div slot="action" class="ux-s4-callout-actions">
            <ds-button variant="secondary" size="sm" data-ux-s4-act="view-changes">View changes</ds-button>
            <ds-button variant="primary" size="sm" data-ux-s4-act="new-version">Create new report version</ds-button>
          </div>
        </ds-callout>
      `
      : isLocked
        ? `
          <ds-callout tone="warning" title="Customer notice locked · Report ${esc(st.currentVer)} is still a draft" class="ux-s4-callout">
            <span slot="icon" aria-hidden="true">${ICON_ALERT_CIRCLE}</span>
            <p class="ux-s4-callout-text">Confirm the Internal report first so customer-facing conclusion and next action match an approved snapshot.</p>
            <div slot="action">
              <ds-button variant="primary" size="sm" data-ux-s4-act="go-report">Go to Internal report</ds-button>
            </div>
          </ds-callout>
        `
        : '';

    const linkTone = link?.status === 'active' ? 'green' : (link?.status === 'revoked' ? 'red' : 'yellow');
    const linkLabel = link?.status === 'active' ? 'Active' : (link?.status === 'revoked' ? 'Revoked' : 'Expired');

    const statusBlockHtml = n.status === 'approved'
      ? `
        <ds-callout tone="success" title="Notice approved · v${n.versionNum}" class="ux-s4-callout ux-s4-callout--compact">
          <span slot="icon" aria-hidden="true">${ICON_CHECK}</span>
          <p class="ux-s4-callout-text">Approved for ${esc([n.channels.email ? 'Email' : '', n.channels.kakao ? 'Kakao' : ''].filter(Boolean).join(' + '))}. Ready to deliver.</p>
        </ds-callout>
      `
      : n.status === 'sent'
        ? `
          <ds-callout tone="success" title="Notice sent · v${n.versionNum}" class="ux-s4-callout ux-s4-callout--compact">
            <span slot="icon" aria-hidden="true">${ICON_CHECK}</span>
            <p class="ux-s4-callout-text">Delivered via ${esc([n.channelResults.email === 'sent' ? 'Email' : '', n.channelResults.kakao === 'sent' ? 'Kakao' : ''].filter(Boolean).join(' + '))}. Customer output isolated from internal report.</p>
          </ds-callout>
        `
        : n.status === 'failed'
          ? `
            <ds-callout tone="danger" title="Partial send failure · Email sent · Kakao failed" class="ux-s4-callout ux-s4-callout--compact">
              <span slot="icon" aria-hidden="true">${ICON_ALERT_CIRCLE}</span>
              <p class="ux-s4-callout-text">Approved version v${n.versionNum} is preserved. Retry Kakao or edit draft.</p>
            </ds-callout>
          `
          : '';

    return `
      <div class="ux-s4-stack">
        ${topBannerHtml}

        <div class="ux-s4-grid ux-s4-grid--notice" data-locked="${isLocked}">
          <div class="ux-s4-col">
            <section class="ux-s4-card ux-s4-card--primary" aria-label="Compose notice content">
              <div class="ux-s4-card__head">
                <h4 class="ux-s4-card__title">Compose notice content</h4>
                <ds-badge pill tone="default">Report ${esc(st.currentVer)}</ds-badge>
              </div>
              <div class="ux-s4-check-compose">
                <div class="ux-s4-compose-item">
                  <ds-checkbox aria-label="Processing result and conclusion" data-ux-s4-nblock="result" ${n.blocks.result ? 'checked' : ''} ${editAttr}>Processing result &amp; conclusion</ds-checkbox>
                  <div class="ux-s4-compose-item__meta">
                    <button type="button" class="ux-s4-inline-action" aria-label="Edit processing result and conclusion" data-ux-s4-edit-notice="result" ${editAttr}>Edit wording</button>
                  </div>
                </div>
                <div class="ux-s4-compose-item">
                  <ds-checkbox aria-label="Final fault ratio" data-ux-s4-nblock="ratio" ${n.blocks.ratio ? 'checked' : ''} ${editAttr}>Final fault ratio</ds-checkbox>
                  <div class="ux-s4-compose-item__meta">
                    <button type="button" class="ux-s4-inline-action" aria-label="Edit final fault ratio" data-ux-s4-edit-notice="ratio" ${editAttr}>Edit wording</button>
                  </div>
                </div>
                <div class="ux-s4-compose-item">
                  <ds-checkbox aria-label="Next action" data-ux-s4-nblock="nextAction" ${n.blocks.nextAction ? 'checked' : ''} ${editAttr}>Next action</ds-checkbox>
                  <div class="ux-s4-compose-item__meta">
                    <button type="button" class="ux-s4-inline-action" aria-label="Edit next action" data-ux-s4-edit-notice="nextAction" ${editAttr}>Edit wording</button>
                  </div>
                </div>
                <div class="ux-s4-compose-item">
                  <ds-checkbox aria-label="Result view link" data-ux-s4-nblock="resultLink" ${n.blocks.resultLink ? 'checked' : ''} ${editAttr}>Result view link</ds-checkbox>
                </div>
              </div>
              ${n.validationError ? `
                <ds-callout tone="danger" title="${esc(n.validationError)}" class="ux-s4-callout ux-s4-callout--compact">
                  <span slot="icon" aria-hidden="true">${ICON_ALERT_CIRCLE}</span>
                </ds-callout>
              ` : ''}
            </section>

            <section class="ux-s4-card" aria-label="Result view link">
              <div class="ux-s4-card__head">
                <h4 class="ux-s4-card__title">Result view link</h4>
                <ds-badge pill tone="${linkTone}">${esc(linkLabel)}</ds-badge>
              </div>
              <div class="ux-s4-link-box" data-state="${esc(link?.status || 'active')}">
                <div class="ux-s4-link-box__url">${esc(link?.url || '')}</div>
                <div class="ux-s4-link-box__meta">
                  ${linkBad ? `Link ${esc(linkLabel.toLowerCase())} — create a new link before sharing.` : `Expires ${esc(link?.expiresAt || '')} · View-only · No login · No video`}
                </div>
                <div class="ux-s4-link-box__actions">
                  <ds-button variant="secondary" size="xs" data-ux-s4-act="copy-link" ${isLocked || linkBad ? 'disabled' : ''}>${ICON_COPY_SM}<span>Copy</span></ds-button>
                  <ds-button variant="secondary" size="xs" data-ux-s4-act="open-link" ${isLocked || linkBad ? 'disabled' : ''}>Open page</ds-button>
                  ${linkBad ? `<ds-button variant="primary" size="xs" data-ux-s4-act="regen-link" ${editAttr}>Create new link</ds-button>` : ''}
                  <ds-menu placement="bottom-end" data-ux-s4-link-menu label="Link actions">
                    <ds-button slot="trigger" variant="ghost" size="xs" ${editAttr}><span>More</span>${ICON_CHEVRON_DOWN_SM}</ds-button>
                    <ds-menu-item value="regen-link">Create new link</ds-menu-item>
                    <ds-menu-item value="revoke-link" danger>Revoke link</ds-menu-item>
                    <ds-menu-item value="expire-link">Simulate expired</ds-menu-item>
                    <ds-menu-item value="toggle-link-history">${st.linkHistoryOpen ? 'Hide link history' : 'View link history'}</ds-menu-item>
                  </ds-menu>
                </div>
              </div>
              ${st.linkHistoryOpen ? `
                <div class="ux-s4-history-list">
                  ${n.links.map((lk) => `
                    <div class="ux-s4-history-row">
                      <span>${esc(lk.id)} · ${esc(lk.expiresAt)}</span>
                      <ds-badge pill tone="${lk.status === 'active' ? 'green' : lk.status === 'revoked' ? 'red' : 'yellow'}">${esc(lk.status)}</ds-badge>
                    </div>
                  `).join('')}
                </div>
              ` : ''}
            </section>

            <section class="ux-s4-card" aria-label="Delivery channels and actions">
              <div class="ux-s4-card__head">
                <h4 class="ux-s4-card__title">Delivery channels</h4>
                <span class="ux-s4-tag-muted">Select one or both</span>
              </div>
              <div class="ux-s4-channels">
                <ds-checkbox aria-label="Email" data-ux-s4-channel="email" ${n.channels.email ? 'checked' : ''} ${editAttr}>Email</ds-checkbox>
                <ds-checkbox aria-label="Kakao" data-ux-s4-channel="kakao" ${n.channels.kakao ? 'checked' : ''} ${editAttr}>Kakao</ds-checkbox>
              </div>
              ${statusBlockHtml}
              <div class="ux-s4-actions ux-s4-actions--compact">
                ${n.status === 'approved' ? `
                  <ds-button variant="primary" data-ux-s4-act="send-notice" ${lockAttr}>Send customer notice</ds-button>
                  <ds-button variant="secondary" data-ux-s4-act="edit-notice-draft" ${lockAttr}>Edit draft</ds-button>
                  <ds-button variant="ghost" data-ux-s4-act="cancel-send" ${lockAttr}>Cancel send</ds-button>
                  <ds-button variant="ghost" size="xs" data-ux-s4-act="send-notice-fail" ${lockAttr}>Simulate Kakao fail</ds-button>
                ` : n.status === 'failed' ? `
                  <ds-button variant="primary" data-ux-s4-act="retry-send" ${lockAttr}>${ICON_RETRY_SM}<span>Retry Kakao</span></ds-button>
                  <ds-button variant="secondary" data-ux-s4-act="edit-notice-draft" ${lockAttr}>Edit draft</ds-button>
                  <ds-button variant="ghost" data-ux-s4-act="cancel-retry" ${lockAttr}>Cancel retry</ds-button>
                ` : n.status === 'sent' ? `
                  <ds-button variant="secondary" data-ux-s4-act="preview-notice">View sent version</ds-button>
                  <ds-button variant="primary" data-ux-s4-act="create-notice-update" ${lockAttr}>Create update</ds-button>
                ` : `
                  <ds-button variant="secondary" data-ux-s4-act="save-notice" ${lockAttr}>Save draft</ds-button>
                  <ds-button variant="secondary" data-ux-s4-act="preview-notice" ${lockAttr}>Preview</ds-button>
                  <ds-button variant="primary" data-ux-s4-act="approve-notice" ${lockAttr}>Approve content</ds-button>
                `}
              </div>
            </section>
          </div>

          <div class="ux-s4-col">
            <section class="ux-s4-card ux-s4-card--primary" aria-label="Customer preview">
              <div class="ux-s4-card__head">
                <h4 class="ux-s4-card__title">What customer will see</h4>
                <span class="ux-s4-tag-muted">Live preview</span>
              </div>
              <div class="ux-s4-customer-paper ux-s4-customer-paper--compact">
                <div class="ux-s4-customer-paper__head">
                  <strong>Accident case result</strong>
                  <span class="ux-s4-customer-paper__meta">${esc(c.id)} · ${esc(c.customerName || 'Insured')}</span>
                </div>
                ${n.blocks.result ? `<div class="ux-s4-customer-paper__sec"><span class="ux-s4-customer-paper__lbl">Processing result &amp; conclusion</span><p>${esc(n.customText.result)}</p></div>` : ''}
                ${n.blocks.ratio ? `<div class="ux-s4-customer-paper__ratio"><span class="ux-s4-customer-paper__lbl">Final fault ratio</span><strong>${esc(n.customText.ratio)}</strong></div>` : ''}
                ${n.blocks.nextAction ? `<div class="ux-s4-customer-paper__sec"><span class="ux-s4-customer-paper__lbl">Next action</span><p>${esc(n.confirmedNextAction)}</p></div>` : ''}
                ${n.blocks.resultLink ? `<div class="ux-s4-customer-paper__link">${linkBad ? 'New result link required before sharing' : 'View result online (no login · view-only)'}</div>` : ''}
              </div>
            </section>

            <section class="ux-s4-card ux-s4-card--secondary" aria-label="Notice history">
              <div class="ux-s4-card__head">
                <h4 class="ux-s4-card__title">Notice history</h4>
                <ds-button variant="ghost" size="xs" data-ux-s4-toggle="noticeHistoryOpen" aria-expanded="${st.noticeHistoryOpen}">
                  ${st.noticeHistoryOpen ? 'Collapse' : `Expand (${n.history.length})`}
                </ds-button>
              </div>
              ${st.noticeHistoryOpen ? (n.history.length ? `
                <div class="ux-s4-history-list">
                  ${n.history.map((h) => `
                    <div class="ux-s4-history-row">
                      <div class="ux-s4-history-row__info">
                        <strong>v${h.ver} · ${esc(h.channels)} · ${esc(h.statusLabel)}</strong>
                        <span>Report ${esc(h.reportVer)} · ${esc(h.channelSummary)} · ${esc(h.sentAt)}</span>
                      </div>
                      ${h.hasFailedChannel ? `<ds-button variant="ghost" size="xs" data-ux-s4-act="retry-send" ${lockAttr}>Retry</ds-button>` : ''}
                    </div>
                  `).join('')}
                </div>
              ` : '<p class="ux-s4-muted-line">No notices sent yet for this case.</p>') : `<p class="ux-s4-muted-line">${n.history.length ? `${n.history[0].channels} · ${n.history[0].channelSummary}` : 'No sent history yet'}</p>`}
            </section>
          </div>
        </div>
      </div>
    `;
  };

  const renderStep4 = (c) => {
    const panel = ctx.fn.stepPanels[4];
    if (!panel || !c) return;
    const primaryScrollEl = document.querySelector('.ds-detail-workspace--primary');
    const prevScrollTop = primaryScrollEl && panel.querySelector('.ux-s4-root') ? primaryScrollEl.scrollTop : null;
    const st = syncExportStaleness(c);
    const snap = computeSourceSnapshot(c);
    const closeDisposition = c.closeReason || 'Mutual settlement';
    const isLocked = st.reportStatus !== 'confirmed';
    const noticeLabel = isLocked ? 'Locked' : c.isClosed ? 'Read-only' : st.notice.status === 'approved' ? 'Approved' : st.notice.status === 'sent' ? 'Sent' : st.notice.status === 'failed' ? 'Needs attention' : 'Ready';
    const noticeTone = isLocked || st.notice.status === 'failed' ? 'yellow' : c.isClosed ? 'default' : 'green';
    panel.innerHTML = `
      <div class="ux-section ux-s4-root">
        <section class="ux-info-canvas" aria-label="Report and customer notice">
          <div class="ux-canvas-head">
            <div class="ux-canvas-head__title-group">
              <h3 class="ux-canvas-head__title ux-s4-page-title">${c.isClosed ? `Closed · ${esc(closeDisposition)}` : 'Complete case'}</h3>
            </div>
            <div class="ux-toolbar-group">
              ${c.isClosed ? '<ds-button variant="secondary" data-ux-reopen-case>Reopen case</ds-button>' : ''}
            </div>
          </div>

          <ds-tabs class="ux-s4-tabs" data-ux-s4-tabs value="${esc(st.activeTab)}" label="Export output sections">
            <ds-tab slot="tab" value="report"><span class="ux-s4-tab-full">Internal report</span><span class="ux-s4-tab-short">Report</span> <ds-badge pill tone="${st.reportStatus === 'confirmed' ? 'green' : st.reportStatus === 'stale' ? 'yellow' : 'default'}">${esc(st.currentVer)}</ds-badge></ds-tab>
            <ds-tab slot="tab" value="notice"><span class="ux-s4-tab-full">Customer notice</span><span class="ux-s4-tab-short">Notice</span> <ds-badge pill tone="${noticeTone}">${noticeLabel}</ds-badge></ds-tab>

            <ds-tab-panel class="ux-tabpanel" value="report">
              ${renderReportTabHtml(c, st, snap)}
            </ds-tab-panel>
            <ds-tab-panel class="ux-tabpanel" value="notice">
              ${renderNoticeTabHtml(c, st)}
            </ds-tab-panel>
          </ds-tabs>
        </section>
      </div>
    `;

    panel.querySelector('[data-ux-s4-ratio-bar]')?.style.setProperty('--ratio-a', String(snap.finalOur / 100));

    panel.querySelector('[data-ux-reopen-case]')?.addEventListener('click', () => ctx.fn.reopenCase(c));

    const s4TabsEl = panel.querySelector('[data-ux-s4-tabs]');
    if (s4TabsEl) {
      bindZeroJumpTabStage({
        tabsEl: s4TabsEl,
        stageEl: s4TabsEl,
        scrollEl: primaryScrollEl,
      });
    }
    s4TabsEl?.addEventListener('ds-change', (e) => {
      if (e.target !== s4TabsEl) return;
      const next = e.detail?.value;
      if ((next === 'report' || next === 'notice') && next !== st.activeTab) {
        st.activeTab = next;
      }
    });

    panel.querySelectorAll('[data-ux-s4-view-section]').forEach((btn) => {
      btn.addEventListener('click', () => openReadOnlySectionModal(c, btn.dataset.uxS4ViewSection));
    });

    panel.querySelector('[data-ux-s4-view-evidence]')?.addEventListener('click', () => openSelectedEvidenceModal(c));

    panel.querySelectorAll('[data-ux-s4-jump]').forEach((btn) => {
      btn.addEventListener('click', () => ctx.fn.selectStep(Number(btn.dataset.uxS4Jump) || 1));
    });

    panel.querySelectorAll('[data-ux-s4-edit-report]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (c.isClosed || st.reportStatus !== 'draft') return;
        const key = btn.dataset.uxS4EditReport;
        if (key === 'nextAction') {
          const row = btn.closest('.ux-s4-row');
          const desc = row?.querySelector('.ux-s4-row__desc');
          if (!row || !desc) return;
          const editor = document.createElement('textarea');
          editor.className = 'ux-s4-inline-editor';
          editor.rows = 3;
          editor.setAttribute('aria-label', 'Next action');
          editor.value = st.fields.nextAction || '';
          desc.replaceWith(editor);
          btn.hidden = true;
          const actions = document.createElement('div');
          actions.className = 'ux-s4-inline-editor-actions';
          actions.innerHTML = '<ds-button variant="secondary" size="xs" data-ux-s4-cancel-edit>Cancel</ds-button><ds-button variant="primary" size="xs" data-ux-s4-save-edit>Save</ds-button>';
          row.append(actions);
          actions.querySelector('[data-ux-s4-cancel-edit]')?.addEventListener('click', () => renderStep4(c));
          actions.querySelector('[data-ux-s4-save-edit]')?.addEventListener('click', () => {
            st.fields.nextAction = editor.value.trim();
            st.updatedAt = nowStamp();
            logActivity(c.id, 'REPORT', 'Updated employee next action', 'Adjuster');
            renderStep4(c);
          });
          editor.focus();
          return;
        }
        const labels = {
          explanation: 'Employee explanation',
          nextAction: 'Next action',
          internalNotes: 'Internal notes',
        };
        const lbl = labels[key] || 'Field';
        openEditFieldModal(c, 'report', key, lbl, st.fields[key]);
      });
    });

    panel.querySelectorAll('[data-ux-s4-edit-notice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (c.isClosed || st.reportStatus !== 'confirmed' || st.notice.status !== 'draft') return;
        const key = btn.dataset.uxS4EditNotice;
        const labels = {
          result: 'Processing result & conclusion wording',
          ratio: 'Final fault ratio wording',
          nextAction: 'Next action wording',
        };
        const lbl = labels[key] || 'Notice wording';
        const val = key === 'nextAction' ? st.notice.confirmedNextAction : st.notice.customText[key];
        openEditFieldModal(c, 'notice', key, lbl, val);
      });
    });

    panel.querySelectorAll('[data-ux-s4-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prop = btn.dataset.uxS4Toggle;
        st[prop] = !st[prop];
        renderStep4(c);
      });
    });

    panel.querySelectorAll('[data-ux-s4-open-ver]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.uxS4OpenVer);
        const snapObj = st.reportVersions[idx];
        if (snapObj) openStep4PreviewModal(c, 'report', snapObj);
      });
    });

    panel.querySelectorAll('[data-ux-s4-nblock]').forEach((chk) => {
      chk.addEventListener('ds-change', (e) => {
        e.stopPropagation();
        if (c.isClosed || st.reportStatus !== 'confirmed' || st.notice.status !== 'draft') return;
        const key = chk.dataset.uxS4Nblock;
        st.notice.blocks[key] = Boolean(e.detail?.checked);
        st.notice.validationError = '';
        renderStep4(c);
      });
    });

    panel.querySelectorAll('[data-ux-s4-channel]').forEach((chk) => {
      chk.addEventListener('ds-change', (e) => {
        e.stopPropagation();
        if (c.isClosed || st.reportStatus !== 'confirmed' || st.notice.status !== 'draft') return;
        const ch = chk.dataset.uxS4Channel;
        st.notice.channels[ch] = Boolean(e.detail?.checked);
        st.notice.validationError = '';
        renderStep4(c);
      });
    });

    const handleLinkAction = (val) => {
      const linkObj = getActiveLink(st);
      if (val === 'revoke-link' && linkObj) {
        linkObj.status = 'revoked';
        logActivity(c.id, 'REPORT', `Revoked customer result link ${linkObj.id}`, 'Adjuster');
        showUxToast('Result link revoked. Create a new link before sharing.');
        renderStep4(c);
      } else if (val === 'expire-link' && linkObj) {
        linkObj.status = 'expired';
        logActivity(c.id, 'REPORT', `Customer result link ${linkObj.id} expired`, 'System');
        showUxToast('Result link marked expired. Create a new link before sharing.');
        renderStep4(c);
      } else if (val === 'regen-link') {
        st.notice.links.forEach((lk) => {
          if (lk.status === 'active') lk.status = 'revoked';
        });
        const nextId = `v${st.notice.links.length + 1}`;
        st.notice.links.unshift({
          id: nextId,
          url: `https://result.smtratio.app/r/${String(c.id || 'case').toLowerCase()}-${Math.random().toString(36).slice(2, 6)}`,
          status: 'active',
          createdAt: nowStamp(),
          expiresAt: '2026-12-23 23:59',
        });
        logActivity(c.id, 'REPORT', `Created new customer result link ${nextId}`, 'Adjuster');
        showUxToast(`Created new active result link (${nextId}).`);
        renderStep4(c);
      } else if (val === 'toggle-link-history') {
        st.linkHistoryOpen = !st.linkHistoryOpen;
        renderStep4(c);
      }
    };

    panel.querySelector('[data-ux-s4-link-menu]')?.addEventListener('ds-select', (e) => {
      if (e.detail?.value) handleLinkAction(e.detail.value);
    });

    panel.querySelectorAll('[data-ux-s4-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.uxS4Act;
        const n = st.notice;
        const linkObj = getActiveLink(st);

        if (act === 'preview-report') openStep4PreviewModal(c, 'report');
        else if (act === 'view-changes') openStep4PreviewModal(c, 'changes');
        else if (act === 'save-draft') {
          st.updatedAt = nowStamp();
          showUxToast(`Report draft ${st.currentVer} saved.`);
          renderStep4(c);
        } else if (act === 'confirm-report') confirmStep4Report(c);
        else if (act === 'rerun-ai') {
          c.analysisDone = false;
          c.lowMatchSimulation = false;
          c.evidenceAnalysedChart = null;
          c.step3AnalysedKey = null;
          if (ctx.fn.analysingEl) delete ctx.fn.analysingEl.dataset.renderedKey;
          if (ctx.fn.step2AnalysingEl) delete ctx.fn.step2AnalysingEl.dataset.renderedKey;
          if (ctx.fn.step3AnalysingEl) delete ctx.fn.step3AnalysingEl.dataset.renderedKey;
          logActivity(c.id, 'REPORT', `Restarted AI analysis from Step 1 (report ${st.currentVer} needed review)`, 'Adjuster');
          showUxToast('Re-running AI analysis from Step 1…');
          ctx.fn.selectStep(1);
        } else if (act === 'new-version') createNewStep4ReportVersion(c);
        else if (act === 'export-pdf') exportStep4Pdf(c, false);
        else if (act === 'download-archive') exportStep4Pdf(c, true);
        else if (act === 'go-notice') {
          st.activeTab = 'notice';
          if (s4TabsEl) s4TabsEl.value = 'notice';
          else renderStep4(c);
        } else if (act === 'go-report') {
          st.activeTab = 'report';
          if (s4TabsEl) s4TabsEl.value = 'report';
          else renderStep4(c);
        } else if (act === 'copy-link' && linkObj) copySecureLink(linkObj.url);
        else if (act === 'open-link') openStep4PreviewModal(c, 'customer-page');
        else if (act === 'regen-link') handleLinkAction('regen-link');
        else if (act === 'save-notice') showUxToast(`Customer notice draft v${n.versionNum} saved.`);
        else if (act === 'preview-notice') openStep4PreviewModal(c, 'notice');
        else if (act === 'approve-notice') {
          const missingRequired = ['result', 'ratio', 'nextAction'].some((k) => !n.blocks[k]);
          const missingChannel = !n.channels.email && !n.channels.kakao;
          const badLink = n.blocks.resultLink && linkObj && linkObj.status !== 'active';
          if (missingRequired) {
            n.validationError = 'Select all required content blocks before approving.';
          } else if (badLink) {
            n.validationError = 'Active result link is revoked or expired. Create a new link or uncheck Result view link.';
          } else if (missingChannel) {
            n.validationError = 'Select at least one delivery channel (Email or Kakao).';
          } else {
            n.validationError = '';
            n.status = 'approved';
            logActivity(c.id, 'REPORT', `Approved customer notice v${n.versionNum} (Report ${st.currentVer})`, 'Adjuster');
            showUxToast(`Customer notice v${n.versionNum} approved.`);
          }
          renderStep4(c);
        } else if (act === 'cancel-send') {
          n.status = 'draft';
          showUxToast('Send cancelled. Draft and approved wording preserved.');
          renderStep4(c);
        } else if (act === 'edit-notice-draft' || act === 'cancel-retry') {
          n.status = 'draft';
          renderStep4(c);
        } else if (act === 'send-notice' || act === 'send-notice-fail') {
          const isPartialFail = act === 'send-notice-fail' && n.channels.kakao;
          const chList = [n.channels.email ? 'Email' : '', n.channels.kakao ? 'Kakao' : ''].filter(Boolean).join(' + ');
          n.channelResults = {
            email: n.channels.email ? 'sent' : 'pending',
            kakao: n.channels.kakao ? (isPartialFail ? 'failed' : 'sent') : 'pending',
          };
          n.status = isPartialFail ? 'failed' : 'sent';
          const summary = [
            n.channels.email ? `Email ${n.channelResults.email}` : '',
            n.channels.kakao ? `Kakao ${n.channelResults.kakao}` : '',
          ].filter(Boolean).join(' · ');
          n.history.unshift({
            ver: n.versionNum,
            reportVer: st.currentVer,
            channels: chList,
            statusLabel: isPartialFail ? 'Partial fail' : 'Sent',
            channelSummary: summary,
            sentAt: nowStamp(),
            hasFailedChannel: isPartialFail,
          });
          logActivity(c.id, 'REPORT', `Notice v${n.versionNum}: ${summary}`, 'Adjuster');
          showUxToast(isPartialFail ? 'Email sent · Kakao delivery failed. Retry available.' : `Customer notice sent (${summary}).`);
          renderStep4(c);
        } else if (act === 'retry-send') {
          n.channelResults.kakao = 'sent';
          n.status = 'sent';
          if (n.history[0]?.hasFailedChannel) {
            n.history[0].hasFailedChannel = false;
            n.history[0].statusLabel = 'Sent (Retried)';
            n.history[0].channelSummary = 'Email sent · Kakao sent';
          }
          logActivity(c.id, 'REPORT', `Retried Kakao delivery for notice v${n.versionNum} — succeeded`, 'Adjuster');
          showUxToast('Kakao delivery retry succeeded.');
          renderStep4(c);
        } else if (act === 'create-notice-update') {
          n.versionNum += 1;
          n.status = 'draft';
          n.channelResults = { email: 'pending', kakao: 'pending' };
          showUxToast(`Created new customer notice draft v${n.versionNum}.`);
          renderStep4(c);
        }
      });
    });

    if (prevScrollTop != null && primaryScrollEl) {
      primaryScrollEl.scrollTop = prevScrollTop;
    }

    ctx.fn.renderFloatBar(c);
  };

  ctx.fn.renderStep4 = renderStep4;
  ctx.fn.goToStep4Notice = (c) => {
    const st = ensureExportState(c);
    if (!st || !c) return;
    st.activeTab = 'notice';
    renderStep4(c);
  };
  ctx.fn.openExportReportPreview = (c, _heading) => openStep4PreviewModal(c, 'report');
  ctx.fn.confirmStep4Report = confirmStep4Report;
  ctx.fn.createNewStep4ReportVersion = createNewStep4ReportVersion;
  ctx.fn.exportStep4Pdf = (c) => exportStep4Pdf(c, false);
}
