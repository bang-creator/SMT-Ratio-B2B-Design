import { previewRecentChanges } from './data/recent-changes.js';
import { previewAccessChange } from './features/workbench/workspace-notice.js';
import { warnIfBusy } from './features/workbench/analysis-presence.js';
// SMT Ratio — Modular Workflow Engine Orchestrator
import { POLICY_DIRECTORY } from './data/constants.js';
import { createWorkflowContext } from './store.js';
import { registerNavigation } from './shell/navigation.js';
import { registerCaseQueue } from './features/cases/case-queue.js';
import { registerEvidenceTimeline } from './features/workbench/evidence-timeline.js';
import { registerFrameLightbox } from './features/workbench/frame-lightbox.js';
import { registerStepper } from './features/workbench/stepper.js';
import { registerCaseVersioning } from './features/workbench/case-versioning.js';
import { registerScenarioSim } from './features/workbench/scenario-sim.js';
import { registerStep1Reanalyse } from './features/workbench/step1-reanalyse.js';
import { registerStep1Scenarios } from './features/workbench/step1-scenarios.js';
import { registerStep2Editor } from './features/workbench/step2-editor.js';
import { registerStep2Evidence } from './features/workbench/step2-evidence.js';
import { registerStep3Kanban } from './features/workbench/step3-kanban.js';
import { registerStep3Negotiate } from './features/workbench/step3-negotiate.js';
import { registerStep4Export } from './features/workbench/step4-export.js';
import { registerFloatBarMorph } from './features/workbench/float-bar-morph.js';
import { registerFloatBar } from './features/workbench/float-bar.js';
import { registerAutoMode } from './features/workbench/auto-mode.js';
import { registerCreateCaseModal } from './features/modals/create-case-modal.js';
import { registerCaseDialogs } from './features/modals/case-dialogs.js';
import { registerAgentUi } from './features/agent/agent-ui.js';
import { registerAgentQpop } from './features/agent/agent-qpop.js';
import { registerAgentStream } from './features/agent/agent-stream.js';
import { registerAgentParsersCards } from './features/agent/agent-parsers-cards.js';
import { registerAgentCardApply } from './features/agent/agent-card-apply.js';
import { registerAgentController } from './features/agent/agent-controller.js';
import { registerGlobalViews } from './features/global-views/views.js';
import { registerRuleManagement } from './features/rules/rule-management.js';
import { registerAiQuality } from './features/rules/ai-quality.js';
import { registerAdministration } from './features/administration/accounts.js';
import { registerVideoUnderstanding } from './features/video-understanding.js';

export { POLICY_DIRECTORY };

