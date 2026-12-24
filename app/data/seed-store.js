import { buildInitialCases } from './seed-cases.js';
import { buildInitialRules } from './seed-rules.js';
import { buildInitialQualityCases } from './seed-quality.js';

const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export const INITIAL_ACTIVITY_LOG = [
  { id: 'log-1', caseId: 'CASE-2026-0148', type: 'ANALYSIS', actor: 'AI VLM', action: 'Queued 4-camera video review', time: 'Today 09:12:04' },
  { id: 'log-2', caseId: 'CASE-2026-0147', type: 'REPORT', actor: 'Adjuster', action: 'Confirmed Report v1 (Scenario 252 · 70:30)', time: 'Today 08:50:12' },
  { id: 'log-3', caseId: 'CASE-2026-0146', type: 'ANALYSIS', actor: 'AI VLM', action: 'Paused at Unclear lane marking due to glare', time: 'Today 08:25:44' },
  { id: 'log-4', caseId: 'CASE-2026-0145', type: 'NEGO', actor: 'Adjuster', action: 'Settled negotiation at 30:70 (Mutual settlement)', time: 'Yesterday 16:45:10' },
  { id: 'log-5', caseId: 'CASE-2026-0141', type: 'OTHER', actor: 'Adjuster', action: 'Closed case (Mutual settlement) · Read-only enabled', time: '2026-11-13 17:10' },
];

