import { finishDemoEdit } from '../features/workbench/collaboration.js';
import { computeStep3FactsSignature } from '../shared/case-facts.js';
import { KNIA_CHART_CATALOG } from './knia-catalog.js';

// Session-only collaboration sample shared by the re-analysis dialog and Activity log.
export const peerActivity = [];

export function previewRecentChanges(ctx) {
  const c = ctx.getCase('CASE-2026-0147');
  c.step3AnalysedKey = computeStep3FactsSignature(c, KNIA_CHART_CATALOG.find(chart => chart.code === c.selectedChart));
  ctx.fn.ensureCaseVersioning(c);
  finishDemoEdit(c);
  ctx.fn.openCaseWorkbench(c.id, false);
  const draft = ctx.fn.getActiveVersionNode(c).node;
  const [driver, witness] = c.partyStatements;
  const record = (actor, time, verb, action, before, after) => {
    peerActivity.push({
      actor, time, verb, action, before, after, category: 'Analysis', target: c.id,
      draftId: draft.id, draftLabel: draft.label, step: 2,
    });
  };
  record('Minh Tran', '14:33', 'Deselected', 'Lateral sideswipe contact', 'Selected', 'Deselected');
  c.selectedFactMap['KNIA-252:e252-3'] = false;
  record('Lan Pham', '14:31', 'Renamed', 'Passenger statement', witness.title, 'Sun glare at the merge ramp');
  witness.title = peerActivity.at(-1).after;
  record('Minh Tran', '14:28', 'Renamed', 'Driver statement', driver.title, 'Lane change without warning');
  driver.title = peerActivity.at(-1).after;
  ctx.fn.selectStep(2);
  ctx.fn.requestStepForward(c, 3);
}
