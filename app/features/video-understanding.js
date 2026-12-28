import { ICON_FILE_VIDEO, ICON_PLUS, ICON_ARROW_RIGHT, ICON_CHEVRON_DOWN_SM, ICON_STOP_SM } from '../data/icons.js';
import { STAGE_META } from '../data/constants.js';
import { createDemoStep1Result } from '../data/step1-results.js';
import { esc, formatSecMMSS } from '../shared/formatters.js';
import { getPartyRoleLabel, normalizeCaseVideosFromRows } from '../shared/party-statements.js';
import { caseHasReadableFieldReport } from '../shared/field-report.js';
import { createTablePagination, renderWorkspacePaginationHtml } from '../shared/table-pagination.js';
import { createConfirmDialogController } from '../shared/confirm-dialog.js';
import { renderEmptyStateHtml } from '../shared/ui-patterns.js';
import { createEvidenceCards } from './workbench/step2-evidence.js';
import { registerFloatBar } from './workbench/float-bar.js';
import { registerStep4Export } from './workbench/step4-export.js';
import { needsFactChoice, setFactResolution } from '../shared/case-facts.js';
import { clearCameraPreviews } from './analysing/step1-media.js';

// One in-memory queue for the video prototype. The fixtures never enter the four-step workflow.
const statuses = {
  analysing: [STAGE_META.analyzing.label, STAGE_META.analyzing.badge],
  needs: [STAGE_META.undetermined.label, STAGE_META.undetermined.badge],
  ready: ['Ready for review', 'cyan'],
  confirmed: ['Confirmed', 'green'],
  outside: ['Out of scope', 'default'],
};
const badge = (label, tone = 'default') => `<ds-badge pill tone="${tone}">${esc(label)}</ds-badge>`;
const clock = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const sampleVideos = name => normalizeCaseVideosFromRows([{ slot: 1, file: { name } }]);
const clip = c => c.videos.find(v => v.present);
const sample = c => !c.videos.some(v => v.localFile) && clip(c)?.slot === 1;
const canExport = c => c.status === 'ready' || c.status === 'confirmed';
const sampleCase = id => ({
  id, step: 1, updated: '10:42', status: 'ready', conflict: true,
  videos: sampleVideos('front-snow.mp4'),
  fieldReport: {
    sample: true, fileName: 'Field report.pdf', fileType: 'pdf', sizeKb: 186, status: 'ready',
    excerpts: [{ text: 'Narrow road with no center line.' }],
  },
  partyStatements: [
    { id: 'statement-1', party: 'counterparty', title: 'Road conditions', statement: 'There was no snow beside the road.' },
    { id: 'stmt-driver', party: 'insured', title: 'Driver response', statement: 'I slowed down before the bend.' },
  ],
  manualFacts: [{ id: 'manual-bend', type: 'text', group: 'Location', title: 'Roadside barrier',
    supportText: 'A barrier runs along the outside of the bend.' }],
});

// Example observations from the existing Front demo. No inference from uploaded footage.
function factsFor(c) {
  if (c.unreadable || c.status === 'analysing' || c.stopped) return [];
  if (!sample(c)) {
    return c.videos.filter(v => v.present).map(camera => ({
      shortName: camera.label, description: camera.name, keyframes: [], confidence: null, reading: 'Uploaded clip',
      timeRange: { cam: camera.slot, camLabel: camera.label, startMasterSec: camera.masterStartSec, endMasterSec: camera.masterStartSec + camera.durationSec },
      evidence: [],
    }));
  }
  const { facts: [, road, approach] } = createDemoStep1Result(c, 0);
  const close = { ...approach, timeRange: { ...approach.timeRange, endMasterSec: 12 }, keyframes: approach.keyframes.slice(0, 2) };
  const observation = (frame, shortName, description, confidence, reading = 'Present') =>
    ({ ...frame, shortName, description, confidence, reading, evidence: [] });
  const markings = observation(close, 'Center line', 'Snow obscures the markings. Check the field report for the center line.', null, 'Unreadable');
  const layout = observation(road, road.shortName, road.description, road.confidence);
  if (c.fieldReport?.sample) {
    layout.evidence.push(['Field report', 'The vehicles were on a narrow road.']);
    layout.match = 'Matched';
    markings.evidence.push(['Field report', 'There was no center line.']);
  } else if (c.fieldReport) {
    markings.evidence.push(['Field report', c.fieldReport.fileName]);
  }
  return [
    markings, layout,
    observation(approach, 'Approach', 'The insured and the red car approach from opposite directions.', approach.confidence),
    observation(road, 'Signs & signals', 'The camera does not show whether signals apply here.', null, 'Unreadable'),
    observation(road, 'Road conditions', 'Daylight. Snow covers the road edges.', 96),
    observation(road, 'Traffic queue', 'No queue is visible on the bend.', 89, 'Absent'),
    observation(close, 'Vehicle type', 'The oncoming vehicle is a red passenger car.', 94),
    observation(close, 'Vehicle count', 'One oncoming vehicle is visible ahead of the insured.', 94),
    observation(road, 'Movement', 'The insured follows the left bend.', 89),
    observation(close, 'Road position', 'The red car’s position relative to the road midpoint is unclear.', null, 'Unreadable'),
    observation(approach, 'Speed change', 'Braking cannot be verified from these frames. Check another camera or the driver’s statement.', null, 'Unreadable'),
    observation(close, 'Signalling', 'Glare makes the red car’s indicators hard to distinguish.', 54, 'Needs review'),
    observation(close, 'Distance', 'The distance between the two vehicles decreases.', 94),
    observation(close, 'Visibility of the other car', 'The red car is in view as the vehicles approach.', 94),
    observation(approach, 'Contact', 'The view blurs. The point of contact is unclear.', null, 'Unreadable'),
  ];
}

