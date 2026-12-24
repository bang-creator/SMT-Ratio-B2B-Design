import { createDemoStep1Result } from './step1-results.js';
import { KNIA_CHART_CATALOG, scenarioLabel } from './knia-catalog.js';
import { computeStep3FactsSignature } from '../shared/case-facts.js';

export const SEED_CASE_META = {
  'CASE-2026-0148': {
    policyNo: 'POL-2026-8801',
    customerName: 'Minh Quan Nguyen',
    accidentTime: '2026-11-16 08:42',
    location: 'Gangnam-daero 310 Junction, Seoul',
    summary: 'Broadside impact clearing green junction',
    stage: 'pending_chart',
    analysisDone: false,
    selectedChart: 'KNIA-205',
    interpretation: '',
    versions: [],
    factors: [
      { id: 'f1', catalogId: 'mod-red-signal-breach', side: 'counterparty', group: 'Scenario', title: 'Clear red-light violation', category: 'severe', exclusive: true, orGroup: 'signal', rationale: 'Cam 1 overhead signal verified.', delta: 20, status: 'negotiating', note: '' },
      { id: 'f2', catalogId: 'mod-speed-10', side: 'counterparty', group: 'Conduct', title: 'Speeding (+10 to +20 km/h over limit)', category: 'substantial', exclusive: true, orGroup: 'speed', rationale: 'Optical flow 54 km/h in 40 zone.', delta: 10, status: 'negotiating', note: 'Counterparty acknowledged speed' },
      { id: 'f3', catalogId: 'mod-late-braking', side: 'insured', group: 'Conduct', title: 'Delayed braking or lookout failure', category: 'substantial', exclusive: false, orGroup: null, rationale: 'Counterparty alleges 0.2s lag.', delta: 10, status: 'negotiating', note: 'Disproved at 00:11.6 frame' },
      { id: 'f3b', catalogId: 'mod-obstructed-sightline', side: 'insured', group: 'Situational', title: 'Obstructed intersection sightline', category: 'independent', exclusive: false, orGroup: null, rationale: 'Corner pillar limits cross-lane view at 00:11.2.', delta: 5, status: 'negotiating', note: '' },
    ],
    fieldReport: {
      fileName: 'Field_Report_0148_Gangnam.pdf',
      fileType: 'pdf',
      sizeKb: 1480,
      status: 'ready',
      uploadedAt: '2026-11-16 09:10',
      errorMessage: '',
      excerpts: [
        {
          id: 'fr-148-1',
          factId: 'e205-1',
          section: '',
          title: 'Entered junction on solid green',
          text: 'Officer diagram confirms the insured vehicle crossed the stop line 1.8s after the green light turned solid at 42 km/h.',
          status: 'matched',
          evidenceNote: 'Confirmed by Front dashcam signal frame at 0:12.4 and 0:14.2.',
        },
        {
          id: 'fr-148-2',
          factId: 'e205-2',
          section: '',
          title: 'Alleged amber phase entry',
          text: 'Field sketch notes cross-street vehicle described crossing the stop bar during late yellow before broadside contact.',
          status: 'unmatched',
          evidenceNote: 'Conflicts with Intersection CCTV & Counterparty cam showing cross-traffic entered +0.8s after solid red.',
        },
        {
          id: 'fr-148-3',
          factId: 'e205-2',
          section: '',
          title: 'CCTV timestamp reference',
          text: 'Supplemental scene measurement recorded cross-street signal locked solid red 0.8s prior to entry.',
          status: 'matched',
          evidenceNote: 'Consistent with Intersection CCTV +0.8s red clearance timestamp.',
        },
      ],
    },
    partyStatements: [
      {
        id: 'stmt-148-1',
        party: 'insured',
        title: 'Insured driver account',
        statement: 'Driver states the insured vehicle crossed Gangnam-daero 310 on a solid green phase and could not stop before impact.',
        status: 'unknown',
        evidenceNote: 'Optional reference statement.',
      },
      {
        id: 'stmt-148-2',
        party: 'counterparty',
        title: 'Counterparty driver account',
        statement: 'Counterparty recalled entering just as the cross-street light changed from yellow.',
        status: 'unknown',
        evidenceNote: 'Optional reference statement.',
      },
    ],
  },
  'CASE-2026-0147': {
    policyNo: 'POL-2026-7742',
    customerName: 'Thu Ha Tran',
    accidentTime: '2026-11-16 14:15',
    location: 'Olympic-daero Banpo Merge',
    summary: 'Sudden lateral cut-in collision',
    stage: 'negotiating',
    analysisDone: true,
    selectedChart: 'KNIA-252',
    interpretation: 'Counterparty merged without signal 0.9s before impact; 70:30 baseline confirmed.',
    versions: [
      { ver: 'v1', chartCode: 'KNIA-252', baseRatio: '30 : 70', interpretation: 'Counterparty merged without signal 0.9s before impact; 70:30 baseline confirmed.', createdAt: 'Today 08:50:12', eventsCount: 4 },
    ],
    factors: [
      { id: 'f4', catalogId: 'mod-no-turn-signal', side: 'counterparty', group: 'Scenario', title: 'No turn signal prior to maneuver', category: 'substantial', exclusive: false, orGroup: null, rationale: 'Cam 1 inactive blinker frames.', delta: 10, status: 'negotiating', note: 'Agreed by counterparty rep' },
      { id: 'f5', catalogId: 'mod-blind-spot-accel', side: 'insured', group: 'Conduct', title: 'Acceleration into blind-spot gap', category: 'substantial', exclusive: false, orGroup: null, rationale: 'Opponent alleges acceleration.', delta: 10, status: 'negotiating', note: 'Reviewing telemetry' },
      { id: 'f5b', catalogId: 'mod-narrow-merge-taper', side: 'insured', group: 'Situational', title: 'Constrained merge taper geometry', category: 'independent', exclusive: false, orGroup: null, rationale: 'Short acceleration pocket near Banpo entry.', delta: 5, status: 'negotiating', note: '' },
    ],
    fieldReport: {
      fileName: 'Field_Report_0147_Banpo.docx',
      fileType: 'docx',
      sizeKb: 842,
      status: 'ready',
      uploadedAt: '2026-11-16 15:02',
      errorMessage: '',
      excerpts: [
        {
          id: 'fr-147-1',
          factId: 'e252-1',
          section: '',
          title: 'Signaled 3 seconds prior and insured sped up',
          text: 'Initial report note logs turn blinker activated 3s ahead and questions insured vehicle closing the gap.',
          status: 'unmatched',
          evidenceNote: 'Unmatched with Front dashcam lane-change sequence showing zero blinker flash and steady insured spacing.',
        },
        {
          id: 'fr-147-2',
          factId: 'e252-2',
          section: '',
          title: 'Merge taper inspection note',
          text: 'Site photos confirm Banpo entry taper narrows abruptly 25m upstream of the impact zone, limiting lateral escape margin.',
          status: 'matched',
          evidenceNote: 'Consistent with Banpo Merge corridor geometry visible on Front dashcam approach.',
        },
      ],
    },
    partyStatements: [
      {
        id: 'stmt-147-1',
        party: 'insured',
        title: 'Insured driver account',
        statement: 'Insured stated the adjacent vehicle swerved across the dashed divider without warning 0.9s before contact.',
        status: 'unknown',
        evidenceNote: 'Optional reference statement.',
      },
      {
        id: 'stmt-147-2',
        party: 'other',
        title: 'Passenger sun-glare note',
        statement: 'Rear-seat witness reported heavy reflection on the merge ramp side prior to the lane change.',
        status: 'unknown',
        evidenceNote: 'Optional reference statement.',
      },
    ],
    selectedFactMap: {
      'KNIA-252:e252-1': true,
    },
    factResolutionMap: {
      'KNIA-252:e252-1': {
        optionId: 'opt-video-agree',
        reason: '',
        overridesVideo: false,
        resolvedAt: 'Today 08:50:10',
      },
    },
  },
  'CASE-2026-0146': {
    policyNo: 'POL-2026-9105',
    customerName: 'Ji-hoon Park',
    accidentTime: '2026-11-15 19:22',
    location: 'Yeongdong-daero Tunnel Exit',
    summary: 'Tunnel glare paused impact tracking',
    stage: 'undetermined',
    analysisDone: false,
    haltStage: 'Unclear lane marking',
    haltReason: 'Low-light glare on Cam 2 obscured contact at 00:12.4.',
    selectedChart: null,
    interpretation: '',
    versions: [],
    factors: [],
    fieldReport: {
      fileName: 'Field_Report_0146_Tunnel.pdf',
      fileType: 'pdf',
      sizeKb: 2140,
      status: 'error',
      uploadedAt: '2026-11-15 20:04',
      errorMessage: 'Scanned PDF is illegible — unable to extract accident facts.',
      excerpts: [],
    },
    partyStatements: [
      {
        id: 'stmt-146-1',
        party: 'insured',
        title: 'Tunnel exit visibility note',
        statement: 'Insured mentioned strong exit glare while clearing Yeongdong-daero Tunnel immediately before contact.',
        status: 'unknown',
        evidenceNote: 'Optional reference statement.',
      },
    ],
  },
  'CASE-2026-0145': {
    policyNo: 'POL-2026-6620',
    customerName: 'Hoang Nam Le',
    accidentTime: '2026-11-15 17:04',
    location: 'Teheran-ro Crosswalk 14',
    summary: 'Permissive green left-turn contact',
    stage: 'agreed',
    analysisDone: true,
    selectedChart: 'KNIA-221',
    interpretation: 'Accident case 221 applies a baseline of Insured 40% and Counterparty 60%.',
    versions: [
      { ver: 'v1', chartCode: 'KNIA-221', baseRatio: '40 : 60', interpretation: 'Accident case 221 applies a baseline of Insured 40% and Counterparty 60%.', createdAt: 'Yesterday 16:30:05', eventsCount: 4 },
    ],
    factors: [
      { id: 'f6', catalogId: 'mod-late-amber-entry', side: 'counterparty', group: 'Scenario', title: 'Late entry during amber signal transition', category: 'independent', exclusive: false, orGroup: null, rationale: 'Entered near amber phase.', delta: 10, status: 'agreed', note: 'Adjustment agreed by both insurers.' },
    ],
    fieldReport: {
      fileName: 'Field_Report_0145_Teheran.pdf',
      fileType: 'pdf',
      sizeKb: 1120,
      status: 'ready',
      uploadedAt: '2026-11-15 17:45',
      errorMessage: '',
      excerpts: [
        {
          id: 'fr-145-1',
          factId: '',
          section: '',
          title: 'Proceeded straight under green signal',
          text: 'Field report confirms insured vehicle entered Teheran-ro Crosswalk 14 on solid green and braked prior to contact.',
          status: 'matched',
          evidenceNote: 'Corroborated by Front dashcam signal check and brake pitch frames prior to impact.',
        },
        {
          id: 'fr-145-2',
          factId: '',
          section: '',
          title: 'Permissive turn path partially blocked',
          text: 'On-site sketch notes an adjacent SUV temporarily screened the left-turn pocket sightline.',
          status: 'unknown',
          evidenceNote: 'Oncoming cab sightline inside counterparty vehicle is not captured by exterior cameras.',
        },
      ],
    },
    partyStatements: [
      {
        id: 'stmt-145-1',
        party: 'insured',
        title: 'Insured driver account',
        statement: 'Driver proceeded straight through Crosswalk 14 under solid green before emergency braking.',
        status: 'unknown',
        evidenceNote: 'Optional reference statement.',
      },
      {
        id: 'stmt-145-2',
        party: 'counterparty',
        title: 'Counterparty driver account',
        statement: 'Counterparty stated the waiting SUV blocked view of oncoming straight-lane traffic until mid-turn.',
        status: 'unknown',
        evidenceNote: 'Optional reference statement.',
      },
    ],
  },
  'CASE-2026-0144': {
    policyNo: 'POL-2026-8801',
    customerName: 'Soo-yeon Kim',
    accidentTime: '2026-11-15 22:18',
    location: 'Mapo Bridge North',
    summary: 'Nighttime red-light junction hit',
    stage: 'analyzing',
    analysisDone: false,
    selectedChart: 'KNIA-203',
    interpretation: '',
    versions: [],
    factors: [],
    fieldReport: {
      fileName: 'Field_Report_0144_Mapo.docx',
      fileType: 'docx',
      sizeKb: 690,
      status: 'ready',
      uploadedAt: '2026-11-15 23:05',
      errorMessage: '',
      excerpts: [
        {
          id: 'fr-144-1',
          factId: '',
          section: '',
          title: 'Nighttime signal check',
          text: 'Report records overhead signal visibility unobstructed despite wet pavement at Mapo Bridge North.',
          status: 'matched',
          evidenceNote: 'Verified in nighttime field report.',
        },
      ],
    },
    partyStatements: [
      {
        id: 'stmt-144-1',
        party: 'insured',
        title: 'Insured driver account',
        statement: 'Insured stated the bridge approach was clear on green until sudden cross-lane entry.',
        status: 'unknown',
        evidenceNote: 'Optional reference statement.',
      },
    ],
  },
  'CASE-2026-0143': {
    policyNo: 'POL-2026-7742',
    customerName: 'Gia Bao Pham',
    accidentTime: '2026-11-14 11:08',
    location: 'Songdo Central Roundabout',
    summary: 'Two-lane rotary merge squeeze',
    stage: 'pending_report',
    analysisDone: true,
    selectedChart: 'KNIA-263',
    interpretation: 'Both vehicles overlapped lane divider at yield line.',
    versions: [],
    factors: [],
    fieldReport: {
      fileName: 'Field_Report_0143_Songdo.pdf',
      fileType: 'pdf',
      sizeKb: 960,
      status: 'ready',
      uploadedAt: '2026-11-14 12:15',
      errorMessage: '',
      excerpts: [
        {
          id: 'fr-143-1',
          factId: '',
          section: '',
          title: 'Maintained inner roundabout lane',
          text: 'Field measurements show insured vehicle held inner rotary lane prior to outer vehicle crossing the divider.',
          status: 'matched',
          evidenceNote: 'Verified by all 4 synced feeds showing lane divider overlap at yield exit.',
        },
      ],
    },
    partyStatements: [
      {
        id: 'stmt-143-1',
        party: 'insured',
        title: 'Insured driver account',
        statement: 'Insured stayed in the inner lane while circulating toward the Songdo Central exit.',
        status: 'unknown',
        evidenceNote: 'Optional reference statement.',
      },
    ],
  },
  'CASE-2026-0142': {
    policyNo: 'POL-2026-9105',
    customerName: 'Ngoc Anh Vu',
    accidentTime: '2026-11-14 09:35',
    location: 'Jamsil U-turn Pocket B',
    summary: 'Wide U-turn sweep encroaching lane 2',
    stage: 'negotiating',
    analysisDone: true,
    selectedChart: 'KNIA-246',
    interpretation: 'Upgraded to Accident case 246 in v2 via CCTV proof.',
    versions: [
      { ver: 'v1', chartCode: 'KNIA-252', baseRatio: '30 : 70', interpretation: 'Initial hypothesis before CCTV upload.', createdAt: '2 days ago 10:12:00', eventsCount: 3 },
      { ver: 'v2', chartCode: 'KNIA-246', baseRatio: '20 : 80', interpretation: 'Upgraded to Accident case 246 in v2 via CCTV proof.', createdAt: '2 days ago 14:40:19', eventsCount: 4 },
    ],
    factors: [
      { id: 'f7', catalogId: 'mod-illegal-uturn', side: 'counterparty', group: 'Scenario', title: 'Illegal U-turn across multi-lane corridor', category: 'severe', exclusive: true, orGroup: 'maneuver', rationale: 'CAM 04 CCTV tracks rear swing radius.', delta: 20, status: 'negotiating', note: 'Counterparty reviewing v2' },
    ],
    fieldReport: {
      fileName: 'Field_Report_0142_Jamsil.pdf',
      fileType: 'pdf',
      sizeKb: 1310,
      status: 'ready',
      uploadedAt: '2026-11-14 10:20',
      errorMessage: '',
      excerpts: [
        {
          id: 'fr-142-1',
          factId: 'e246-2',
          section: '',
          title: 'Completed U-turn within inner lane',
          text: 'Initial report sketch places the U-turn sweep strictly inside lane 1 prior to rear quarter contact.',
          status: 'unmatched',
          evidenceNote: 'Single Front dashcam captures wide swing radius encroaching into lane 2 prior to contact.',
        },
      ],
    },
    partyStatements: [
      {
        id: 'stmt-142-1',
        party: 'counterparty',
        title: 'Counterparty driver account',
        statement: 'Counterparty stated the U-turn stayed strictly inside lane 1 before rear quarter contact.',
        status: 'unknown',
        evidenceNote: 'Optional reference statement.',
      },
      {
        id: 'stmt-142-2',
        party: 'insured',
        title: 'Insured driver account',
        statement: 'Insured noted the turning vehicle swung wide into lane 2 leaving no lateral braking distance.',
        status: 'unknown',
        evidenceNote: 'Optional reference statement.',
      },
    ],
    selectedFactMap: {
      'KNIA-246:e246-2': true,
    },
    factResolutionMap: {
      'KNIA-246:e246-2': {
        optionId: 'opt-video-agree',
        reason: '',
        overridesVideo: false,
        resolvedAt: '2 days ago 14:40:10',
      },
    },
  },
  'CASE-2026-0141': {
    policyNo: 'POL-2026-6620',
    customerName: 'Quoc Huy Dang',
    accidentTime: '2026-11-12 15:48',
    location: 'COEX B2 Parking Aisle D4',
    summary: 'Reverse bay egress contact',
    stage: 'closed',
    analysisDone: true,
    isClosed: true,
    closeReason: 'Mutual settlement',
    closeMemo: 'Signed settlement agreement at 30:70 (Accident case 504).',
    closedAt: '2026-11-13 17:10',
    selectedChart: 'KNIA-504',
    interpretation: 'Settled under Accident case 504 off-street bay rule.',
    versions: [
      { ver: 'v1', chartCode: 'KNIA-504', baseRatio: '70 : 30', interpretation: 'Settled under Accident case 504 off-street bay rule.', createdAt: '2026-11-12 18:05:00', eventsCount: 4 },
    ],
    factors: [
      { id: 'f8', catalogId: 'mod-yield-line-breach', side: 'insured', group: 'Scenario', title: 'Failure to yield at rotary or bay entrance', category: 'independent', exclusive: false, orGroup: null, rationale: 'Agreed prior to settlement.', delta: 0, status: 'agreed', note: 'Closed (Mutual settlement)' },
    ],
    fieldReport: {
      fileName: 'Field_Report_0141_Closed.pdf',
      fileType: 'pdf',
      sizeKb: 780,
      status: 'ready',
      uploadedAt: '2026-11-12 16:30',
      errorMessage: '',
      excerpts: [
        {
          id: 'fr-141-1',
          factId: '',
          section: '',
          title: 'Parking aisle egress sightline check',
          text: 'On-site inspection confirmed pillar B4 limits rear visibility for reversing bay vehicles; both parties agreed to 30:70 split.',
          status: 'matched',
          evidenceNote: 'Aligned with COEX B2 parking aisle camera geometry.',
        },
      ],
    },
    partyStatements: [
      {
        id: 'stmt-141-1',
        party: 'insured',
        title: 'Insured driver account',
        statement: 'Driver backed out slowly while checking the parking aisle mirror.',
        status: 'unknown',
        evidenceNote: 'Optional reference statement.',
      },
    ],
  },
};

