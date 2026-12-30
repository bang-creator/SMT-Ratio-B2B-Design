import { initSmtWorkflows } from './workflows.js';
import { initThemeAndLang } from './shell/theme-lang.js';
import { initCasesToolbarFilter } from './features/cases/toolbar-filter.js';
import { mountSolvingOrb } from './features/analysing/solving-orb.js';
import { initAnalysingControllers } from './features/analysing/controller.js';
import { initVideoTimeline } from './features/video-timeline/controller.js';
import { initAgentPanelShell } from './features/agent/panel-shell.js';
import { initNotifications } from './features/administration/notifications.js';

const SMT_RATIO_APP = {
  productName: 'SMT Ratio',
  legacyName: 'AMS B2B',
  theme: 'dark',
  language: 'en',
  activeNav: 'home',
  modules: [
    'case-queue',
    'case-workbench',
    'negotiation',
    'output-hub',
    'ai-chat-activity',
    'analysis-rules-tft'
  ]
};

initThemeAndLang(SMT_RATIO_APP);
initNotifications();

const { getCaseRows, filterCaseTable } = initCasesToolbarFilter();

const detailView = document.querySelector('[data-view="case-detail"]');
const detailCaseIdEl = document.querySelector('[data-detail-case-id]');
const homeNavItem = document.querySelector('[data-nav-id="home"]');

const videoTimeline = initVideoTimeline({ detailView });

const {
  startCaseAnalysis,
  stopCaseAnalysis,
  skipCaseAnalysis,
  startStep2Analysis,
  stopStep2Analysis,
  skipStep2Analysis,
  startStep3Analysis,
  stopStep3Analysis,
  skipStep3Analysis,
} = initAnalysingControllers({ detailCaseIdEl, getCaseRows, videoTimeline });

const {
  syncVideoTabsThumb,
  setVideoPlaying,
  setActiveCamera,
  setVideoFullView,
  isVideoFullView,
  setScrubberValue,
  setTimelineFocusRange,
  setTimelineDraftMode,
  setTimelineContextMarkers,
  getVideoPlayheadState,
} = videoTimeline;

const {
  isAgentOpen,
  setAgentPanelOpen,
  syncAgentTriggers,
  syncAgentComposerState,
  consumeAgentAttachments,
  agentTitleEl,
  agentHistoryBtn,
  agentHistoryMenu,
  agentWelcome,
  agentMessages,
  agentScroll,
  agentInput,
  agentSendBtn,
} = initAgentPanelShell({ detailView });

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (isVideoFullView() && !document.querySelector('ds-dialog[open], ds-command-palette[open]')) {
    setVideoFullView(false);
    return;
  }
  if (workflowCtrl?.isStep1ReanalyseOpen?.() && !document.querySelector('ds-dialog[open], ds-command-palette[open]')) {
    workflowCtrl.closeStep1ReanalyseSheet?.();
    return;
  }
  if (workflowCtrl?.isAgentHistoryOpen?.()) {
    workflowCtrl.closeAgentHistoryMenu?.({ returnFocus: true });
    return;
  }
  if (isAgentOpen() && workflowCtrl?.isAgentStreaming?.()) {
    workflowCtrl.stopAgentStream?.();
    return;
  }
  if (isAgentOpen() && workflowCtrl?.dismissAgentQuestion?.()) {
    return;
  }
  if (isAgentOpen()) {
    setAgentPanelOpen(false);
  }
});

const workflowCtrl = initSmtWorkflows({
  filterCaseTable,
  syncVideoTabsThumb,
  setVideoPlaying,
  setActiveCamera,
  setVideoFullView,
  setScrubberValue,
  timing: videoTimeline.timing,
  setFrontTimeline: videoTimeline.setFrontTimeline,
  setVideoViewMode: videoTimeline.setVideoViewMode,
  getCameraStart: videoTimeline.getCameraStart,
  seekCamera: videoTimeline.seekCamera,
  startCaseAnalysis,
  stopCaseAnalysis,
  skipCaseAnalysis,
  startStep2Analysis,
  stopStep2Analysis,
  skipStep2Analysis,
  startStep3Analysis,
  stopStep3Analysis,
  skipStep3Analysis,
  setTimelineFocusRange,
  setTimelineDraftMode,
  setTimelineContextMarkers,
  getVideoPlayheadState,
  setAgentPanelOpen,
  syncAgentTriggers,
  agentTitleEl,
  agentHistoryBtn,
  agentHistoryMenu,
  agentWelcome,
  agentMessages,
  agentContextBarEl: document.querySelector('[data-agent-context-bar]'),
  agentContextLabelEl: document.querySelector('[data-agent-context-label]'),
  agentContextDismissBtn: document.querySelector('[data-action="detach-agent-context"]'),
  agentQuestionPopoverEl: document.querySelector('[data-agent-question-popover]'),
  agentCardDockEl: document.querySelector('[data-agent-card-dock]'),
  mountSolvingOrb,
  agentScroll,
  agentInput,
  agentSendBtn,
  agentJumpBottomBtn: document.querySelector('[data-agent-jump-bottom]'),
  syncAgentComposerState,
  consumeAgentAttachments,
  detailCaseIdEl,
});
window.SMT_WORKFLOW_CTRL = workflowCtrl;

const cmdPalette = document.getElementById('smt-command-palette');
const searchTrigger = document.querySelector('[data-ds-search-trigger]');
if (cmdPalette) {
  cmdPalette.items = [
    { value: 'home', label: 'Case analysis' },
    { value: 'video-understanding', label: 'Video Understanding' },
    { value: 'history', label: 'History' },
    { value: 'archived', label: 'Archived' },
    { value: 'rule-management', label: 'Ratio Config' },
    { value: 'settings', label: 'Settings' },
  ];
  cmdPalette.addEventListener('ds-open', () => searchTrigger?.setAttribute('aria-expanded', 'true'));
  cmdPalette.addEventListener('ds-close', () => searchTrigger?.setAttribute('aria-expanded', 'false'));
  cmdPalette.addEventListener('ds-select', (event) => {
    if (event.detail?.value) workflowCtrl.setActiveNavView(event.detail.value);
  });
  searchTrigger?.addEventListener('click', () => cmdPalette.show());
}

homeNavItem?.addEventListener('click', (event) => {
  event.preventDefault();
  workflowCtrl.setActiveNavView('home');
});
