import { groups, factTypes } from '../data/fact-types.js';
import { bindCaseTableSort, renderCaseRowCells } from './cases/case-queue.js';
import { createWorkflowStepper } from './workbench/stepper.js';
import { analysisSummary, bindCompareHover } from './workbench/step1-scenarios.js';
import { buildStep3OverlayPlan } from './analysing/video-overlay.js';
import { ICON_FILE_VIDEO, ICON_PLUS } from '../data/icons.js';
import { DEFAULT_QUESTION_LIMIT, DEFAULT_CONFIDENCE_THRESHOLD, STAGE_META } from '../data/constants.js';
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
const surfaceStatement = 'The road was dry where we passed each other.';
const speedStatement = 'I accelerated as I entered the bend.';
const sampleCase = id => ({
  id, plate: '12가 3456', step: 1, updated: '10:42', status: 'ready', conflict: true,
  videos: sampleVideos('front-snow.mp4'),
  fieldReport: {
    sample: true, fileName: 'Field report.pdf', fileType: 'pdf', sizeKb: 186, status: 'ready',
    excerpts: [{ text: 'The road curves left before the tunnel. No center line is marked.' }],
  },
  partyStatements: [
    { id: 'statement-1', party: 'counterparty', factType: '1-4', title: 'Road surface', statement: surfaceStatement },
    { id: 'stmt-driver', party: 'insured', factType: '3-3', title: 'Speed change', statement: speedStatement },
  ],
  manualFacts: [{ id: 'manual-bend', type: 'text', factType: '1-1', title: 'Tunnel entrance',
    supportText: 'A tunnel entrance is visible beyond the left bend.' }],
});

// Example observations from the existing Front demo. No inference from uploaded footage.
function factsFor(c) {
  if (c.unreadable || c.status === 'analysing' || c.stopped || !sample(c)) return {};
  const { facts: [, road, approach] } = c.step1Result;
  const range = (...keyframes) => ({
    keyframes, timeRange: { ...road.timeRange, startMasterSec: keyframes[0].masterSec, endMasterSec: keyframes.at(-1).masterSec },
  });
  const sighting = range(...road.keyframes.slice(1), approach.keyframes[0]);
  const closing = range(road.keyframes.at(-1), ...approach.keyframes.slice(0, 2));
  const observation = (frame, shortName, summary, description, confidence, reading = 'Present') =>
    ({ ...frame, shortName, summary, description, confidence, reading, evidence: [] });
  const facts = {
    '1-1': observation(road, 'Road form', 'Ordinary road · left bend',
      'A narrow road curves left toward a tunnel.', road.confidence),
    '1-2': observation(road, 'Center line', 'Unreadable',
      'Snow covers the pavement. The video alone cannot establish whether a center line is marked.', null, 'Unreadable'),
    '1-3': observation(road, 'Traffic control', 'Unreadable',
      'The camera does not show the signs or signals on the far side of the bend.', null, 'Unreadable'),
    '1-4': observation(road, 'Light and surface', 'Daylight · snow on road',
      'The road is visible in daylight. Snow covers the pavement, with tire tracks through the bend.', 96),
    '1-5': observation(road, 'Obstacle in path', 'No obstacle',
      'No stopped vehicle or debris blocks the path through the bend.', 89, 'Absent'),
    '2-1': observation(closing, 'Oncoming vehicle', 'Passenger car',
      'The red vehicle approaching from the tunnel is a passenger car.', 94),
    '2-2': observation(sighting, 'Vehicles involved', '1 → 2 vehicles',
      'The count rises from one to two when the red car appears near the tunnel.', 94),
    '3-1': observation(road, 'Camera vehicle', 'Following the bend',
      'The camera vehicle follows the road to the left without turning onto another road.', 89),
    '3-2': observation(closing, 'Center line crossing', 'Unreadable',
      'The road midpoint is obscured by snow. The red car’s position relative to it cannot be verified.', null, 'Unreadable'),
    '3-3': observation(road, 'Camera vehicle', 'Accelerating',
      'The camera vehicle speeds up as it enters the bend.', 86),
    '3-4': observation(closing, 'Turn signal', 'Indicator unclear',
      'The red car’s front lights are visible, but it is unclear whether a turn signal is flashing.', 39),
    '4-1': observation(closing, 'Relative direction', 'Oncoming',
      'The red car travels from the tunnel toward the camera vehicle.', approach.confidence),
    '4-2': observation(closing, 'Gap between vehicles', 'Closing',
      'The gap closes as the two vehicles approach each other on the bend.', 94),
    '4-3': observation(sighting, 'First sighting', 'Visible near tunnel',
      'The red car first appears in the sampled frames near the tunnel entrance.', 94),
    '4-4': observation(range(...approach.keyframes.slice(1)), 'Contact inferred from camera movement', 'Inferred contact',
      'The camera jolts as the red car passes. The point of contact is outside the frame.', approach.confidence, 'Inferred'),
  };
  if (c.fieldReport?.sample) {
    facts['1-1'].evidence.push(['Field report', 'The road curves left before the tunnel.']);
    facts['1-1'].match = 'Matched';
    facts['1-2'].evidence.push(['Field report', 'No center line is marked.']);
  }
  return facts;
}

const defaultChart = {
  code: '차32-1', short: 'Scenario 차32-1', title: 'Oncoming vehicles on a narrow road',
  baseRatio: '50 : 50', criteria: ['Narrow road', 'Opposing directions'], kniaBasis: [], evidenceTemplate: [],
  simType: 'narrow_road', insuredFault: 50, counterpartyFault: 50,
  partyARole: 'Insured', partyBRole: 'Counterparty',
};
// Sample detections and the corresponding comparison entries for KNIA 차32-1.
// Reference amounts from https://accident.knia.or.kr/myaccident-content?chartNo=%EC%B0%A832-1&chartType=1
// The sample illustrates two possible substantial-negligence items and a midpoint crossing.
const adjustmentExamples = [
  { id: 'bend', title: 'Speed on the bend', side: 'insured', signedPct: 10, conf: 86,
    note: 'Check the driver’s statement against another camera.',
    reference: { ruleId: 'knia-32-1-substantial', note: 'Check whether the speed on the bend qualifies as substantial negligence.' } },
  { id: 'clearance', title: 'Insufficient clearance', side: 'counterparty', signedPct: 10, conf: 74,
    note: 'Sample adjustment for the narrowing gap.',
    reference: { ruleId: 'knia-32-1-substantial', note: 'Check whether the clearance left by the oncoming driver qualifies as substantial negligence.' } },
  { id: 'midpoint', title: 'Crossing the road midpoint', side: 'counterparty', signedPct: 20, conf: 32,
    note: 'The footage does not establish whether the counterparty crossed the midpoint.',
    reference: { ruleId: 'knia-32-1-midpoint', note: 'Check whether the vehicle crossed the implied center line at impact and whether an obstacle made crossing unavoidable.' } },
];

