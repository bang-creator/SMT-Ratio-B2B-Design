// Illustrative distribution for the prototype. Keep the same sample size while previewing edits.
const frequencies = [6, 11, 1, 3, 1, 7, 6, 4, 4, 1, 1, 2, 1, 4, 1, 1, 0, 0, 1];
const sample = frequencies.flatMap((count, questions) => Array(count).fill(questions));
const total = sample.reduce((sum, n) => sum + n, 0);

export const distributionHtml = `
  <section class="ux-question-chart" aria-label="Questions per case distribution">
    <div class="ux-question-chart__head">
      <span>Questions per case distribution</span>
      <ds-badge tone="warning" pill data-over-limit></ds-badge>
      <div class="ux-question-limit">
        <label for="question-limit">Max questions / case</label>
        <ds-input id="question-limit" aria-label="Max questions per case" type="number" stepper step="1" min="0" max="25"></ds-input>
      </div>
    </div>
    <div class="ux-question-chart__plot" role="img"></div>
    <div class="ux-question-chart__legend">
      <span>Within limit</span><span>Over limit</span>
      <ds-button variant="ghost" data-limit-cancel hidden>Cancel</ds-button>
      <ds-button variant="primary" data-limit-save hidden>Save</ds-button>
    </div>
  </section>`;

export function updateDistribution(plot, mean, limit) {
  const counts = Array(Math.max(19, limit + 2)).fill(0);
  let previous = 0;
  let cumulative = 0;
  for (const n of sample) {
    cumulative += n * mean * sample.length / total;
    const bucket = Math.round(cumulative) - previous;
    previous = Math.round(cumulative);
    while (counts.length <= bucket) counts.push(0);
    counts[bucket]++;
  }
  const over = counts.slice(limit + 1).reduce((sum, n) => sum + n, 0);
  const badge = plot.parentElement.querySelector('[data-over-limit]');
  badge.textContent = `${over} / ${sample.length} cases over limit (${Math.round(over * 100 / sample.length)}%)`;
  badge.tone = over ? 'warning' : 'default';
  if (plot.childElementCount !== counts.length) {
    plot.innerHTML = counts.map((_, i) => `
      <div class="ux-question-bin"><span></span><i></i><span>${i}</span></div>`).join('');
  }
  const legend = plot.nextElementSibling;
  legend.children[0].textContent = `Within limit (≤ ${limit})`;
  legend.children[1].textContent = `Over limit (> ${limit})`;
  const peak = Math.max(12, ...counts);
  plot.setAttribute('aria-label', counts.map((n, i) => `${i} questions, ${n} cases`).join('. '));
  counts.forEach((n, i) => {
    const bin = plot.children[i];
    bin.toggleAttribute('data-over', i > limit);
    bin.toggleAttribute('data-limit', i === limit);
    bin.firstElementChild.textContent = n || '';
    bin.style.setProperty('--height', (n / peak * 100) + '%');
    bin.title = `${i} question${i === 1 ? '' : 's'} · ${n} case${n === 1 ? '' : 's'}`;
  });
}
