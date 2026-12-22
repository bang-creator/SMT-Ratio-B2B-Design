import {
  PARTY_STATEMENT_ROLES,
  PARTY_STATEMENT_STATUS_META,
  SLOT_PRESETS,
} from '../data/constants.js';
import { esc } from './formatters.js';

const ROLE_LABELS = new Map(PARTY_STATEMENT_ROLES.map((r) => [r.value, r.label]));

export const getPartyRoleLabel = (role) => ROLE_LABELS.get(role) || ROLE_LABELS.get('insured') || 'Insured party';

export const getStatementStatusMeta = (status) =>
  PARTY_STATEMENT_STATUS_META[status] || PARTY_STATEMENT_STATUS_META.unknown;

export const normalizePartyStatements = (list = []) => (
  (Array.isArray(list) ? list : [])
    .map((item, idx) => ({
      id: String(item?.id || `stmt-${idx + 1}`),
      party: ROLE_LABELS.has(item?.party) ? item.party : 'insured',
      title: String(item?.title || '').trim(),
      statement: String(item?.statement || '').trim(),
      status: ['matched', 'unmatched', 'unknown'].includes(item?.status) ? item.status : 'unknown',
      evidenceNote: String(item?.evidenceNote || '').trim(),
      signature: String(item?.signature || ''),
      factId: item?.factId ? String(item.factId) : '',
    }))
    .filter((item) => item.title || item.statement)
);

export const statementSignature = (item) =>
  `${item?.party || 'insured'}|${String(item?.title || '').trim()}|${String(item?.statement || '').trim()}`;

export const toStatementContextItems = (list = []) =>
  normalizePartyStatements(list).map((s) => ({
    id: `ctx-${s.id}`,
    kind: 'statement',
    mode: 'none',
    label: `${getPartyRoleLabel(s.party)} · ${s.title}`,
    text: s.statement,
  }));

export const syncCaseStatementContexts = (c, list = []) => {
  if (!c) return [];
  const preserved = (Array.isArray(c.step1Contexts) ? c.step1Contexts : []).filter((x) => x.kind !== 'statement');
  c.step1Contexts = [...preserved, ...toStatementContextItems(list)];
  return c.step1Contexts;
};

export const serializePartyStatements = (list = []) =>
  JSON.stringify(
    normalizePartyStatements(list).map((item) => ({
      party: item.party,
      title: item.title,
      statement: item.statement,
    }))
  );

export const evaluateStatementAgainstCase = (stmt, c) => {
  const sig = statementSignature(stmt);
  if (stmt?.signature && stmt.signature === sig && stmt.evidenceNote) {
    return { ...stmt, signature: sig };
  }
  const text = `${stmt?.title || ''} ${stmt?.statement || ''}`.toLowerCase();
  const hasAnyVideo = Array.isArray(c?.videos) && c.videos.some((v) => v.present);
  if (!hasAnyVideo) {
    return {
      ...stmt,
      signature: sig,
      status: stmt?.status === 'unmatched' || stmt?.status === 'matched' ? stmt.status : 'unknown',
      evidenceNote: 'No video attached — cross-checked against other party statements.',
    };
  }
  const hasCctv = (c?.videos || []).some((v) => Number(v.slot) === 4 && v.present);
  const hasOpponentCam = (c?.videos || []).some((v) => Number(v.slot) === 3 && v.present);
  const conflictKeywords = /(slow|stopped|stationar|blinker|signal was green|yielded|inside lane|braked early|never crossed)/i;
  const unknownKeywords = /(blind spot|gaze|distract|phone|weather|cab|internal|pedal|horn|obscur|unseen)/i;
  const matchKeywords = /(green|red|cut[- ]in|no blinker|no turn signal|encroach|impact|speed|merge|turn)/i;

  if (conflictKeywords.test(text) && (stmt?.party === 'counterparty' || /counterparty/i.test(text))) {
    return {
      ...stmt,
      signature: sig,
      status: 'unmatched',
      evidenceNote: 'Synchronized dashcam & trajectory frames contradict this statement. Video observation takes precedence.',
    };
  }
  if (unknownKeywords.test(text) || (!hasCctv && !hasOpponentCam && stmt?.party === 'other')) {
    return {
      ...stmt,
      signature: sig,
      status: 'unknown',
      evidenceNote: 'Current camera feeds lack clear visibility to confirm or refute this statement.',
    };
  }
  if (matchKeywords.test(text)) {
    return {
      ...stmt,
      signature: sig,
      status: 'matched',
      evidenceNote: 'Corroborated by synchronized camera frames and kinematic timeline markers.',
    };
  }
  return {
    ...stmt,
    signature: sig,
    status: 'unknown',
    evidenceNote: 'Insufficient direct visual evidence in synchronized clips; retained for adjuster review.',
  };
};