function snapshotThresholds(store) {
  const saved = new Map(store.confidenceThresholds);
  // Sample adjustments without a matching company rule use the default.
  const adjustments = new Map((store.rules || []).filter(rule => rule.type === 'adjustment')
    .map(rule => [rule.name, saved.get(`adjustment-${rule.id}`) ?? DEFAULT_CONFIDENCE_THRESHOLD]));
  return { saved, adjustments };
}

const needsClarification = c => !readOnly(c) && !c.manualScenario &&
  c.step1Result?.clarifications.some(q => q.answer == null && (q.required || c.step1Result.scenarioOnly));

function prepareAdjustments(c, demo) {
  const examples = demo ? adjustmentExamples : adjustmentExamples.filter(item => item.id === 'midpoint');
  c.factors = examples.map(({ id, title, side, signedPct, conf, note, reference }) => {
    if (id === 'bend' && !readOnly(c) && c.step !== 3) {
      return { id, side, reference, title: 'Speeding', status: 'negotiating', manualSpeed: true, conf };
    }
    const threshold = c.thresholds.adjustments.get(title) ?? DEFAULT_CONFIDENCE_THRESHOLD;
    return {
      id: id === 'midpoint' ? `${c.id}-midpoint` : id,
      title, side, reference, signedPct, delta: signedPct, category: 'Aggravating', conf, note,
      status: conf >= threshold ? 'agreed' : 'negotiating',
    };
  });
}

const key = (c, id) => `${c.videoChart.code}:${id}`;
const factUi = c => c.factUi ??= { expandedOverrideByFact: new Map(), pendingOverrideByFact: new Map() };
const readOnly = c => c.archived || c.isClosed || c.viewer || c.status === 'confirmed';

function caseFacts(c, observations) {
  if (c.unreadable || c.stopped || c.status === 'analysing') return [];
  return factTypes.map(({ id, title, methods, group }) => {
    const f = observations[id];
    const sources = [];
    const fact = { id, title, group, videoReading: f?.reading, methods: [], options: [{ id: 'observed', sources }] };
    if (f && f.reading !== 'Unreadable') {
      const t = f.timeRange;
      const ev = {
        id, title: f.shortName, supportText: f.description, cam: t.cam, type: 'range',
        startTime: formatSecMMSS(t.startMasterSec), endTime: formatSecMMSS(t.endMasterSec),
        keyframes: f.keyframes, previewFrames: f.keyframes, hideFrames: !f.keyframes.length,
      };
      sources.push({ kind: 'video', roleLabel: 'Video', title: f.shortName, text: f.description, videoEv: ev });
      Object.assign(fact, { rawVideoEv: ev, observation: f, conf: f.confidence, methods: methods.split(' '),
        status: f.match === 'Matched' ? 'matched' : '',
        readingLabel: f.reading === 'Present' ? '' : f.reading });
    } else {
      fact.unknownNote = f?.description || 'No observation available. Add evidence to complete this fact.';
    }
    for (const [label, text] of f?.evidence || []) {
      sources.push({ kind: 'report', roleLabel: label, title: f.shortName, text });
      if (!fact.methods.includes('VLM')) fact.methods.push('VLM');
    }
    for (const stmt of c.partyStatements) {
      if ((stmt.factType || '3-1') !== id || (c.conflict && stmt.id === 'statement-1')) continue;
      sources.push(statementSource(stmt));
      if (!fact.methods.includes('VLM')) fact.methods.push('VLM');
      if (!fact.rawVideoEv && !f?.evidence.length) {
        fact.status = 'unknown';
        fact.readingLabel = 'Unverified';
      }
    }
    for (const manual of c.manualFacts || []) {
      if (manual.factType !== id) continue;
      if (!fact.methods.includes('Manual')) fact.methods.push('Manual');
      sources.push({ kind: 'manual', roleLabel: 'Manual', entry: manual, title: manual.title,
        text: manual.supportText, sourceLabel: manual.type === 'text' ? 'Manual' : 'Video',
        videoEv: manual.type === 'text' ? null : manual });
    }
    if (!sources.length) {
      fact.empty = true;
      fact.status = 'unknown';
      fact.readingLabel = f ? 'Unreadable' : 'No data';
    }
    if (id === '1-4' && c.conflict && fact.rawVideoEv) {
      fact.hasConflict = true;
      const stmt = c.partyStatements.find(x => x.id === 'statement-1');
      fact.extraSources = sources.slice(1);
      fact.options = [
        { id: 'video', label: 'Snow-covered pavement', sources: [sources[0]] },
        { id: 'statement', label: 'Dry pavement', sources: [statementSource(stmt)], overridesVideo: true },
      ];
    }
    if (id === '3-3' && fact.rawVideoEv && sources.some(s => s.statement === speedStatement)) {
      fact.status = 'matched';
    }
    const threshold = c.thresholds.saved.get(`fact-${id}`) ?? DEFAULT_CONFIDENCE_THRESHOLD;
    const scored = Number.isFinite(fact.conf);
    fact.needsReview = scored ? fact.conf < threshold : !fact.empty && !fact.methods.includes('Manual');
    if (scored || fact.needsReview) {
      c.selectedFactMap[key(c, id)] ??= !fact.needsReview;
    }
    return fact;
  });
}

function statementSource(stmt) {
  const roleLabel = getPartyRoleLabel(stmt.party);
  return { ...stmt, kind: 'statement', roleLabel, sourceLabel: 'Party statement',
    title: [roleLabel, stmt.title].filter(Boolean).join(' · '), text: stmt.statement };
}

const factSources = f => [...f.options.flatMap(opt => opt.sources), ...(f.extraSources || [])];

