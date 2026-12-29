// SMT Fact Record 1.0 · fact-items.json. Keep the item IDs shared with Ratio Config.
export const groups = ['Place', 'Subjects', 'Behaviour', 'Relationships'];
export const factTypes = [
  ['1-1', 'Road structure', 'VLM'],
  ['1-2', 'Lanes and road markings', 'CV VLM'],
  ['1-3', 'Signals and signs', 'CV VLM'],
  ['1-4', 'Light, weather, surface', 'VLM'],
  ['1-5', 'View and surrounding traffic', 'CV VLM'],
  ['2-1', 'Type and size', 'VLM'],
  ['2-2', 'Count and changes', 'CV'],
  ['3-1', 'Movement type', 'CV VLM'],
  ['3-2', 'Position', 'CV VLM'],
  ['3-3', 'Speed change', 'CV'],
  ['3-4', 'Signalling and state', 'CV VLM'],
  ['4-1', 'Approach direction', 'CV VLM'],
  ['4-2', 'Gap change', 'CV'],
  ['4-3', 'Visibility', 'CV'],
  ['4-4', 'Contact', 'CV VLM'],
].map(([id, title, methods]) => ({ id, title, methods, group: groups[Number(id[0]) - 1] }));