export const INITIAL_AGENT_SESSIONS = [
  {
    id: 'chat-c148-1',
    navId: 'case-detail',
    caseId: 'CASE-2026-0148',
    lastActiveOffsetMs: 12 * MINUTE_MS,
    title: 'CASE-2026-0148 · Green entry check',
    messages: [
      { role: 'user', text: 'Explain why this accident scenario fits' },
      { role: 'assistant', text: 'Scenario 205 (20 : 80) matches CASE-2026-0148: Cam 1 confirms solid green entry at 00:09.8 and Cam 4 verifies cross-traffic red breach (+0.8s) before the 00:12.4 broadside contact.' },
    ],
  },
  {
    id: 'chat-c148-2',
    navId: 'case-detail',
    caseId: 'CASE-2026-0148',
    lastActiveOffsetMs: 45 * MINUTE_MS,
    title: 'CASE-2026-0148 · Red breach timing (+0.8s)',
    messages: [
      { role: 'user', text: 'Confirm exact red-light clearance offset on Cam 4' },
      { role: 'assistant', text: 'Cam 4 overhead timestamp confirms counterparty front axle crossed the stop line 0.8s after solid red locked.' },
    ],
  },
  {
    id: 'chat-c148-3',
    navId: 'case-detail',
    caseId: 'CASE-2026-0148',
    lastActiveOffsetMs: 3 * HOUR_MS,
    title: 'CASE-2026-0148 · Scenario 205 vs 203',
    messages: [
      { role: 'user', text: 'Compare Scenario 205 and 203 applicability here' },
      { role: 'assistant', text: 'Scenario 205 uses 20 : 80 for standard red breach; Scenario 203 applies 10 : 90 when all-red exceeds 1.2s with no avoidance distance.' },
    ],
  },
  {
    id: 'chat-c148-4',
    navId: 'case-detail',
    caseId: 'CASE-2026-0148',
    lastActiveOffsetMs: 1 * DAY_MS,
    title: 'CASE-2026-0148 · Cam 1 approach speed',
    messages: [
      { role: 'user', text: 'Check whether insured speed stayed within limit' },
      { role: 'assistant', text: 'Optical flow estimates 42 km/h in a 50 km/h arterial zone across frames 560–744, so no speeding adjustment applies.' },
    ],
  },
  {
    id: 'chat-c148-5',
    navId: 'case-detail',
    caseId: 'CASE-2026-0148',
    lastActiveOffsetMs: 2 * DAY_MS,
    title: 'CASE-2026-0148 · Pillar sightline note',
    messages: [
      { role: 'user', text: 'How should we address the pillar occlusion case?' },
      { role: 'assistant', text: 'Reference Cam 1 green corridor continuity at 00:09.8 and Cam 4 timestamp proving late red entry by counterparty.' },
    ],
  },
  {
    id: 'chat-c148-6',
    navId: 'case-detail',
    caseId: 'CASE-2026-0148',
    lastActiveOffsetMs: 4 * DAY_MS,
    title: 'CASE-2026-0148 · Report export readiness',
    messages: [
      { role: 'user', text: 'Are all keyframes attached for PDF report v1?' },
      { role: 'assistant', text: 'Yes, 3 primary key moments (00:09.8, 00:11.6, 00:12.4) and 4 camera feeds are synchronized and ready to export.' },
    ],
  },
  {
    id: 'chat-c147-1',
    navId: 'case-detail',
    caseId: 'CASE-2026-0147',
    lastActiveOffsetMs: 25 * MINUTE_MS,
    title: 'CASE-2026-0147 · Lane cut-in adjustment',
    messages: [
      { role: 'user', text: 'Summarize the key negotiation evidence for CASE-2026-0147' },
      { role: 'assistant', text: 'Cam 1 tracks zero turn-signal activation for 18 frames before lane encroachment on Banpo Merge, supporting the Scenario 252 baseline and +10% counterparty conduct adjustment.' },
    ],
  },
  {
    id: 'chat-c147-2',
    navId: 'case-detail',
    caseId: 'CASE-2026-0147',
    lastActiveOffsetMs: 5 * HOUR_MS,
    title: 'CASE-2026-0147 · Merge taper clearance',
    messages: [
      { role: 'user', text: 'Check insured blind-spot gap allegations' },
      { role: 'assistant', text: 'IMU acceleration trace remains flat (-0.02G) prior to contact, refuting any intentional blocking case.' },
    ],
  },
  {
    id: 'chat-c146-1',
    navId: 'case-detail',
    caseId: 'CASE-2026-0146',
    lastActiveOffsetMs: 18 * MINUTE_MS,
    title: 'CASE-2026-0146 · Tunnel glare halt',
    messages: [
      { role: 'user', text: 'Resolve paused analysis using impact timestamp 00:12.4' },
      { role: 'assistant', text: 'Cam 2 tunnel glare occluded the lane divider near 00:12.4. Confirm impact at 00:12.4 or switch focus to Cam 1/Cam 4 to resume Scenario 203 vs 205 matching.' },
    ],
  },
  {
    id: 'chat-c146-2',
    navId: 'case-detail',
    caseId: 'CASE-2026-0146',
    lastActiveOffsetMs: 2 * DAY_MS,
    title: 'CASE-2026-0146 · Cam 4 visibility backup',
    messages: [
      { role: 'user', text: 'Compare Cam 1 and Cam 4 clarity around tunnel exit' },
      { role: 'assistant', text: 'Cam 1 maintains clean lane-line contrast after 00:11.8 while Cam 2 saturates from oncoming headlights.' },
    ],
  },
  {
    id: 'chat-c145-1',
    navId: 'case-detail',
    caseId: 'CASE-2026-0145',
    lastActiveOffsetMs: 1 * DAY_MS,
    title: 'CASE-2026-0145 · Left-turn yield basis',
    messages: [
      { role: 'user', text: 'Does through-traffic speed affect the 40:60 baseline?' },
      { role: 'assistant', text: 'Optical flow confirms approach speed within the 50 km/h urban limit, keeping standard permissive-green straight priority at 40:60.' },
    ],
  },
  {
    id: 'chat-c142-1',
    navId: 'case-detail',
    caseId: 'CASE-2026-0142',
    lastActiveOffsetMs: 2 * DAY_MS,
    title: 'CASE-2026-0142 · Scenario 246 upgrade',
    messages: [
      { role: 'user', text: 'Compare v1 and v2 basis changes for CASE-2026-0142' },
      { role: 'assistant', text: 'Uploading Cam 4 CCTV revealed a 2-lane U-turn encroachment sweep, upgrading the baseline from Scenario 252 (30:70) in v1 to Scenario 246 (20:80) in v2.' },
    ],
  },
  {
    id: 'chat-c141-1',
    navId: 'case-detail',
    caseId: 'CASE-2026-0141',
    lastActiveOffsetMs: 5 * DAY_MS,
    title: 'CASE-2026-0141 · Parking bay settlement',
    messages: [
      { role: 'user', text: 'Confirm final signed ratio for closure' },
      { role: 'assistant', text: 'Mutual settlement closed under Chart 504 (reverse bay egress) at 70:30 with aisle speed adjustment resolved prior to read-only lock.' },
    ],
  },
  {
    id: 'chat-home-1',
    navId: 'home',
    caseId: null,
    lastActiveOffsetMs: 8 * MINUTE_MS,
    title: 'Home · Open cases triage',
    messages: [
      { role: 'user', text: 'Summarize open cases needing attention' },
      { role: 'assistant', text: 'Open queue attention: Paused/needs input (CASE-2026-0146), Scenario selection (CASE-2026-0148), Negotiating (CASE-2026-0147, CASE-2026-0142).' },
    ],
  },
  {
    id: 'chat-home-2',
    navId: 'home',
    caseId: null,
    lastActiveOffsetMs: 35 * MINUTE_MS,
    title: 'Home · Paused analysis blockers',
    messages: [
      { role: 'user', text: 'List cases paused in undetermined analysis' },
      { role: 'assistant', text: 'CASE-2026-0146 (12가 3456) is paused at Unclear lane marking due to tunnel glare near 00:12.4.' },
    ],
  },
  {
    id: 'chat-home-3',
    navId: 'home',
    caseId: null,
    lastActiveOffsetMs: 2 * HOUR_MS,
    title: 'Home · Scenario 205 vs 203 splits',
    messages: [
      { role: 'user', text: 'Compare Scenario 205 and 203 baseline splits' },
      { role: 'assistant', text: 'Scenario 205 assigns 20 : 80 for late-red intersection hits, whereas Scenario 203 assigns 10 : 90 when all-red exceeds 1.2s.' },
    ],
  },
  {
    id: 'chat-home-4',
    navId: 'home',
    caseId: null,
    lastActiveOffsetMs: 6 * HOUR_MS,
    title: 'Home · Active negotiation queue',
    messages: [
      { role: 'user', text: 'Which cases are awaiting counterparty sign-off?' },
      { role: 'assistant', text: 'CASE-2026-0147 (30 : 70) and CASE-2026-0142 (20 : 80 v2) are currently in Negotiating stage.' },
    ],
  },
  {
    id: 'chat-home-5',
    navId: 'home',
    caseId: null,
    lastActiveOffsetMs: 1 * DAY_MS,
    title: 'Home · Validate evidence backlog',
    messages: [
      { role: 'user', text: 'Check cases ready in Validate evidence step' },
      { role: 'assistant', text: 'CASE-2026-0143 (Scenario 263, 50 : 50) is awaiting keyframe corroboration in Validate evidence.' },
    ],
  },
  {
    id: 'chat-home-6',
    navId: 'home',
    caseId: null,
    lastActiveOffsetMs: 2 * DAY_MS,
    title: 'Home · Daily intake throughput',
    messages: [
      { role: 'user', text: 'Review active case distribution across stages' },
      { role: 'assistant', text: 'Across 8 active cases: 1 queued/analysing, 1 paused input, 2 scenario/evidence validation, 2 negotiating, 1 settled, 1 closed.' },
    ],
  },
  {
    id: 'chat-hist-1',
    navId: 'history',
    caseId: null,
    lastActiveOffsetMs: 15 * MINUTE_MS,
    title: 'History · Recent AI VLM events',
    messages: [
      { role: 'user', text: 'Summarize AI VLM analysis logs today' },
      { role: 'assistant', text: 'AI VLM queued 4-cam review for CASE-2026-0148 at 09:12 and flagged glare pause on CASE-2026-0146 at 08:25.' },
    ],
  },
  {
    id: 'chat-hist-2',
    navId: 'history',
    caseId: null,
    lastActiveOffsetMs: 1 * DAY_MS,
    title: 'History · Report & settlement log',
    messages: [
      { role: 'user', text: 'Show recent Adjuster report confirmations' },
      { role: 'assistant', text: 'Adjuster issued Report v1 for CASE-2026-0147 (08:50) and settled CASE-2026-0145 at 30:70 yesterday.' },
    ],
  },
  {
    id: 'chat-arch-1',
    navId: 'archived',
    caseId: null,
    lastActiveOffsetMs: 3 * DAY_MS,
    title: 'Archived · Settled closure audit',
    messages: [
      { role: 'user', text: 'Review archived cases eligible for reopen' },
      { role: 'assistant', text: 'All archived cases can be opened read-only or restored back to the active queue whenever supplemental CCTV arrives.' },
    ],
  },
  {
    id: 'chat-rule-1',
    navId: 'rule-management',
    caseId: null,
    lastActiveOffsetMs: 4 * HOUR_MS,
    title: 'Rules · KNIA 205 & 203 divergence',
    messages: [
      { role: 'user', text: 'Compare KNIA rule boundaries for red clearance' },
      { role: 'assistant', text: 'KNIA-205 governs early late-red overlaps (<1.2s, 20:80 baseline), while KNIA-203 covers explicit all-red breaches (>=1.2s, 10:90 baseline).' },
    ],
  },
  {
    id: 'chat-rule-2',
    navId: 'rule-management',
    caseId: null,
    lastActiveOffsetMs: 2 * DAY_MS,
    title: 'Rules · Adjustment governance guide',
    messages: [
      { role: 'user', text: 'When does speed excess shift baseline fault?' },
      { role: 'assistant', text: 'Exceeding posted corridor speed by +20 km/h triggers a +10% contributory conduct adjustment unless signal clearance reaction is <0.6s.' },
    ],
  },
];