function factStatus(f) {
  if (f.needsReview) return 'Need review';
  if (f.hasConflict) return 'Unmatched';
  if (f.status === 'matched') return 'Matched';
  if (f.readingLabel) return f.readingLabel;
  if (!f.rawVideoEv && f.methods.includes('Manual')) return 'Manual';
  return factSources(f).some(s => s.kind === 'statement') ? 'Unverified' : 'Present';
}

const filterStatuses = ['Unmatched', 'Need review', 'Matched', 'Present', 'Absent', 'Unreadable', 'Inferred'];
const filterLabels = { status: 'Status', group: 'Fact group', method: 'Method', source: 'Source' };

function compareFacts(items) {
  const rows = items.map(f => {
    const sources = factSources(f);
    const reports = sources.filter(s => s.kind === 'report');
    const statements = sources.filter(s => s.kind === 'statement');
    const video = f.rawVideoEv ? f.observation.summary : f.videoReading === 'Unreadable' ? 'Unreadable' : '';
    const report = reports.map(s => f.id === '1-1' ? 'Left bend before tunnel' : f.id === '1-2' ? 'No center line' : s.text).join(' · ');
    const statement = statements.map(s => {
      if (s.statement === surfaceStatement) return 'Dry pavement';
      if (s.statement === speedStatement) return 'Accelerating';
      return s.text;
    }).join(' · ');
    const label = factStatus(f);
    const status = badge(label, { Unmatched: 'yellow', Matched: 'green', 'Need review': 'yellow', Manual: 'orange' }[label]);
    const cell = value => value ? esc(value) : '<span class="ux-subtitle" aria-label="No data">—</span>';
    return `<tr tabindex="0" data-vu-review="${f.id}" title="View evidence for ${esc(f.title)}">
      <td><div class="ux-toolbar-group" data-vu-check="${f.id}"><span>${esc(f.title)}</span></div></td>
      <td>${cell(video)}</td><td>${cell(report)}</td><td>${cell(statement)}</td><td>${status}</td>
    </tr>`;
  }).join('');
  return `<section class="ux-compare" data-ux-compare aria-label="Compare facts">
        <div class="ds-table-wrap ds-scrollbar" tabindex="0">
          <table class="ds-table" aria-label="Facts by source">
            <thead><tr>${['Facts', 'Video', 'Report', 'Statement', 'Status'].map(name => `<th scope="col">${name}</th>`).join('')}</tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </section>`;
}

function reviewHtml(cards, c, items) {
  const available = rows => rows.filter(f => !f.empty).length;
  const { renderFactCardHtml } = cards;
  const groupsHtml = groups.map(group => {
    const members = items.filter(f => f.group === group)
      .sort((a, b) => Number(factStatus(b) === 'Unmatched') - Number(factStatus(a) === 'Unmatched'));
    return `<section class="ux-s4-stack" data-vu-group="${group}">
      <h3 class="ux-title">${group}</h3>
      <div class="ux-ev-list">${members.map(renderFactCardHtml).join('')}</div></section>`;
  }).join('');
  return `<section class="ux-info-canvas">
    <div class="ux-s2-ev-toolbar">
      <div class="ux-s2-facts-head">
        <h2 class="ux-title">Facts</h2>
        <ds-badge pill tone="default" aria-label="${available(items)} fact types with data" title="Fact types with data">${available(items)}</ds-badge>
      </div>
    </div>
    ${sampleNotice(c)}
    ${c.problem ? `<ds-callout tone="warning" title="${esc(c.problem)}">${esc(c.hint)}</ds-callout>` : ''}
    <div class="ds-filter-bar" data-vu-controls>
      <div class="ds-filter-bar__group" role="group" aria-label="Filter facts">
        ${Object.entries(filterLabels).map(([id, name]) => `<ds-select variant="filter" clearable placeholder="${name}" aria-label="Filter by ${name}" data-vu-filter="${id}"></ds-select>`).join('')}
        <ds-button variant="ghost" data-vu-filter-reset hidden>Clear all</ds-button>
      </div>
      <div class="ds-filter-bar__actions">
        <ds-segmented data-vu-tabs value="${c.compareOpen ? 'compare' : 'list'}" aria-label="Fact view">
          <button value="list">List</button>
          <button value="compare">Compare</button>
        </ds-segmented>
        ${readOnly(c) ? '' : `<ds-button variant="primary" data-ux-s2-add-evidence>${ICON_PLUS}<span>Add evidence</span></ds-button>`}
      </div>
    </div>
    <div class="ux-subtitle" role="status" data-vu-filter-empty hidden>No facts match these filters.</div>
    ${compareFacts([...items].sort((a, b) => Number(b.hasConflict || false) - Number(a.hasConflict || false)))}
    ${groupsHtml}
  </section>`;
}

function analysisClock(c, key) {
  return {
    timeline(build) { return c[key] ??= build(); },
    mount(el, reveal) {
      const timer = setTimeout(reveal, Math.max(0, c[key].end - Date.now()));
      return () => clearTimeout(timer);
    },
  };
}

