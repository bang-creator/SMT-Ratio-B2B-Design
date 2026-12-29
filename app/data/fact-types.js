// Product standard section 1.1. IDs are stable across sources and edits.
export const groups = ['Location', 'Participants', 'Actions', 'Relationships'];
export const factTypes = [
  ['1-1', 'Road layout', 1, 'VLM'],
  ['1-2', 'Lanes & markings', 0, 'CV VLM'],
  ['1-3', 'Signs & signals', 3, 'CV VLM'],
  ['1-4', 'Road conditions', 4, 'VLM'],
  ['1-5', 'Visibility & traffic', 5, 'CV VLM'],
  ['2-1', 'Participant type', 6, 'VLM'],
  ['2-2', 'Participant count', 7, 'CV'],
  ['3-1', 'Movement', 8, 'CV VLM'],
  ['3-2', 'Road position', 9, 'CV VLM'],
  ['3-3', 'Speed change', 10, 'CV'],
  ['3-4', 'Signalling & status', 11, 'CV VLM'],
  ['4-1', 'Approach direction', 2, 'CV VLM'],
  ['4-2', 'Distance change', 12, 'CV'],
  ['4-3', 'First visibility', 13, 'CV'],
  ['4-4', 'Contact', 14, 'CV VLM'],
].map(([id, title, index, methods]) => ({ id, title, index, methods, group: groups[Number(id[0]) - 1] }));
