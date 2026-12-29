export const STAGE_META = {
  pending_analysis: { label: 'Queued', badge: 'default', step: 1 },
  analyzing: { label: 'Analysing', badge: 'blue', step: 1 },
  undetermined: { label: 'Needs input', badge: 'red', step: 1 },
  pending_chart: { label: 'Select scenario', badge: 'purple', step: 1 },
  pending_report: { label: 'Validate evidence', badge: 'cyan', step: 2 },
  negotiating: { label: 'Negotiating', badge: 'orange', step: 3 },
  agreed: { label: 'Settled', badge: 'green', step: 4 },
  closed: { label: 'Closed', badge: 'neutral', step: 4 },
};

export const ACTIVITY_CATEGORY_BADGES = {
  ANALYSIS: 'blue',
  REPORT: 'cyan',
  NEGO: 'orange',
  NOTIFY: 'green',
  CHAT: 'purple',
  OTHER: 'default',
};

export const POLICY_DIRECTORY = {
  'POL-2026-8801': { customerName: 'Minh Quan Nguyen', plate: '51K-892.41', vehicle: 'Hyundai Tucson 2024' },
  'POL-2026-7742': { customerName: 'Thu Ha Tran', plate: '30H-441.20', vehicle: 'Kia K5 GT-Line' },
  'POL-2026-9105': { customerName: 'Ji-hoon Park', plate: '12가 3456', vehicle: 'Genesis G80' },
  'POL-2026-6620': { customerName: 'Hoang Nam Le', plate: '43A-558.19', vehicle: 'Mazda CX-5' },
};

export const VERIFY_LABELS = {
  idle: 'Verify',
  pending: 'Verifying',
  verified: 'Verified',
  error: 'Not found',
};

export const SLOT_PRESETS = [
  { slot: 1, label: 'Front dashcam', name: 'cam01_front.mp4', durationSec: 24, sizeMb: 38 },
  { slot: 2, label: 'Rear camera', name: 'cam02_rear.mp4', durationSec: 18, sizeMb: 31 },
  { slot: 3, label: 'Counterparty cam', name: 'cam03_counterparty.mp4', durationSec: 13.5, sizeMb: 22 },
  { slot: 4, label: 'Intersection CCTV', name: 'cam04_cctv.mp4', durationSec: 30, sizeMb: 48 },
];

export const ARCHIVED_STAGE_OPTIONS = [
  ['all', 'All stages'],
  ['pending_analysis', 'Queued'],
  ['analyzing', 'Analysing'],
  ['undetermined', 'Needs input'],
  ['pending_chart', 'Select scenario'],
  ['pending_report', 'Confirm baseline'],
  ['negotiating', 'Negotiating'],
  ['agreed', 'Settled'],
  ['closed', 'Closed'],
];

export const PARTY_STATEMENT_ROLES = [
  { value: 'insured', label: 'Insured party' },
  { value: 'counterparty', label: 'Counterparty' },
  { value: 'other', label: 'Other involved party' },
  { value: 'adjuster', label: 'Adjuster' },
];

export const PARTY_STATEMENT_STATUS_META = {
  matched: { label: 'Matched', tone: 'green' },
  unmatched: { label: 'Unmatched', tone: 'yellow' },
  unknown: { label: 'Unknown', tone: 'default' },
};

export const DEFAULT_QUESTION_LIMIT = 6;
export const DEFAULT_CONFIDENCE_THRESHOLD = 40;