function runAnalysis(ctx, c, mountAt, complete) {
  const steps = [
    ['video-sync','Preparing camera clips','Camera clips ready','Synchronising available camera views and checking video quality.'],
    ['frame-detection','Extracting facts','Observations grouped','Locating road features, participants, actions and relationships.'],
    ['fact-extraction','Comparing sources','Evidence reviewed','Checking observations against the available reports and statements.'],
    ['kinematics-eval','Linking evidence','Evidence linked','Connecting the observations with their sources and frame times.'],
  ].map(([tool, runningTitle, title, text]) => ({ id: tool, tool, title, runningTitle, summary: '',
    thinkingSteps: [text], proseOnly: true, output: { type: 'prose', text } }));
  const running = c.status === 'analysing';
  const contexts = c.step1Contexts || [];
  ctx.bridge.startCaseAnalysis(c.id, {
    mountAt, record: { caseId: c.id, steps, liveAnnouncement: 'Video analysis complete' },
    instantCollapsed: !running, rerunDisabled: readOnly(c),
    contexts, guidance: c.rerunGuidance?.[1],
    doneGroupLabel: analysisSummary(c, true, caseHasReadableFieldReport(c), contexts),
    onRerun: () => {
      if (ctx.fn.isStep1ReanalyseOpen()) ctx.fn.closeStep1ReanalyseSheet({ discardDraft: false });
      else ctx.fn.openStep1ReanalyseSheet(c, 'context');
    },
    runningPrefix: 'Analysing video ·', hasVideo: true,
    overlayPlan: { steps: steps.map((step, i) => ({ stageKey: step.id, groupLabel: 'FACTS',
      kickerTitle: 'FACTS', layout: 'facts', items: [{ type: i === 0 ? 'MEASURED' : 'VISION', text: step.runningTitle, time: '' }] })) },
    presence: running ? analysisClock(c, 'timing') : undefined,
    onComplete: running ? complete : undefined,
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
  demo.thresholds = snapshotThresholds(store);
  setFactResolution(demo, defaultChart.code, '1-4', { optionId: 'video' });
  let active = null;
  let nextId = 151;
  let previousVideoState;
  let listTop = 0;
  const stopModal = document.querySelector('#modal-vu-stop');
  const stopDialog = createConfirmDialogController({
    dialog: stopModal,
    openDialogSmooth: ctx.openDialogSmooth, closeDialogSmooth: ctx.closeDialogSmooth,
  });

  list.querySelector('[data-vu-plus]').innerHTML = ICON_PLUS;
  filter.options = Object.entries(statuses).map(([value, [label]]) => ({ value, label }));
  list.insertAdjacentHTML('beforeend', renderWorkspacePaginationHtml({ attr: 'data-vu-pagination', label: 'Video cases' }));
  const pager = list.querySelector('[data-vu-pagination]');
  const pagination = createTablePagination({ onChange: renderList });
  pagination.bind(pager, table);
  const videoTable = rows.closest('table');
  const grid = list.querySelector('[data-vu-grid]');
  list.querySelector('[data-vu-view-tabs]').addEventListener('ds-change', event => {
    videoTable.hidden = event.detail.value === 'grid';
    grid.hidden = !videoTable.hidden;
    table.scrollTop = listTop = 0;
    renderList();
  });
  const heading = document.querySelector('#accident-case-table thead').cloneNode(true);
  heading.querySelector('[data-case-stage-heading]').textContent = 'Status';
  videoTable.prepend(heading);
  let idSort = null;
  bindCaseTableSort(videoTable, direction => {
    idSort = direction;
    filterList();
  });

  const queueThumbnail = c => `./assets/analysis/keyframes/front-${c.conflict ? '8.5' : '5.5'}.jpg`;
  const queueChart = c => sample(c) && canExport(c) && !c.problem ? c.videoChart || defaultChart : null;

  function renderList() {
    const query = (search.value || '').trim().toLowerCase();
    const matches = cases.filter(c => {
      if (c.archived || (filter.value && c.status !== filter.value)) return false;
      if (!query) return true;
      const scenario = queueChart(c);
      const names = c.videos.filter(v => v.present).map(v => v.name);
      return [c.id, c.plate, scenario?.code, scenario?.title, ...names]
        .some(value => value?.toLowerCase().includes(query));
    });
    if (idSort) matches.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }) * (idSort === 'asc' ? 1 : -1));
    const { pageItems } = pagination.paginate(matches, pager);
    const isGrid = videoTable.hidden;
    const target = isGrid ? grid : rows;
    (isGrid ? rows : grid).replaceChildren();
    target.innerHTML = pageItems.map(c => {
      const scenario = queueChart(c);
      const [label, badge] = statuses[c.status];
      const item = {
        id: c.id, plate: c.plate || '—', videoChart: scenario,
        baseInsuredPct: scenario?.insuredFault, baseRatio: scenario?.baseRatio,
        videos: c.videos, summary: c.summary || scenario?.title || clip(c)?.name,
      };
      const presentation = {
        thumbSrc: sample(c) && !c.unreadable ? queueThumbnail(c) : null,
        thumbFallback: ICON_FILE_VIDEO, stageInfo: { label, badge },
        scenarioTitle: scenario?.title, hasScenario: Boolean(scenario),
        editDisabled: readOnly(c) || c.status === 'analysing',
      };
      if (isGrid) return fn.renderCaseGridCardHtml({
        c: item, ...presentation, includeFilters: false, cardAttr: 'data-vu-card',
      });
      return `<tr tabindex="0" data-vu-id="${esc(c.id)}">${renderCaseRowCells(item, presentation)}</tr>`;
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
    const row = event.target.closest('[data-vu-id], [data-vu-card]');
    if (!row) return;
    event.preventDefault();
    const c = cases.find(item => item.id === (row.dataset.vuId || row.dataset.caseId));
    if (!c) return ctx.showUxToast('This case is unavailable.', 3000, 'warning');
    listTop = table.scrollTop;
    const action = event.target.closest('ds-button');
    if (action?.disabled) return;
    if (action?.dataset.action === 'edit-case') return openSources(c);
    if (action?.dataset.action === 'archive-case') {
      c.archived = true;
      renderList();
      ctx.showUxToast(`${c.id} moved to Archived`, 3000);
      return;
    }
    openCase(c);
  };
  table.addEventListener('click', openRow);
  table.addEventListener('keydown', e => {
    if (e.target.matches('[data-vu-id], [data-vu-card]') && (e.key === 'Enter' || e.key === ' ')) openRow(e);
  });

  fn.renderVideoUnderstandingList = () => {
    renderList();
    table.scrollTop = listTop;
  };
  // Project archived video cases into the shared table without adding them to Case analysis.
  fn.videoArchiveStages = Object.entries(statuses).filter(([id]) => id !== 'analysing').map(([id, [label]]) => [id, label]);
  fn.archivedVideoCases = () => cases.filter(c => c.archived).map(c => {
    const scenario = queueChart(c);
    const [label, badge] = statuses[c.status];
    return {
      ...c, stage: c.isClosed ? 'closed' : c.status === 'analysing' ? 'analyzing' : c.status,
      archiveStage: c.isClosed ? STAGE_META.closed : { label, badge },
      videoChart: scenario, selectedChart: scenario?.code, summary: scenario?.title || '—',
      baseRatio: scenario?.baseRatio || '—', baseInsuredPct: scenario?.insuredFault ?? 0,
      thumb: sample(c) ? queueThumbnail(c) : undefined,
      open: () => openCase(c),
      restore: () => { c.archived = false; fn.renderArchivedView(); },
      remove: () => stopDialog.open({
        title: `Delete ${c.id}?`, label: 'Delete case', confirmLabel: 'Delete case',
        description: 'All drafts and versions will be permanently deleted.',
        onConfirm: () => {
          clearTimeout(c.timer);
          cases.splice(cases.indexOf(c), 1);
          fn.renderArchivedView();
        },
      }),
    };
  });
  fn.currentVideoCase = () => active;
  // Only the sample footage has a known impact point on the shared timeline.
  fn.hasVideoImpact = c => sample(c) && !c.stopped && !c.unreadable &&
    (canExport(c) || c.status === 'needs');
  fn.toggleVideoWorkbench = visible => {
    // Keep the original four panels, player and resizer mounted with their event handlers intact.
    const workspaces = fn.detailWorkspacesEl;
    if (visible) {
      previousVideoState = workspaces.getAttribute('data-s4-video-open');
      workspaces.dataset.s4VideoOpen = 'true';
    } else {
      if (active?.adjustmentClock) bridge.stopStep3Analysis();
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
    table.querySelector(`[data-vu-id="${id}"], [data-vu-card][data-case-id="${id}"]`)?.focus({ preventScroll: true });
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

  fn.reanalyseVideoCase = (c, answers) => {
    if (c !== active || readOnly(c)) return;
    c.pendingAnswers = answers;
    c.stopped = false;
    analyse(c);
  };

  function analyse(c) {
    c.step3AnalysedKey = null;
    c.adjustmentsStopped = false;
    c.adjustmentClock = null;
    Object.assign(c, { status: 'analysing', problem: '', step: 1, timing: null, updated: clock() });
    openCase(c);
  }

  function finishAnalysis(c) {
    if (c.status !== 'analysing') return;
    if (active === c && stopModal.open) stopDialog.cancel();
    if (store.step1ReanalyseDraft?.caseId === c.id) store.step1ReanalyseDraft = null;
    c.missing = sample(c) && !caseHasReadableFieldReport(c);
    for (const q of c.step1Result.clarifications) {
      const answer = c.pendingAnswers?.[q.id];
      if (answer) q.answer = answer;
    }
    delete c.pendingAnswers;
    const awaitingChoice = c.conflict && !c.factResolutionMap?.[key(c, '1-4')]
      && c.selectedFactMap?.[key(c, '1-4')] !== false;
    c.status = c.missing || awaitingChoice ? 'needs' : 'ready';
    if (c.missing) {
      c.problem = 'Center line unverified';
      c.hint = 'Add a clear view of the bend or a field report confirming whether a center line was present.';
    }
    c.step = 1;
    if (active === c) {
      fn.renderVideoTimeline(c);
      showStep(c.step);
    } else if (store.activeNav === 'video-understanding') renderList();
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
      for (const stmt of sources.partyStatements) {
        stmt.factType ??= target.partyStatements?.find(x => x.id === stmt.id)?.factType;
      }
      Object.assign(target, sources, { step1Result: null, manualScenario: false, videoChart: null, step1Contexts: [], pendingAnswers: null, factUi: null, factResolutionMap: {}, selectedFactMap: {}, factors: null, stopped: false, exportState: null, unreadable: false, missing: false, problem: '' });
      target.conflict = Boolean(sample(target)
        && target.partyStatements.some(s => s.id === 'statement-1' && s.statement === surfaceStatement));
      if (!c) {
        target.thresholds = snapshotThresholds(store);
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
        <span>${label}</span>${icon ? `<span class="ux-float-bar__cta-icon ux-float-bar__cta-icon--trail" data-has-content="true">${icon}</span>` : ''}
      </ds-button></div>` : '';
    return actions.querySelector('ds-button');
  }

  function configureAction(c) {
    if (c.problem && !c.stopped) {
      if (c.status === 'outside') return setAction('back', 'Back to cases', '', 'secondary');
      return setAction('sources', c.unreadable ? 'Replace video' : 'Add sources');
    }
    const n = shared.store.activeStep;
    shared.fn.runningStepState[n] = c.status === 'analysing' || (c.step === 2 && !!c.adjustmentClock);
    shared.fn.stoppedStepState[n] = (c.step === 1 ? c.stopped : c.adjustmentsStopped) ? c.id : null;
    drawBar(c);
  }

  function openEditor(c, fact, statement, entry) {
    if (readOnly(c)) return;
    const existing = statement ? { id: statement.id, isStatementEdit: true, title: statement.title, supportText: statement.statement }
      : entry || fact?.rawVideoEv || null;
    const chart = c.videoChart;
    fn.openEvidenceEditor(c, chart, existing, {
      factTypes: statement?.id === 'statement-1' && c.conflict ? null : factTypes,
      factType: fact?.id || '',
      save(payload, factType = fact?.id) {
        if (active !== c) return;
        if (statement) {
          Object.assign(statement, { title: payload.title, statement: payload.supportText, factType });
          if (c.conflict && statement.id === 'statement-1') {
            c.conflict = statement.statement === surfaceStatement;
            c.status = c.conflict ? 'needs' : 'ready';
            setFactResolution(c, chart.code, '1-4', null);
            factUi(c).pendingOverrideByFact.clear();
          }
        } else {
          const manual = c.manualFacts ??= [];
          // Keep the original camera reading intact when an adjuster annotates it.
          const id = entry?.id || `manual-${Date.now()}`;
          const next = { ...payload, id, factType, hideFrames: true };
          if (entry) manual.splice(manual.indexOf(entry), 1, next);
          else manual.push(next);
          c.selectedFactMap[key(c, factType)] = true;
        }
        c.step3AnalysedKey = null;
        c.updated = clock();
        showStep(1, factType);
      },
    });
  }

  function bindReview(c, items, cards) {
    cards.bindFactSelection(body, items, () => showStep(1));
    // Move the existing controls so both views share one selection and its handlers.
    const checks = [...body.querySelectorAll('[data-vu-check]')].map(cell => {
      const check = body.querySelector(`[data-ux-fact-toggle="${cell.dataset.vuCheck}"]`);
      return { cell, check, home: check.parentElement };
    });
    bindCompareHover(body);
    const ui = factUi(c);
    const filters = ui.filters ??= {};
    const table = body.querySelector('[data-ux-compare]');
    const reset = body.querySelector('[data-vu-filter-reset]');
    const selects = [...body.querySelectorAll('[data-vu-filter]')];
    const options = {
      status: filterStatuses.filter(status => items.some(f => factStatus(f) === status)),
      group: groups,
      method: ['VLM', 'CV', 'Manual'],
      source: ['Video', 'Field report', 'Party statement'],
    };
    const matches = f => (!filters.group || filters.group === f.group)
      && (!filters.method || f.methods.includes(filters.method))
      && (!filters.status || filters.status === factStatus(f))
      && (!filters.source || factSources(f).some(s => (s.sourceLabel || s.roleLabel) === filters.source));

    const sections = [...body.querySelectorAll('[data-vu-group]')];
    function refresh() {
      const filtering = Object.values(filters).some(Boolean);
      reset.hidden = !filtering;
      const visible = items.filter(matches);
      body.querySelector('[data-vu-filter-empty]').hidden = visible.length > 0;
      table.hidden = !c.compareOpen || !visible.length;
      for (const { cell, check, home } of checks) {
        const target = c.compareOpen ? cell : home;
        if (check.parentElement !== target) target.prepend(check);
        const hide = !visible.some(f => f.id === cell.dataset.vuCheck);
        cell.closest('tr').hidden = hide;
        home.closest('.ux-fact-card').hidden = hide;
      }
      for (const section of sections) {
        section.hidden = c.compareOpen || !visible.some(f => f.group === section.dataset.vuGroup);
      }
    }
    for (const select of selects) {
      const id = select.dataset.vuFilter;
      if (!options[id].includes(filters[id])) delete filters[id];
      fn.setFilterSelectOptions(select, options[id].map(value => [value, value]), filters[id]);
      select.addEventListener('ds-change', e => {
        filters[id] = e.detail.value;
        refresh();
      });
    }
    reset.addEventListener('click', () => {
      for (const select of selects) {
        select.value = '';
        delete filters[select.dataset.vuFilter];
      }
      refresh();
    });
    const tabs = body.querySelector('[data-vu-tabs]');
    function openComparedFact(e) {
      const row = e.target.closest('[data-vu-review]');
      if (!row || e.target.closest('ds-checkbox')) return;
      if (e.type === 'keydown' && !['Enter', ' '].includes(e.key)) return;
      e.preventDefault();
      c.compareOpen = false;
      tabs.value = 'list';
      refresh();
      focusFact(row.dataset.vuReview);
    }
    table.addEventListener('click', openComparedFact);
    table.addEventListener('keydown', openComparedFact);
    tabs.addEventListener('ds-change', e => {
      c.compareOpen = e.detail.value === 'compare';
      refresh();
    });
    refresh();
    body.querySelector('[data-ux-s2-add-evidence]')?.addEventListener('click', () => openEditor(c));
    for (const card of body.querySelectorAll('.ux-fact-card')) {
      const fact = items.find(item => item.id === card.dataset.uxFactId);
      card.querySelector('[data-add-to-fact]')?.addEventListener('click', () => openEditor(c, fact));
      for (const row of card.querySelectorAll('.ux-fact-source')) {
        const entry = c.manualFacts?.find(item => item.id === row.dataset.manualId);
        row.querySelector('[data-ux-ev-kf-open]')?.addEventListener('click', () => fn.openFactFrames(fact.observation, 0));
        row.querySelector('[data-ux-ev-jump]')?.addEventListener('click', () => {
          if (entry) bridge.seekCamera(entry.cam, fn.parseDraftSec(entry.startTime) + 2.6);
          else if (fact.observation) {
            const t = fact.observation.timeRange;
            bridge.seekCamera(t.cam, t.startMasterSec);
          }
        });
        row.querySelectorAll('[data-ux-ev-moment-jump]').forEach(btn => btn.addEventListener('click', () => {
          const m = entry.moments[Number(btn.dataset.uxEvMomentIdx)];
          bridge.seekCamera(m.cam, m.masterSec);
        }));
        row.querySelector('[data-ux-fact-edit]')?.addEventListener('click', () => {
          const source = fact.options.flatMap(opt => opt.sources).find(src => src.videoEv?.id === row.dataset.videoId);
          openEditor(c, source ? { ...fact, rawVideoEv: source.videoEv } : fact, null, entry);
        });
        row.querySelector('[data-ux-fact-delete]')?.addEventListener('click', () => {
          c.manualFacts = c.manualFacts.filter(item => item !== entry);
          c.step3AnalysedKey = null;
          showStep(1, fact.id);
        });
      }
      card.querySelectorAll('[data-ux-stmt-edit]').forEach(btn => btn.addEventListener('click', () =>
        openEditor(c, fact, c.partyStatements.find(s => s.id === btn.dataset.uxStmtEdit))));
    }
  }

  fn.refreshVideoNegotiation = () => showStep(2);

  const steps = ['Analysis', 'Negotiation', 'Export'];
  const syncSteps = createWorkflowStepper(stepper, steps);
  const exportBlockReason = c => !readOnly(c) && c.factors?.some(f => !f.archivedUnder && f.status === 'negotiating')
    ? 'Move all pending adjustments to Agreed or Excluded before exporting.' : '';

  function openClarify(c) {
    fn.openKniaLibraryModal(c, {
      mode: 'clarify',
      onContinue({ scenario: next, answers }) {
        if (active !== c || readOnly(c)) return;
        if (!next) {
          for (const q of c.step1Result.clarifications) {
            if (answers[q.id]) q.answer = answers[q.id];
          }
          showStep(2);
          return;
        }
        // The same observations stay selected when the reviewer changes scenario.
        const prefix = c.videoChart.code + ':';
        for (const map of [c.selectedFactMap, c.factResolutionMap]) {
          for (const [id, value] of Object.entries(map || {})) {
            if (!id.startsWith(prefix)) continue;
            map[next.code + ':' + id.slice(prefix.length)] = value;
            delete map[id];
          }
        }
        c.manualScenario = true;
        c.videoChart = next;
        c.versions[0].chartCode = next.code;
        c.step3AnalysedKey = null;
        c.finalOverrideInsuredPct = null;
        showStep(2);
      },
    });
  }

  function updateSteps(c) {
    const chart = c.videoChart;
    const noFacts = c.step === 1 && c.videoFacts && !fn.getSelectedFacts(c, chart).length;
    const analysisBlock = noFacts ? 'Select at least one fact' : !canExport(c) ? 'Complete the analysis first' : '';
    const clarifyButton = body.querySelector('[data-vu-clarify]');
    if (clarifyButton) clarifyButton.disabled = Boolean(analysisBlock);
    const exportBlock = !c.step3AnalysedKey && !readOnly(c)
      ? 'Complete negotiation analysis first' : exportBlockReason(c);
    const locks = ['', analysisBlock, analysisBlock || exportBlock].map(reason => ({ locked: Boolean(reason), reason }));
    syncSteps(c, c.step, locks, n => n === 2 && !!c.adjustmentClock, c.status === 'confirmed' || c.isClosed);
  }

  function showNegotiation(c, mountAt, result) {
    const chart = c.videoChart;
    clearTimeout(c.adjustmentTimer);
    c.adjustmentsStopped = false;
    const facts = fn.getSelectedFacts(c, chart);
    const evidence = shared.fn.getSelectedEvidenceList(c, chart);
    const signature = fn.getStep3Signature(chart, evidence, [], c);
    if (readOnly(c)) c.step3AnalysedKey = signature;
    if (c.adjustmentSignature !== signature) c.adjustmentClock = null;
    c.adjustmentSignature = signature;
    const running = c.step3AnalysedKey !== signature;
    if (running) c.step3AnalysedKey = null;
    shared.fn.step3BodyEl = result;
    const reveal = animate => {
      if (active !== c || c.step !== 2 || !result.isConnected) return;
      c.step3AnalysedKey = signature;
      c.adjustmentClock = null;
      if (stopModal.open) stopDialog.cancel();
      fn.renderStep3Body(c, animate, shared);
      updateSteps(c);
      configureAction(c);
    };
    result.hidden = running;
    bridge.startStep3Analysis(fn.buildStep3AnalysisRecord(c, chart, evidence, [], facts), {
      mountAt, instantCollapsed: !running, rerunDisabled: readOnly(c),
      presence: running ? analysisClock(c, 'adjustmentClock') : undefined,
      overlayPlan: running ? buildStep3OverlayPlan(c, chart, evidence, c.factors) : null,
      onComplete: () => reveal(running),
      onRerun: () => fn.openRerunConfirmModal({
        title: 'Re-analyse fault adjustments?',
        description: 'Review the selected facts again and update the adjustments in this draft.',
        onConfirm: () => { c.step3AnalysedKey = null; showStep(2); },
      }),
    });
    updateSteps(c);
  }

  // Share the workbench renderers while keeping the queue, draft and action dock local.
  const shared = {
    ...ctx, getCase: () => active, logActivity: () => {},
    store: Object.assign(Object.create(store), { activeStep: 4 }),
    fn: Object.assign(Object.create(fn), {
      exportBlockReason, needsClarification,
      KB_STATUS_LABELS: { ...fn.KB_STATUS_LABELS, agreed: 'Agreed' },
      stepPanels: { 4: body }, step2BodyEl: body, step3BodyEl: body, floatBarDockEl: actions,
      analysingEl: null, step2AnalysingEl: null, step3AnalysingEl: null, runningStepState: {},
      getSelectedEvidenceList(c, selectedChart) {
        return fn.getSelectedFacts(c, selectedChart).map(f => {
          const sources = f.chosenOption.sources;
          const media = sources.find(src => src.videoEv)?.videoEv;
          return { type: 'text', ...media, id: f.id, manual: f.manual,
            title: f.chosenOption.label || f.title,
            supportText: sources.map(src => [src.sourceLabel || src.roleLabel, src.title, src.text].filter(Boolean).join(' · ')).join(' ') };
        });
      },
      stoppedStepState: {}, isAutoRunningForCase: () => false,
      needsStepReanalysis: () => false,
      hasStep2PendingOverride: c => factUi(c).pendingOverrideByFact.size > 0,
      triggerStep2ToStep3: () => showStep(2),
      renderStep2(c) { c.stopped = false; analyse(c); },
      renderStep3: () => showStep(2),
      stopCurrentAnalysis(c) {
        if (c.step === 2) {
          bridge.stopStep3Analysis({ markStopped: true });
          c.adjustmentClock = null;
          c.adjustmentsStopped = true;
        } else {
          bridge.stopCaseAnalysis({ markStopped: true });
          c.stopped = true;
          c.status = 'needs';
          c.problem = 'Analysis stopped';
          c.hint = 'Your sources are saved in this draft.';
        }
        fn.renderVideoTimeline(c);
        updateSteps(c);
        configureAction(c);
        ctx.showUxToast('Analysis stopped.', 2400, 'info');
      },
      isViewOnly: readOnly, inactiveDraft: c => c.viewer,
      getActiveVersionNode: c => c.status === 'confirmed' ? { isConfirmed: true, node: { ver: 'v1' } } : null,
      syncStepperUI: undefined, syncHeaderVersionChip: () => {}, forkDraftIfConfirmed: undefined,
      syncActiveDraftFromCase: undefined, renderCaseHistoryDock: undefined, renderCaseQueueRows: () => {},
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
  const drawBar = shared.fn.renderFloatBar;
  shared.fn.renderFloatBar = c => {
    if (active !== c) return;
    if (c.step === 2) updateSteps(c);
    if (c.step !== 1) return drawBar(c);
    if (c.problem || readOnly(c)) return;
    const chart = c.videoChart;
    if (c.adjustmentSignature !== fn.getStep3Signature(chart, [], [], c)) c.adjustmentClock = null;
    const pending = factUi(c).pendingOverrideByFact.size || c.videoFacts.some(f => needsFactChoice(c, chart.code, f));
    c.status = pending ? 'needs' : 'ready';
    updateSteps(c);
    configureAction(c);
  };

  function updateVersion(c) {
    const locked = c.status === 'confirmed';
    const version = header.querySelector('[data-vu-version]');
    version.hidden = !locked;
    version.dataset.tone = locked ? 'confirmed' : 'draft';
    version.querySelector('.ux-ver-chip__label').textContent = locked ? 'Confirmed v1' : 'Draft 1';
  }

  function showStep(step, factIndex) {
    const c = active;
    if (!c || (step > 1 && !canExport(c))) return;
    if (step > 1 && c.step === 1 && needsClarification(c)) {
      updateSteps(c);
      return openClarify(c);
    }
    const chart = c.videoChart || defaultChart;
    if (step !== c.step || factIndex != null) c.compareOpen = false;
    if (step !== c.step) {
      fn.closeStep1ReanalyseSheet({ discardDraft: false });
      fn.clearTimelineRangeFocus(c, false);
      if (c.step === 2) {
        bridge.stopStep3Analysis();
        const clock = c.adjustmentClock;
        if (clock) {
          const signature = fn.getStep3Signature(chart, [], [], c);
          clearTimeout(c.adjustmentTimer);
          c.adjustmentTimer = setTimeout(() => {
            if (c.adjustmentClock !== clock || c.step === 2) return;
            c.adjustmentClock = null;
            if (signature === fn.getStep3Signature(chart, [], [], c)) c.step3AnalysedKey = signature;
            if (active === c) updateSteps(c);
          }, Math.max(0, clock.end - Date.now()));
        }
      }
    }
    const exporting = step === 3;
    if (!c.step1Result) {
      c.step1Result = createDemoStep1Result(c);
      const limit = store.questionLimit ?? DEFAULT_QUESTION_LIMIT;
      const ids = sample(c)
        ? ['centreLine', 'crossing', 'indicator', 'response', 'surface', 'contact', 'obstacle']
        : ['markings', 'indicator', 'braking'];
      c.step1Result.scenarioOnly = limit === 0 && step === 1;
      c.step1Result.clarifications = ids.map((id, index) => ({
        id, required: index < limit, answer: step > 1 && index < limit ? 'Unclear' : null,
      }));
    }
    c.step = step;
    c.isClosed ??= false;
    c.versions ??= [{ chartCode: chart.code }];
    c.events = sample(c) ? [
      { name: 'The camera vehicle approaches a snow-covered bend' },
      { name: 'A red car appears near the tunnel and the gap closes' },
      { name: 'Camera movement suggests contact as the vehicles pass' },
    ] : [{ name: clip(c)?.name || 'Uploaded video' }];
    shared.store.activeCaseId = c.id;
    shared.store.activeStep = step + 1;
    c.versioning ??= { activeNodeId: 'draft-1', activeDraftId: 'draft-1' };
    Object.assign(c, { videoChart: chart, selectedChart: chart.code, scenario: chart.title,
      baseInsuredPct: chart.insuredFault, baseOpponentPct: chart.counterpartyFault,
      interpretation: c.manualScenario ? chart.title : 'Two vehicles approach from opposite directions on a narrow road.' });
    if (!c.factors) prepareAdjustments(c, c === demo);
    bridge.setVideoPlaying(false);
    fn.detailWorkspacesEl.toggleAttribute('data-vu-export', exporting);
    edit.hidden = exporting || readOnly(c) || Boolean(c.problem) || c.status === 'analysing';
    header.querySelector('[data-vu-case-id]').textContent = c.id;
    updateVersion(c);
    const observations = factsFor(c);
    c.selectedFactMap ??= {};
    const items = c.videoFacts = caseFacts(c, observations);
    if (step === 1 && !c.problem && c.status !== 'analysing' && !readOnly(c)) {
      const pending = factUi(c).pendingOverrideByFact.size || items.some(f => needsFactChoice(c, chart.code, f));
      c.status = pending ? 'needs' : 'ready';
    }
    if (step === 1 && c.step3AnalysedKey && c.step3AnalysedKey !== fn.getStep3Signature(chart, [], [], c)) c.step3AnalysedKey = null;
    updateSteps(c);
    if (factIndex != null) {
      const ui = factUi(c);
      ui.filters = {};
      ui.expandedOverrideByFact.set(key(c, factIndex), true);
    }
    body.classList.toggle('ux-step-panel--analysis', !exporting);
    body.setAttribute('aria-label', steps[step - 1]);
    body.style.minHeight = '';
    actions.hidden = false;
    if (exporting) {
      c.stage = 'agreed';
      body.replaceChildren();
      shared.fn.renderStep4(c);
    } else {
      if (c.unreadable || c.stopped) {
        body.innerHTML = renderEmptyStateHtml({ icon: ICON_FILE_VIDEO, title: c.problem, body: c.hint });
      } else {
        body.innerHTML = `<div class="ds-tool-run-canvas">
          <div class="ds-tool-run" data-analysing-mounted="true"></div>
        </div><div data-vu-result></div>`;
        const mountAt = body.querySelector('.ds-tool-run');
        const result = body.querySelector('[data-vu-result]');
        if (step === 2) showNegotiation(c, mountAt, result);
        else {
          runAnalysis(ctx, c, mountAt, () => finishAnalysis(c));
          result.hidden = c.status === 'analysing';
          if (!result.hidden) {
            const cards = createEvidenceCards(shared, c, chart, factUi(c), items.map(f => f.rawVideoEv).filter(Boolean));
            const remaining = c.step1Result.clarifications.filter(q => q.required && q.answer == null).length;
            const prompt = remaining
              ? `Answer ${remaining} question${remaining === 1 ? '' : 's'} or select an accident scenario`
              : 'Select an accident scenario to continue';
            result.innerHTML = `<div class="ux-section">
              ${needsClarification(c) ? `<ds-callout class="ux-callout" tone="warning" title="${prompt}">
                <ds-button slot="action" variant="secondary" data-vu-clarify>Clarify now</ds-button>
              </ds-callout>` : ''}
              ${reviewHtml(cards, c, items)}
            </div>`;
            result.querySelector('[data-vu-clarify]')?.addEventListener('click', () => showStep(2));
            updateSteps(c);
            bindReview(c, items, cards);
          }
        }
      }
      configureAction(c);
    }
    const scroller = window.matchMedia('(max-width: 900px)').matches ? fn.detailWorkspacesEl : scroll;
    scroller.scrollTop = 0;
    if (factIndex != null) focusFact(factIndex);
    else body.focus({ preventScroll: true });
  }

  function focusFact(index) {
    const card = body.querySelector(`.ux-fact-card[data-ux-fact-id="${CSS.escape(index)}"]`);
    if (!card) return;
    const btn = card.querySelector('[data-ux-fact-expand]');
    if (card.dataset.expanded !== 'true') btn.click();
    btn.focus({ preventScroll: true });
    card.scrollIntoView({ block: 'center' });
  }

  stepper.addEventListener('ds-step-blocked', e => ctx.showUxToast(e.detail.reason, 2600));
  stepper.addEventListener('ds-step-change', e => {
    const next = Number(e.detail.id);
    if (next !== active?.step) showStep(next);
  });
  actions.addEventListener('click', e => {
    const button = e.target.closest('[data-vu-action]');
    if (!button || button.disabled) return;
    switch (button.dataset.vuAction) {
      case 'back': header.querySelector('[data-vu-back]').click(); break;
      case 'sources': openSources(active); break;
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