export const createInitialStore = () => {
  const now = Date.now();
  return {
    cases: buildInitialCases(),
    rules: buildInitialRules(),
    qualityCases: buildInitialQualityCases(),
    ruleModuleTab: 'chart_selection',
    selectedRuleId: null,
    selectedQualityCaseId: null,
    ruleLoadState: 'ready',
    activeCaseId: 'CASE-2026-0148',
    activeStep: 1,
    activeNav: 'home',
    step2RemovedOpen: false,
    expandedScenarioByCase: {},
    compareOpenByCase: {},
    expandedStatementByCase: {},
    expandedModByCase: {},
    activeConditionTarget: null,
    activeTimelineRange: null,
    activeStep2EvidenceTag: null,
    step1ReanalyseDraft: null,
    furthestStepByCase: {},
    openNoteFactorIds: new Set(),
    openPdfSectionId: null,
    activityLog: INITIAL_ACTIVITY_LOG.map((entry) => ({ ...entry })),
    activeAgentSessionId: null,
    agentHistoryExpanded: false,
    agentScopeDetached: false,
    agentDraftBySession: {},
    agentSessions: INITIAL_AGENT_SESSIONS.map((s) => ({
      ...s,
      updatedAt: now - (s.lastActiveOffsetMs || 0),
      messages: s.messages.map((m) => ({ ...m })),
    })),
  };
};