export function initSmtWorkflows(bridge) {
  const ctx = createWorkflowContext(bridge);

  registerNavigation(ctx);
  registerCaseQueue(ctx);
  registerEvidenceTimeline(ctx);
  registerFrameLightbox(ctx);
  registerStepper(ctx);
  registerCaseVersioning(ctx);
  registerScenarioSim(ctx);
  registerStep1Reanalyse(ctx);
  registerStep1Scenarios(ctx);
  registerStep2Editor(ctx);
  registerStep2Evidence(ctx);
  registerStep3Kanban(ctx);
  registerStep3Negotiate(ctx);
  registerStep4Export(ctx);
  registerFloatBarMorph(ctx);
  registerFloatBar(ctx);
  registerAutoMode(ctx);
  registerCreateCaseModal(ctx);
  registerCaseDialogs(ctx);
  registerAgentUi(ctx);
  registerAgentQpop(ctx);
  registerAgentStream(ctx);
  registerAgentParsersCards(ctx);
  registerAgentCardApply(ctx);
  registerAgentController(ctx);
  registerGlobalViews(ctx);
  registerRuleManagement(ctx);
  registerAiQuality(ctx);
  registerAdministration(ctx);
  registerVideoUnderstanding(ctx);

  ctx.fn.renderCaseQueueRows();
  ctx.fn.wireCreateCaseModal();
  ctx.fn.wireCaseDialogs();
  ctx.fn.syncAgentWelcomePrompts(ctx.store.activeNav);

  // Review-only entry point for the simultaneous request, without a second user.
  const preview = new URLSearchParams(location.search).get('preview');
  if (preview === 'draft-switch' || preview === 'draft-switched') {
    requestAnimationFrame(() => ctx.fn.previewDraftSwitch(preview === 'draft-switched'));
  } else if (preview === 'recent-changes') {
    requestAnimationFrame(() => previewRecentChanges(ctx));
  } else if (preview === 'link-revoked') {
    requestAnimationFrame(() => {
      ctx.fn.openCaseWorkbench('CASE-2026-0145', false);
      ctx.fn.previewLinkRevoked(ctx.getCase());
    });
  } else if (['case-close', 'case-archive', 'case-delete', 'case-closed', 'case-archived', 'case-deleted'].includes(preview)) {
    requestAnimationFrame(() => {
      const action = preview.slice(5);
      ctx.fn.openCaseWorkbench(action.endsWith('d') ? 'CASE-2026-0143' : 'CASE-2026-0142', false);
      const c = ctx.getCase();
      if (action.endsWith('d')) {
        setTimeout(() => ctx.fn.previewCaseAction(c, action.slice(0, -1), 'Lan Pham'), 6000);
      } else {
        ctx.fn.requestCaseAction(c, action);
      }
    });
  } else if (['draft-delete', 'draft-deleted', 'draft-viewers'].includes(preview)) {
    requestAnimationFrame(() => {
      ctx.fn.openCaseWorkbench('CASE-2026-0142', false);
      const c = ctx.getCase();
      if (preview === 'draft-deleted') {
        ctx.fn.selectVersionNode(c, 'draft-2');
        setTimeout(() => {
          if (ctx.store.activeNav === 'case-detail' && ctx.getCase() === c) {
            ctx.fn.previewDraftDeleted(c, 'draft-2', 'Lan Pham');
          }
        }, 6000);
      } else {
        ctx.fn.openCaseHistoryDock();
        ctx.fn.requestDeleteDraftNode(c, preview === 'draft-viewers' ? 'draft-2' : 'draft-1');
      }
    });
  } else if (['access-revoked', 'account-disabled', 'account-deleted'].includes(preview)) {
    requestAnimationFrame(() => {
      ctx.fn.openCaseWorkbench('CASE-2026-0147', false);
      setTimeout(() => previewAccessChange(ctx, preview), 6000);
    });
  } else if (preview === 'analysis-busy') {
    requestAnimationFrame(() => {
      ctx.fn.openCaseWorkbench('CASE-2026-0147', false);
      ctx.fn.selectStep(2);
      warnIfBusy(ctx, ctx.getCase());
    });
  } else if (['video-understanding', 'vu-unreadable', 'vu-out-of-scope', 'vu-viewer', 'vu-stale', 'vu-analysis', 'vu-analysing', 'vu-negotiation', 'vu-conflict', 'vu-export', 'vu-confirmed'].includes(preview)) {
    requestAnimationFrame(() => ctx.fn.openVideoUnderstandingPreview(preview));
  }

  return {
    openCaseWorkbench: ctx.fn.openCaseWorkbench,
    selectStep: ctx.fn.selectStep,
    setActiveNavView: ctx.fn.setActiveNavView,
    closeStep1ReanalyseSheet: ctx.fn.closeStep1ReanalyseSheet,
    isStep1ReanalyseOpen: ctx.fn.isTimelineSpotlightOpen,
    closeAgentHistoryMenu: (...args) => ctx.state.closeAgentHistoryMenu(...args),
    isAgentHistoryOpen: () => Boolean(ctx.fn.agentHistoryMenuEl && !ctx.fn.agentHistoryMenuEl.hidden),
    stopAgentStream: ctx.fn.stopAgentStream,
    dismissAgentQuestion: ctx.fn.dismissAgentQuestion,
    isAgentStreaming: () => Boolean(ctx.state.activeAgentStream),
    getStore: () => ctx.store,
  };
}