const disclosure = (label, contents, cls = '') => `<details class="${cls}"><summary>${label}${ICON_CHEVRON_DOWN_SM}</summary>${contents}</details>`;
const cardTitle = (text, icon = '') => `<div class="ux-s4-card__title-group">
  ${icon ? `<span class="ux-s4-card__icon" aria-hidden="true">${icon}</span>` : ''}
  <h3 class="ux-s4-card__title">${text}</h3></div>`;
const linkFact = (index, text) => `<button type="button" class="ux-ev-tag" data-vu-link="${esc(index)}">${esc(text)}${ICON_ARROW_RIGHT}</button>`;
const groups = ['Location', 'Participants', 'Actions', 'Relationships'];
const chart = {
  code: '차32-1', short: 'Scenario 차32-1', title: 'Oncoming vehicles on a narrow road',
  baseRatio: '50 : 50', criteria: ['Narrow road', 'Opposing directions'], kniaBasis: [], evidenceTemplate: [],
  simType: 'narrow_road', insuredFault: 50, counterpartyFault: 50,
  partyARole: 'Insured', partyBRole: 'Counterparty',
};
const key = id => `${chart.code}:${id}`;
const factUi = c => c.factUi ??= { expandedOverrideByFact: new Map(), pendingOverrideByFact: new Map() };
const readOnly = c => c.isClosed || c.viewer || c.status === 'confirmed';

function caseFacts(c, observations) {
  const locations = [0,0,3,0,0,0,1,1,2,2,2,2,3,3,3];
  const methods = ['CV VLM','VLM','CV VLM','CV VLM','VLM','CV VLM','VLM','CV','CV VLM','CV VLM','CV','CV VLM','CV','CV','CV VLM'];
  const items = observations.map((f, i) => {
    const id = 'video-' + i;
    const t = f.timeRange;
    const ev = {
      id, title: f.shortName, supportText: f.description, cam: t.cam, type: 'range',
      startTime: formatSecMMSS(t.startMasterSec), endTime: formatSecMMSS(t.endMasterSec),
      keyframes: f.keyframes, previewFrames: f.keyframes, hideFrames: !f.keyframes.length,
    };
    const video = { kind: 'video', title: f.shortName, text: f.description, videoEv: ev };
    const sources = [video];
    const report = f.evidence.find(([label]) => label === 'Field report');
    if (report) sources.push({ kind: 'report', title: f.shortName, text: report[1] });
    const needsChoice = i === 4 && c.conflict;
    const uncertain = ['Unreadable', 'Needs review'].includes(f.reading);
    const fact = {
      id, group: groups[sample(c) ? locations[i] : 1], title: f.shortName,
      conf: f.confidence, methods: sample(c) ? methods[i].split(' ') : ['CV'],
      readingLabel: f.reading === 'Present' ? '' : f.reading, status: uncertain ? 'unknown' : f.match === 'Matched' ? 'matched' : '',
      rawVideoEv: ev, observation: f, options: [{ id: 'observed', sources }],
    };
    if (needsChoice) {
      fact.title = 'Was there snow along the road?';
      fact.hasConflict = true;
      const stmt = c.partyStatements.find(x => x.id === 'statement-1');
      fact.options = [
        { id: 'video', label: 'Snow along the road', sources: [video] },
        { id: 'statement', label: 'No snow along the road', sources: [statementSource(stmt)], overridesVideo: true },
      ];
    }
    return fact;
  });
  if (!sample(c) && c.fieldReport) {
    items.push({ id: 'report', title: 'Field report', methods: ['VLM'], group: groups[0],
      options: [{ id: 'report', sources: [{ kind: 'report', title: 'Field report', text: c.fieldReport.fileName }] }] });
  }
  for (const stmt of c.partyStatements) {
    if (c.conflict && stmt.id === 'statement-1') continue;
    const src = statementSource(stmt);
    items.push({ id: 'stmt-' + stmt.id, title: stmt.title || src.text, methods: ['VLM'],
      group: stmt.group || groups[2], status: 'unknown', readingLabel: 'Unverified',
      options: [{ id: 'statement', sources: [src] }] });
  }
  for (const manual of c.manualFacts || []) {
    const videoEv = manual.type === 'text' ? null : manual;
    items.push({ id: manual.id, group: manual.group, title: manual.title, manual: true, methods: ['Manual'],
      rawVideoEv: videoEv, entry: manual,
      options: [{ id: 'manual', sources: [{ kind: 'manual', title: manual.title, text: manual.supportText,
        sourceLabel: videoEv ? 'Video' : '', videoEv }] }] });
  }
  return items.sort((a, b) => Number(!!b.hasConflict) - Number(!!a.hasConflict));
}

