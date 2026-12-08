import '../../../smt-ratio-analysing.css';
import { story } from '../../../vanilla/stories/story-helpers.js';
import { mountAnalysing } from '../../../smt-ratio-analysing.js';

export default {
  title: 'SMT Ratio / Application / Analysing',
  parameters: { layout: 'fullscreen' },
};

const baseStory = story(
  'SMT Ratio / Application / Analysing / Default',
  `
    <div class="ds-tool-run-canvas">
      <div class="ds-tool-run" data-ds-tool-run></div>
    </div>
  `,
  { layout: 'fullscreen' }
);

export const Default = {
  ...baseStory,
  render: () => {
    const root = baseStory.render();
    mountAnalysing(root);
    return root;
  },
};
