import { ICON_CLOCK_SM } from '../../data/icons.js';
import { renderFactConfidenceHtml } from '../../shared/ui-patterns.js';
import { esc, formatSecMMSS } from '../../shared/formatters.js';

export const renderVideoFact = ({ shortName, description, confidence, timeRange, keyframes, comparison, sources }, index) => {
  const { camLabel, startMasterSec, endMasterSec } = timeRange;
  const range = `${esc(camLabel)} · ${formatSecMMSS(startMasterSec)}–${formatSecMMSS(endMasterSec)}`;
  return `
    <li class="ux-step1-fact ux-ev-item ux-fact-card ux-pattern-card-base">
      <div>
        <span class="ux-fact-source__title">${esc(shortName)}</span>
        <p class="ux-fact-source__text">${esc(description)}</p>
      </div>
      ${comparison ?? renderFactConfidenceHtml(confidence)}
      <button type="button" data-ux-fact-range="${index}" class="ux-ev-tag" aria-label="Seek to ${range}">${ICON_CLOCK_SM}<span class="ux-num">${range}</span></button>
      <div class="ux-step1-fact__frames">
        ${keyframes.map(({ masterSec, imgSrc }, frameIdx) => `
          <button type="button" class="ux-lb-cam-card" data-ux-fact-frame="${frameIdx}" data-fact-index="${index}"
            aria-label="View ${esc(shortName)} at ${formatSecMMSS(masterSec)}" aria-haspopup="dialog">
            <img class="ux-lb-cam-card__img" src="${esc(imgSrc)}" alt="" decoding="async">
          </button>
        `).join('')}
      </div>
      ${sources || ''}
    </li>
  `;
};

export const renderClarificationHtml = (c, disabled = c.isClosed) => {
  const { clarifications } = c.step1Result;
  const count = clarifications.filter((item) => item.answer == null).length;
  const prompt = count
    ? `${count} ${count === 1 ? 'detail needs' : 'details need'} clarification`
    : 'All details clarified';
  return `
      <ds-callout class="ux-callout" tone="${count ? 'warning' : 'success'}" title="${prompt}">
        <ds-button slot="action" variant="secondary" data-ux-clarify ${disabled ? 'disabled' : ''}>${count ? 'Clarify now' : 'Add context'}</ds-button>
      </ds-callout>
  `;
};

export const renderStep1FactsHtml = (c, scenarioCount) => {
  const { facts } = c.step1Result;
  return `
    <section data-ux-step1-facts aria-label="Facts">
      ${renderClarificationHtml(c)}
      <ds-tabs data-step1-tabs value="scenarios" label="Analysis results">
        <ds-tab slot="tab" value="scenarios">Matched accident cases <ds-badge pill tone="default">${scenarioCount}</ds-badge></ds-tab>
        <ds-tab slot="tab" value="facts">Facts <ds-badge pill tone="default">${facts.length}</ds-badge></ds-tab>
      </ds-tabs>
      <div id="ux-step1-fact-list" hidden>
        ${facts.length ? `<ul class="ux-ev-list">${facts.map(renderVideoFact).join('')}</ul>` : '<p class="ux-subtitle">No video facts available.</p>'}
      </div>
    </section>
  `;
};

export function bindClarification(ctx, c, panel) {
  const { clarifications } = c.step1Result;
  panel.querySelector('[data-ux-clarify]').addEventListener('click', () =>
    ctx.fn.openStep1ReanalyseSheet(c, clarifications.some(q => q.answer == null) ? 'clarify' : 'context'));
}

export const bindStep1Facts = (ctx, c) => {
  const panel = ctx.fn.step1ChartsEl.querySelector('[data-ux-step1-facts]');
  if (!panel) return;
  const { facts } = c.step1Result;
  panel.querySelector('[data-step1-tabs]').addEventListener('ds-change', e => {
    const viewingFacts = e.detail.value === 'facts';
    panel.querySelector('#ux-step1-fact-list').hidden = !viewingFacts;
    panel.nextElementSibling.hidden = viewingFacts;
  });
  bindClarification(ctx, c, panel);
  bindVideoFacts(ctx, panel, facts);
};

export const bindVideoFacts = (ctx, panel, facts) => {
  panel.querySelectorAll('[data-ux-fact-range]').forEach((button) => {
    button.addEventListener('click', () => {
      const { cam, startMasterSec } = facts[button.dataset.uxFactRange].timeRange;
      ctx.bridge.seekCamera(cam, startMasterSec);
    });
  });
  panel.querySelectorAll('[data-ux-fact-frame]').forEach((button) => {
    button.addEventListener('click', () => {
      ctx.fn.openFactFrames(facts[button.dataset.factIndex], Number(button.dataset.uxFactFrame));
    });
  });
};