function statementSource(stmt) {
  const roleLabel = getPartyRoleLabel(stmt.party);
  return { ...stmt, kind: 'statement', roleLabel, sourceLabel: 'Party statement',
    title: [roleLabel, stmt.title].filter(Boolean).join(' · '), text: stmt.statement };
}

function reviewHtml(cards, c, items) {
  const conflict = items.find(f => f.hasConflict);
  const { renderFactCardHtml } = cards;
  const groupsHtml = groups.map(group => {
    const members = items.filter(f => f.group === group);
    return `<section class="ux-s4-stack">
      <div class="ux-canvas-head__title-group"><h3 class="ux-title">${group}</h3>${badge(String(members.length))}</div>
      <div class="ux-ev-list">${members.map(renderFactCardHtml).join('') ||
        '<p class="ux-s4-row__desc">No facts extracted</p>'}</div></section>`;
  }).join('');
  return `<section class="ux-info-canvas">
    <div class="ux-s2-ev-toolbar">
      <div class="ux-s2-facts-head">${conflict ? badge('1 unmatched', 'yellow') : cardTitle('Facts')}</div>
      ${readOnly(c) ? '' : `<ds-button variant="secondary" data-ux-s2-add-evidence>${ICON_PLUS}<span>Add evidence</span></ds-button>`}
    </div>
    ${sampleNotice(c)}
    ${c.problem ? `<ds-callout tone="warning" title="${esc(c.problem)}">${esc(c.hint)}</ds-callout>` : ''}
    ${groupsHtml}
    ${sample(c) ? disclosure('Derived findings', `<div class="ux-s4-stack">
      <p class="ux-s4-row__desc">The gap closes as the vehicles approach. The trigger and risk onset are unclear, so time to impact cannot be calculated. The insured’s response and contact type are unverified.</p>
      <div class="ux-s4-callout-actions">${linkFact(12, 'Distance')}${linkFact(10, 'Speed change')}${linkFact(14, 'Contact')}</div>
      </div>`) : ''}
  </section>`;
}

function analysisHtml(cards, c, items) {
  if (c.status === 'analysing') return '<div class="ds-tool-run-canvas"><div class="ds-tool-run" data-vu-run data-analysing-mounted="true"></div></div>';
  if (c.unreadable || c.stopped) return renderEmptyStateHtml({ icon: ICON_FILE_VIDEO, title: c.problem, body: c.hint });
  return reviewHtml(cards, c, items);
}

function runAnalysis(ctx, c, mountAt, complete) {
  const steps = [
    ['video-sync','Preparing camera clips','Camera clips ready','Synchronising available camera views and checking video quality.'],
    ['frame-detection','Extracting facts','Observations grouped','Locating road features, participants, actions and relationships.'],
    ['fact-extraction','Comparing sources','Evidence reviewed','Checking observations against the available reports and statements.'],
    ['kinematics-eval','Linking evidence','Evidence linked','Connecting the observations with their sources and frame times.'],
  ].map(([tool, runningTitle, title, text]) => ({ id: tool, tool, title, runningTitle, summary: '',
    thinkingSteps: [text], proseOnly: true, output: { type: 'prose', text } }));
  let timer;
  ctx.bridge.startCaseAnalysis(c.id, {
    mountAt, record: { caseId: c.id, steps, liveAnnouncement: 'Video analysis complete' },
    doneGroupLabel: 'Facts and evidence', runningPrefix: 'Analysing video ·', hasVideo: true,
    overlayPlan: { steps: steps.map((step, i) => ({ stageKey: step.id, groupLabel: 'FACTS',
      kickerTitle: 'FACTS', layout: 'facts', items: [{ type: i === 0 ? 'MEASURED' : 'VISION', text: step.runningTitle, time: '' }] })) },
    presence: {
      timeline(build) { return c.timing ??= build(); },
      mount(el, reveal) {
        timer = setTimeout(reveal, Math.max(0, c.timing.end - Date.now()));
        return () => clearTimeout(timer);
      },
    },
    onComplete: complete,
  });
}


