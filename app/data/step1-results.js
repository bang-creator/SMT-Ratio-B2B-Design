// The prototype plays case-176.mp4 for the Front demo feed. The frame filenames
// use clip seconds, while links and the gallery use the synchronized timeline.
export const FRONT_DEMO = { durationSec: 14, impactSec: 9.75, previewSec: 8.5, holdSec: 9.5 };

const demoFact = (frontStartSec, shortName, description, confidence, clipTimes) => {
  const keyframes = clipTimes.map((time) => ({
    masterSec: Number((time + frontStartSec).toFixed(1)),
    imgSrc: `./assets/analysis/keyframes/front-${time}.jpg`,
  }));
  return {
    shortName, description, confidence,
    timeRange: {
      cam: 1, camLabel: 'Front',
      startMasterSec: keyframes[0].masterSec,
      endMasterSec: keyframes.at(-1).masterSec,
    },
    keyframes,
  };
};

export const createDemoStep1Result = (c, count = 3, frontStartSec = 2.6) => {
  const demo = c.videos?.some((v) => v.present && v.slot === 1 && !v.localFile);

  return {
    facts: !demo || c.id === 'CASE-2026-0143' ? [] : [
      demoFact(frontStartSec, 'Camera view', 'The dashcam faces the road ahead.', 96, [0, 1.5, 3]),
      demoFact(frontStartSec, 'Road layout', 'A narrow road curves to the left.', 89, [4, 5.5, 7]),
      demoFact(frontStartSec, 'Impact', 'A red car approaches just before the view blurs.', 94, [8.5, 9.4, 10]),
    ],
    clarifications: ['approach', 'movement', 'entry', 'speed', 'signal', 'markings', 'indicator', 'braking']
      .slice(0, count).map((id) => ({ id, answer: null })),
  };
};