export const normalizeCaseVideosFromRows = (rows = [], prevVideos = []) => {
  const prevBySlot = new Map((Array.isArray(prevVideos) ? prevVideos : []).map((v) => [Number(v.slot), v]));
  const rowBySlot = new Map();
  (Array.isArray(rows) ? rows : []).forEach((row) => {
    const slotNum = Number(row?.slot);
    if (slotNum >= 1 && slotNum <= 4 && !rowBySlot.has(slotNum)) {
      rowBySlot.set(slotNum, row);
    }
  });
  return SLOT_PRESETS.map((preset) => {
    const row = rowBySlot.get(preset.slot);
    const oldVid = prevBySlot.get(preset.slot) || {};
    const file = row?.file || null;
    const hasFile = Boolean(file);
    return {
      ...oldVid,
      slot: preset.slot,
      label: preset.label,
      localFile: file?.localFile || (hasFile ? oldVid.localFile : undefined),
      name: hasFile ? (file.name || preset.name) : 'Empty slot',
      durationSec: hasFile ? (Number(file.durationSec) || preset.durationSec) : preset.durationSec,
      sizeMb: hasFile ? (Number(file.sizeMb) || preset.sizeMb || 0) : 0,
      present: hasFile,
    };
  });
};

export const renderPartyStatementReadonlyHtml = (stmt) => {
  const roleLabel = getPartyRoleLabel(stmt?.party);
  return `
    <div class="ux-s4-info-stmt-card" data-status="${esc(stmt?.status || 'unknown')}">
      <div class="ux-s4-info-stmt-card__head">
        <div class="ux-s4-info-stmt-card__title-wrap">
          <strong class="ux-s4-info-stmt-card__title">${esc(stmt?.title || 'Party statement')}</strong>
        </div>
        <ds-badge pill tone="default">${esc(roleLabel)}</ds-badge>
      </div>
      <p class="ux-s4-info-stmt-card__body">${esc(stmt?.statement || 'No statement details provided.')}</p>
    </div>
  `;
};

/** Renders separated optional reference statement cards (never selectable as primary evidence). */
export const renderReferenceStatementsListHtml = (
  statements = [],
  { emptyText = 'No party statements recorded.', showEditBtn = false, readOnly = false } = {},
) => {
  const list = normalizePartyStatements(statements);
  if (list.length === 0) {
    return `<p class="ux-stmt-empty">${esc(emptyText)}</p>`;
  }
  return `
    <div class="ux-ref-stmt-list">
      ${list.map((stmt) => `
        <div class="ux-ref-stmt-card" data-ux-ref-stmt-id="${esc(stmt.id)}" data-party="${esc(stmt.party || 'insured')}">
          <div class="ux-ref-stmt-card__head">
            <div class="ux-ref-stmt-card__lead">
              <ds-badge pill tone="default">${esc(getPartyRoleLabel(stmt.party))}</ds-badge>
              <span class="ux-ref-stmt-card__title">${esc(stmt.title || 'Party statement')}</span>
            </div>
            ${showEditBtn && !readOnly ? `<ds-button variant="secondary" data-ux-ref-stmt-edit="${esc(stmt.id)}">Edit</ds-button>` : ''}
          </div>
          <p class="ux-ref-stmt-card__body">${esc(stmt.statement || '')}</p>
        </div>
      `).join('')}
    </div>
  `;
};