// Seed cases with fewer than four uploaded clips, so the grid shows single, partial and full thumbnails.
const SEED_CLIP_COUNTS = {
  'CASE-2026-0147': 1,
  'CASE-2026-0146': 2,
  'CASE-2026-0145': 3,
  'CASE-2026-0142': 1,
};

export const buildInitialCases = () => {
  const rows = Array.from(document.querySelectorAll('#accident-case-table tbody tr[data-case-row]'));
  return rows.map((row, rowIdx) => {
    const cells = row.querySelectorAll('td');
    const id = cells[0]?.querySelector('code')?.textContent?.trim() || 'CASE-2026-0000';
    const plate = cells[1]?.textContent?.trim() || '';
    const scenario = row.dataset.scenarioKey || cells[3]?.textContent?.trim() || 'Intersection T-bone';
    const ratio = cells[4]?.querySelector('.ds-ratio-cell__value')?.textContent?.trim() || '20 : 80';
    const thumb = `./assets/video-thumbs/cam-0${(rowIdx % 4) + 1}.jpg`;
    const meta = SEED_CASE_META[id] || {
      policyNo: 'POL-2026-8801',
      customerName: 'Customer',
      accidentTime: '2026-11-16 09:00',
      location: 'Seoul Urban Junction',
      summary: scenario,
      stage: 'pending_chart',
      analysisDone: false,
      selectedChart: 'KNIA-205',
      interpretation: '',
      versions: [],
      factors: [],
    partyStatements: [
      {
        id: 'stmt-143-1',
        party: 'insured',
        title: 'Maintained inner roundabout lane',
        statement: 'Insured stated their vehicle held the inner rotary lane cleanly prior to the outer vehicle squeezing across the divider.',
        status: 'matched',
        evidenceNote: 'Verified by all 4 synced feeds showing lane divider overlap by counterparty at yield exit.',
      },
    ],
    };
    const [ourPct, oppPct] = ratio.split(':').map((n) => parseInt(n.trim(), 10) || 0);
    const caseObj = {
      id,
      plate,
      scenario,
      thumb,
      baseRatio: ratio,
      baseInsuredPct: ourPct,
      baseOpponentPct: oppPct,
      archived: row.dataset.archived === 'true',
      videos: [
        { slot: 1, label: 'Front dashcam', name: 'front_dashcam_1080p.mp4', durationSec: 24, impactLocalSec: 12.4, masterStartSec: 2.6, masterEndSec: 26.6, sizeMb: 42, present: true },
        { slot: 2, label: 'Rear camera', name: 'rear_cam_1080p.mp4', durationSec: 18, impactLocalSec: 8.4, masterStartSec: 6.6, masterEndSec: 24.6, sizeMb: 31, present: true },
        { slot: 3, label: 'Counterparty cam', name: 'opponent_cam_1080p.mp4', durationSec: 13.5, impactLocalSec: 4.5, masterStartSec: 10.5, masterEndSec: 24.0, sizeMb: 22, present: true },
        { slot: 4, label: 'Intersection CCTV', name: 'junction_cctv_720p.mp4', durationSec: 30, impactLocalSec: 15.0, masterStartSec: 0.0, masterEndSec: 30.0, sizeMb: 48, present: true },
      ].map((v) => ({ ...v, present: v.slot <= (SEED_CLIP_COUNTS[id] ?? 4) })),
      events: [
        { id: 'ev1', shortTag: 'Entry', kind: 'entry', hud: 'Approach · 42 km/h', name: 'Corridor entry', time: '00:09.8', conf: 95, source: 'CV Track', frame: 'Frame 588', cam: 1 },
        { id: 'ev2', shortTag: 'Signal', kind: 'signal', hud: 'Green · Verified', name: 'Green phase check', time: '00:11.6', conf: 92, source: 'Telemetry', frame: 'Frame 696', cam: 4 },
        { id: 'ev3', shortTag: 'Impact', kind: 'impact', hud: 'Impact · 2.8G peak', name: 'Primary impact', time: '00:12.4', conf: 98, source: 'IMU + CV', frame: 'Frame 744', cam: 1 },
        { id: 'ev4', shortTag: 'Stop', kind: 'rest', hud: 'Rest · 0 km/h', name: 'Final resting stop', time: '00:14.8', conf: 94, source: 'IMU', frame: 'Frame 888', cam: 2 },
      ],
      lowMatchSimulation: false,
      manualCharts: [],
      pdfSections: [
        { id: 'sec1', title: '1. Case metadata', enabled: true, body: `${id} | Plate ${plate} | ${meta.location}` },
        { id: 'sec2', title: '2. Video keyframes', enabled: true, body: 'Synced 4 feeds on 0:30.00 timeline (impact 0:15.00).' },
        { id: 'sec3', title: '3. Accident scenario', enabled: true, body: `${scenarioLabel(meta.selectedChart || 'KNIA-205')} confirmed.` },
        { id: 'sec4', title: '4. Final split', enabled: true, body: 'Agreed adjustments signed off.' },
      ],
      noticeChannel: 'kakao',
      noticeMessage: `${id} (${plate})\n${scenarioLabel(meta.selectedChart || 'KNIA-205')} · ${ratio}\nVerified clips attached.`,
      publicNoticeLink: '',
      noticePrecedentState: {},
      selectedEvidenceMap: {},
      selectedStatementMap: {},
      selectedFactMap: {},
      factResolutionMap: {},
      evidenceAnalysedChart: meta.versions?.length ? meta.selectedChart : null,
      step3AnalysedKey: null,
      ...meta,
      partyStatements: (meta.partyStatements || []).map((s) => ({
        ...s,
        signature: `${s.party || 'insured'}|${String(s.title || '').trim()}|${String(s.statement || '').trim()}`,
      })),
      factors: (meta.factors || []).map((f) => ({
        ...f,
        catalogId: f.catalogId ?? null,
        category: f.category || 'substantial',
        exclusive: Boolean(f.exclusive),
        orGroup: f.orGroup ?? null,
        note: f.note || f.rationale || 'Verified from synchronized multi-cam telemetry.',
      })),
    };
    const unresolved = { 'CASE-2026-0148': 8, 'CASE-2026-0142': 0 }[id];
    caseObj.step1Result = createDemoStep1Result(caseObj, unresolved);
    if (meta.stage === 'agreed' || meta.stage === 'closed') {
      const ch = KNIA_CHART_CATALOG.find((x) => x.code === (caseObj.selectedChart || 'KNIA-205')) || KNIA_CHART_CATALOG[0];
      caseObj.step3AnalysedKey = computeStep3FactsSignature(caseObj, ch);
    }
    return caseObj;
  });
};

export { KNIA_CHART_CATALOG };