const sampleNotice = c => sample(c) ? '' : '<ds-callout class="ux-callout" tone="info" title="Sample analysis">The scenario and ratios are examples. This prototype only plays uploaded clips.</ds-callout>';
export function registerVideoUnderstanding(ctx) {
  const { bridge, store, fn } = ctx;
  const list = document.querySelector('[data-view="video-understanding"]');
  const detail = fn.viewSections['case-detail'];
  const header = detail.querySelector('[data-vu-header]');
  const edit = detail.querySelector('[data-vu-sources]');
  const shell = detail.querySelector('[data-vu-workbench]');
  const scroll = shell.parentElement;
  const stepper = shell.querySelector('ds-stepper');
  const body = shell.querySelector('[data-vu-body]');
  const actions = shell.querySelector('[data-vu-actions]');
  const search = list.querySelector('[data-vu-search]');
  const filter = list.querySelector('[data-vu-status]');
  const reset = list.querySelector('[data-vu-reset]');
  const rows = list.querySelector('[data-vu-rows]');
  const table = list.querySelector('.ds-table-wrap');
  const cases = [sampleCase('VU-0149')];
  const demo = cases[0];
  setFactResolution(demo, chart.code, 'video-4', { optionId: 'video' });
  factUi(demo).expandedOverrideByFact.set(key('video-4'), true);
  let active = null;
  let nextId = 151;
  let previousVideoState;
  let listTop = 0;
  const stopModal = document.querySelector('#modal-vu-stop');
  const stopDialog = createConfirmDialogController({
    dialog: stopModal,
    openDialogSmooth: ctx.openDialogSmooth, closeDialogSmooth: ctx.closeDialogSmooth,
  });

  document.querySelector('[data-vu-nav-icon]').innerHTML = ICON_FILE_VIDEO;
  list.querySelector('[data-vu-plus]').innerHTML = ICON_PLUS;
  filter.options = Object.entries(statuses).map(([value, [label]]) => ({ value, label }));
  list.insertAdjacentHTML('beforeend', renderWorkspacePaginationHtml({ attr: 'data-vu-pagination', label: 'Video cases' }));
  const pager = list.querySelector('[data-vu-pagination]');
  const pagination = createTablePagination({ onChange: renderList });
  pagination.bind(pager, table);

  function renderList() {
    const query = search.value.trim().toLowerCase();
    const matches = cases.filter(c => (!filter.value || c.status === filter.value)
      && [c.id, ...c.videos.filter(v => v.present).map(v => v.name)].some(s => s.toLowerCase().includes(query)));
    const { pageItems } = pagination.paginate(matches, pager);
    rows.innerHTML = pageItems.map(c => {
      const src = c.conflict ? '8.5' : '5.5';
      const thumb = sample(c) && !c.unreadable ? `<img class="ux-case-row-thumb__img" src="./assets/analysis/keyframes/front-${src}.jpg" alt="">` : ICON_FILE_VIDEO;
      return `<tr tabindex="0" data-vu-id="${c.id}">
        <td><div class="ux-case-id-cell"><span class="ux-case-row-thumb" aria-hidden="true">${thumb}</span><code>${c.id}</code></div></td>
        <td title="${esc(clip(c).name)}">${esc(clip(c).name)}</td>
        <td>${badge(...statuses[c.status])}</td><td class="ux-num">${esc(c.updated)}</td>
      </tr>`;
    }).join('');
    list.querySelector('[data-vu-empty]').hidden = Boolean(matches.length);
    reset.hidden = !search.value && !filter.value;
  }

  function filterList() {
    pagination.resetPage();
    table.scrollTop = listTop = 0;
    renderList();
  }
  search.addEventListener('input', filterList);
  filter.addEventListener('ds-change', filterList);
  reset.addEventListener('click', () => {
    search.value = filter.value = '';
    filterList();
    search.focus();
  });
  const openRow = event => {
    const row = event.target.closest('[data-vu-id]');
    if (!row) return;
    event.preventDefault();
    const c = cases.find(item => item.id === row.dataset.vuId);
    if (!c) return ctx.showUxToast('This case is unavailable.', 3000, 'warning');
    listTop = table.scrollTop;
    openCase(c);
  };
  rows.addEventListener('click', openRow);
  rows.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') openRow(e);
  });

  fn.renderVideoUnderstandingList = () => {
    renderList();
    table.scrollTop = listTop;
  };
  fn.currentVideoCase = () => active;
  fn.toggleVideoWorkbench = visible => {
    // Keep the original four panels, player and resizer mounted with their event handlers intact.
    const workspaces = fn.detailWorkspacesEl;
    if (visible) {
      previousVideoState = workspaces.getAttribute('data-s4-video-open');
      workspaces.dataset.s4VideoOpen = 'true';
    } else {
      if (previousVideoState == null) delete workspaces.dataset.s4VideoOpen;
      else workspaces.dataset.s4VideoOpen = previousVideoState;
      clearCameraPreviews(fn.videoCanvasEl);
      delete workspaces.dataset.vuExport;
      delete workspaces.dataset.vuUnreadable;
      if (active?.status === 'analysing') {
        const running = active;
        running.timer = setTimeout(() => finishAnalysis(running), Math.max(0, running.timing.end - Date.now()));
      }
      active = null;
    }
    detail.querySelector('.ds-detail-header:not([data-vu-header])').hidden = visible;
    detail.querySelector('[data-ux-primary-shell]').hidden = visible;
    detail.querySelector('[data-action="manage-videos"]').hidden = visible;
    header.hidden = shell.hidden = edit.hidden = !visible;
    detail.toggleAttribute('data-vu-active', visible);
  };

  header.querySelector('[data-vu-back]').addEventListener('click', e => {
    e.preventDefault();
    const id = active.id;
    fn.setActiveNavView('video-understanding');
    rows.querySelector(`[data-vu-id="${id}"]`)?.focus({ preventScroll: true });
  });

  function openCase(c) {
    clearTimeout(c.timer);
    active = c;
    if (store.activeNav !== 'video-detail') fn.setActiveNavView('video-detail');
    fn.clearTimelineRangeFocus(null, false);
    bridge.setTimelineContextMarkers?.([]);
    fn.renderStageOverlay(null);
    for (const camera of c.videos) camera.masterStartSec = bridge.getCameraStart(camera.slot);
    fn.detailWorkspacesEl.toggleAttribute('data-vu-unreadable', !!c.unreadable);
    if (c.unreadable) clearCameraPreviews(fn.videoCanvasEl);
    else {
      fn.renderVideoTimeline(c);
      bridge.seekCamera(clip(c).slot, sample(c) ? 11.1 : clip(c).masterStartSec);
    }
    requestAnimationFrame(bridge.syncVideoTabsThumb);
    showStep(c.status === 'confirmed' ? 3 : c.step);
  }

  function analyse(c) {
    Object.assign(c, { status: 'analysing', problem: '', step: 1, timing: null, updated: clock() });
    openCase(c);
  }

  function finishAnalysis(c) {
    if (c.status !== 'analysing') return;
    if (active === c && stopModal.open) stopDialog.cancel();
    c.missing = sample(c) && !caseHasReadableFieldReport(c);
    c.status = c.missing || c.conflict ? 'needs' : 'ready';
    if (c.missing) {
      c.problem = 'Center line unverified';
      c.hint = 'Add a clear view of the bend or a field report confirming whether a center line was present.';
    }
    c.step = c.autoMode && c.status === 'ready' ? 2 : 1;
    if (active === c) showStep(c.step);
    else if (store.activeNav === 'video-understanding') renderList();
  }

  function openSources(c) {
    fn.openVideoUnderstandingCreateModal(c, sources => {
      const target = c || { id: `VU-${String(nextId++).padStart(4, '0')}` };
      if (!sources.videos.some(v => v.present)) {
        sources.videos = sampleVideos('front-road.mp4');
        if (!sources.fieldReport && !sources.partyStatements.length) {
          sources.fieldReport = sampleCase(target.id).fieldReport;
        }
      }
      Object.assign(target, sources, { factUi: null, factResolutionMap: {}, selectedFactMap: {}, factors: null, stopped: false, exportState: null, unreadable: false, missing: false, problem: '' });
      target.conflict = Boolean(sample(target)
        && target.partyStatements.some(s => s.id === 'statement-1' && s.statement === 'There was no snow beside the road.'));
      if (!c) {
        cases.unshift(target);
        pagination.resetPage();
        listTop = 0;
        search.value = filter.value = '';
      }
      analyse(target);
    });
  }
  list.querySelector('[data-vu-new-case]').addEventListener('click', () => openSources(null));
  edit.addEventListener('click', () => openSources(active));

  function setAction(action, label, icon = '', variant = 'accent') {
    actions.innerHTML = action ? `<div class="ux-float-bar" data-has-context="false" data-phase="idle">
      <ds-button variant="${variant}" pill class="ux-float-bar__cta" data-vu-action="${action}">
        ${action === 'stop' ? `<span class="ux-float-bar__cta-icon ux-float-bar__cta-icon--lead" data-has-content="true">${ICON_STOP_SM}</span>` : ''}<span>${label}</span>${icon ? `<span class="ux-float-bar__cta-icon ux-float-bar__cta-icon--trail" data-has-content="true">${icon}</span>` : ''}
      </ds-button></div>` : '';
    return actions.querySelector('ds-button');
  }

  function configureAction(c) {
    if (c.status === 'analysing') return setAction('stop', 'Stop', '', 'danger');
    if (c.problem) {
      if (c.stopped) return setAction('retry', 'Re-analyse');
      if (c.status === 'outside') return setAction('back', 'Back to cases', '', 'secondary');
      return setAction('sources', c.unreadable ? 'Replace video' : 'Add sources');
    }
    if (c.step === 1) {
      const next = setAction('negotiate', 'Go to negotiation', ICON_ARROW_RIGHT);
      next.disabled = c.status === 'needs';
    }
    if (c.step === 2) return setAction('export', 'Go to export', ICON_ARROW_RIGHT);
  }

  function openEditor(c, fact, statement) {
    if (readOnly(c)) return;
    const existing = statement ? { id: statement.id, isStatementEdit: true, title: statement.title, supportText: statement.statement }
      : fact?.entry || fact?.rawVideoEv || null;
    fn.openEvidenceEditor(c, chart, existing, {
      groups: statement?.id === 'statement-1' && c.conflict ? null : groups,
      group: fact?.group || groups[0],
      save(payload, group) {
        if (active !== c) return;
        if (statement) {
          Object.assign(statement, { title: payload.title, statement: payload.supportText, group });
          if (c.conflict && statement.id === 'statement-1') {
            c.conflict = statement.statement === 'There was no snow beside the road.';
            c.status = c.conflict ? 'needs' : 'ready';
            setFactResolution(c, chart.code, 'video-4', null);
            factUi(c).pendingOverrideByFact.clear();
          }
        } else {
          const manual = c.manualFacts ??= [];
          // Keep the original camera reading intact when an adjuster annotates it.
          const id = fact?.entry?.id || `manual-${Date.now()}`;
          const next = { ...payload, id, group, hideFrames: true };
          if (fact?.entry) manual.splice(manual.indexOf(fact.entry), 1, next);
          else manual.push(next);
          factUi(c).expandedOverrideByFact.set(key(id), true);
          c.selectedFactMap[key(id)] = true;
          payload.id = id;
        }
        c.updated = clock();
        showStep(1, statement ? fact.id : payload.id);
      },
    });
  }

  function bindReview(c, items, cards) {
    cards.bindFactSelection(body, items, () => showStep(1));
    body.querySelector('[data-ux-s2-add-evidence]')?.addEventListener('click', () => openEditor(c));
    for (const card of body.querySelectorAll('.ux-fact-card')) {
      const fact = items.find(item => item.id === card.dataset.uxFactId);
      card.querySelector('[data-ux-ev-kf-open]')?.addEventListener('click', () => fn.openFactFrames(fact.observation, 0));
      card.querySelector('[data-ux-ev-jump]')?.addEventListener('click', () => {
        const t = fact.observation?.timeRange;
        if (t) bridge.seekCamera(t.cam, t.startMasterSec);
        else bridge.seekCamera(fact.entry.cam, fn.parseDraftSec(fact.entry.startTime) + 2.6);
      });
      card.querySelectorAll('[data-ux-ev-moment-jump]').forEach(btn => btn.addEventListener('click', () => {
        const m = fact.entry.moments[Number(btn.dataset.uxEvMomentIdx)];
        bridge.seekCamera(m.cam, m.masterSec);
      }));
      card.querySelector('[data-ux-fact-edit]')?.addEventListener('click', () => openEditor(c, fact));
      card.querySelector('[data-ux-fact-delete]')?.addEventListener('click', () => {
        c.manualFacts = c.manualFacts.filter(item => item !== fact.entry);
        showStep(1);
      });
      card.querySelectorAll('[data-ux-stmt-edit]').forEach(btn => btn.addEventListener('click', () =>
        openEditor(c, fact, c.partyStatements.find(s => s.id === btn.dataset.uxStmtEdit))));
    }
  }

  fn.refreshVideoNegotiation = () => showStep(2);

  const steps = ['Analysis', 'Negotiation', 'Export'];
  function updateSteps(c) {
    const { step } = c;
    const locked = c.status === 'confirmed';
    stepper.active = String(step);
    stepper.steps = steps.map((label, idx) => ({
      id: String(idx + 1), label, done: idx + 1 < step, showCheck: idx + 1 < step || (idx === 2 && locked),
      status: idx + 1 === step ? 'current' : idx + 1 < step ? 'completed' : 'upcoming',
      locked: idx > 0 && !canExport(c), lockReason: 'Complete the analysis first',
    }));
  }

  // Share the workbench renderers while keeping the queue, draft and action dock local.
  const shared = {
    ...ctx, getCase: () => active, logActivity: () => {},
    store: Object.assign(Object.create(store), { activeStep: 4 }),
    fn: Object.assign(Object.create(fn), {
      stepPanels: { 4: body }, step2BodyEl: body, step3BodyEl: body, floatBarDockEl: actions,
      analysingEl: null, step2AnalysingEl: null, step3AnalysingEl: null, runningStepState: {},
      getSelectedEvidenceList(c, selectedChart) {
        return fn.getSelectedFacts(c, selectedChart).map(f => {
          const sources = f.chosenOption.sources;
          const media = sources.find(src => src.videoEv)?.videoEv;
          return { type: 'text', ...media, id: f.id, manual: f.manual,
            title: f.chosenOption.label || f.title,
            supportText: sources.map(src => [src.sourceLabel || (src.kind === 'report' ? 'Field report' : ''), src.text].filter(Boolean).join(' · ')).join(' ') };
        });
      },
      isViewOnly: readOnly, inactiveDraft: c => c.viewer,
      getActiveVersionNode: c => c.status === 'confirmed' ? { isConfirmed: true, node: { ver: 'v1' } } : null,
      syncStepperUI: undefined, syncHeaderVersionChip: () => {}, forkDraftIfConfirmed: undefined,
      syncActiveDraftFromCase: undefined, renderCaseHistoryDock: undefined, renderCaseQueueRows: undefined,
      dismissFinishedProgress: () => {}, recordPdfExportOnActiveNode: undefined,
      selectStep: n => showStep(n === 4 ? 3 : n === 3 ? 2 : 1),
      promoteActiveDraftToConfirmed(c) {
        c.status = 'confirmed';
        c.updated = clock();
        updateSteps(c);
        updateVersion(c);
      },
      openCloseCaseModal(c) {
        stopDialog.open({ title: 'Complete & close?', label: 'Close case', confirmLabel: 'Close case',
          description: 'The case will become read-only.',
          onConfirm: () => { c.isClosed = true; showStep(3); } });
      },
      reopenCase(c) { c.isClosed = false; showStep(3); },
    }),
  };
  registerStep4Export(shared);
  registerFloatBar(shared);
  const exportBar = shared.fn.renderFloatBar;
  shared.fn.renderFloatBar = c => {
    if (active !== c) return;
    if (c.step === 3) return exportBar(c);
    if (c.step !== 1 || c.problem || readOnly(c)) return;
    const pending = factUi(c).pendingOverrideByFact.size || c.videoFacts.some(f => needsFactChoice(c, chart.code, f));
    c.status = pending ? 'needs' : 'ready';
    updateSteps(c);
    configureAction(c);
  };

  function updateVersion(c) {
    const locked = c.status === 'confirmed';
    const version = header.querySelector('[data-vu-version]');
    version.dataset.tone = locked ? 'confirmed' : 'draft';
    version.querySelector('.ux-ver-chip__label').textContent = locked ? 'Confirmed v1' : 'Draft 1';
  }

  function showStep(step, factIndex) {
    const c = active;
    if (!c || (step > 1 && !canExport(c))) return;
    const exporting = step === 3;
    c.step = step;
    c.isClosed ??= false;
    c.events = sample(c) ? [{ name: 'The insured follows the bend' }, { name: 'An oncoming vehicle approaches on the narrow road' }]
      : [{ name: clip(c)?.name || 'Uploaded video' }];
    shared.store.activeCaseId = c.id;
    shared.store.activeStep = step + 1;
    c.versioning ??= { activeNodeId: 'draft-1', activeDraftId: 'draft-1' };
    Object.assign(c, { videoChart: chart, selectedChart: chart.code, scenario: chart.title,
      baseInsuredPct: chart.insuredFault, baseOpponentPct: chart.counterpartyFault,
      interpretation: 'Two vehicles approach from opposite directions on a narrow road.' });
    c.factors ??= [...(c === demo ? [{
      id: 'bend', title: 'Speed on the bend', side: 'insured', signedPct: 10, delta: 10,
      category: 'Aggravating', status: 'negotiating', note: 'Check the driver’s statement against another camera.',
    }, {
      id: 'clearance', title: 'Insufficient clearance', side: 'counterparty', signedPct: 10, delta: 10,
      category: 'Aggravating', status: 'agreed', note: 'Sample adjustment for the narrowing gap.',
    }] : []), {
      id: `${c.id}-midpoint`, title: 'Crossing the road midpoint', side: 'counterparty',
      signedPct: 20, delta: 20, category: 'Aggravating', status: 'excluded',
      note: 'The footage does not establish whether the counterparty crossed the midpoint.',
    }];
    bridge.setVideoPlaying(false);
    fn.detailWorkspacesEl.toggleAttribute('data-vu-export', exporting);
    edit.hidden = exporting || readOnly(c) || Boolean(c.problem) || c.status === 'analysing';
    header.querySelector('[data-vu-case-id]').textContent = c.id;
    updateVersion(c);
    updateSteps(c);
    const observations = factsFor(c);
    const items = c.videoFacts = caseFacts(c, observations);
    c.selectedFactMap ??= {};
    for (const f of items) if (f.hasConflict) c.selectedFactMap[key(f.id)] ??= true;
    if (factIndex != null) factUi(c).expandedOverrideByFact.set(key(factId(factIndex)), true);
    body.classList.toggle('ux-step-panel--analysis', c.status === 'analysing');
    body.setAttribute('aria-label', steps[step - 1]);
    body.style.minHeight = '';
    actions.hidden = false;
    if (exporting) {
      body.replaceChildren();
      shared.fn.renderStep4(c);
    } else {
      if (step === 2) fn.renderStep3Body(c, false, shared);
      else {
        const cards = createEvidenceCards(shared, c, chart, factUi(c), items.map(f => f.rawVideoEv).filter(Boolean));
        body.innerHTML = analysisHtml(cards, c, items);
        if (c.status === 'analysing') runAnalysis(ctx, c, body.querySelector('[data-vu-run]'), () => finishAnalysis(c));
        else bindReview(c, items, cards);
      }
      configureAction(c);
    }
    const scroller = window.matchMedia('(max-width: 900px)').matches ? fn.detailWorkspacesEl : scroll;
    scroller.scrollTop = 0;
    if (factIndex != null) focusFact(factIndex);
    else body.focus({ preventScroll: true });
  }

  function factId(index) {
    return /^\d+$/.test(String(index)) ? 'video-' + index : index;
  }
  function focusFact(index) {
    const card = body.querySelector(`.ux-fact-card[data-ux-fact-id="${CSS.escape(factId(index))}"]`);
    if (!card) return;
    const btn = card.querySelector('[data-ux-fact-expand]');
    if (card.dataset.expanded !== 'true') btn.click();
    card.querySelector('[data-ux-ev-jump], [data-ux-ev-moment-jump]')?.click();
    btn.focus({ preventScroll: true });
    card.scrollIntoView({ block: 'center' });
  }

  stepper.addEventListener('ds-step-change', e => showStep(Number(e.detail.id)));
  body.addEventListener('click', e => {
    const link = e.target.closest('[data-vu-link]');
    if (!link) return;
    const idx = link.dataset.vuLink;
    focusFact(idx);
  });

  actions.addEventListener('click', e => {
    const button = e.target.closest('[data-vu-action]');
    if (!button || button.disabled) return;
    const c = active;
    switch (button.dataset.vuAction) {
      case 'back': header.querySelector('[data-vu-back]').click(); break;
      case 'negotiate': showStep(2); break;
      case 'export': showStep(3); break;
      case 'stop':
        stopDialog.open({
          title: 'Stop analysis?', label: 'Stop analysis', confirmLabel: 'Stop analysis',
          description: 'Your sources will stay in this draft.',
          onConfirm: () => {
            bridge.stopCaseAnalysis();
            fn.renderVideoTimeline(c);
            clearTimeout(c.timer);
            c.stopped = true;
            c.status = 'needs';
            c.problem = 'Analysis stopped';
            c.hint = 'Your sources are saved in this draft.';
            showStep(1);
          },
        });
        break;
      case 'retry': c.stopped = false; analyse(c); break;
      case 'sources': openSources(c); break;
    }
  });

  fn.openVideoUnderstandingPreview = preview => {
    fn.setActiveNavView('video-understanding');
    if (preview === 'video-understanding') return;
    const c = demo;
    if (preview === 'vu-unreadable') Object.assign(c, { status: 'needs', unreadable: true, problem: 'Video unreadable', hint: 'The file is damaged. Request the original file or a recording from another camera.' });
    if (preview === 'vu-out-of-scope') Object.assign(c, { status: 'outside', problem: 'Out of scope', hint: 'No supported scenario matches this incident. The observations remain available for review.' });
    if (preview === 'vu-viewer') Object.assign(c, { viewer: true, step: 3 });
    if (preview === 'vu-stale') {
      Object.assign(c, { status: 'confirmed', step: 3 });
      openCase(c);
      c.status = 'ready';
      c.factors.find(f => f.id === 'clearance').status = 'excluded';
    }
    if (preview === 'vu-negotiation') c.step = 2;
    if (preview === 'vu-analysing') return analyse(c);
    if (preview === 'vu-export') c.step = 3;
    if (preview === 'vu-confirmed') Object.assign(c, { status: 'confirmed', step: 3 });
    openCase(c);
  };
}
