import { esc, nowStamp } from './formatters.js';
import { ICON_FIELD_REPORT } from '../data/icons.js';

/** Validates a field report file object (prototype accepts any extension/size except deliberate error keywords). */
export const validateFieldReportFile = (file) => {
  if (!file || !file.name) {
    return { valid: true, fileType: 'pdf', error: '' };
  }
  const name = String(file.name).trim();
  const isDocx = /\.(docx|doc)$/i.test(name);
  const fileType = isDocx ? 'docx' : 'pdf';
  if (/(corrupt|unreadable|error)/i.test(name)) {
    return {
      valid: false,
      fileType,
      error: 'Unable to read text from this file. Retry or choose another report.',
    };
  }
  return {
    valid: true,
    fileType,
    error: '',
  };
};

/** Returns true when the case has a readable field report attached. */
export const caseHasReadableFieldReport = (c) =>
  Boolean(c?.fieldReport && c.fieldReport.status === 'ready' && c.fieldReport.fileName);

/** Returns true when the case's field report failed to upload or read. */
export const caseHasFieldReportError = (c) =>
  Boolean(c?.fieldReport && c.fieldReport.status === 'error');

/** Normalizes and returns structured field report excerpts when readable. */
export const getFieldReportExcerpts = (c) => {
  if (!caseHasReadableFieldReport(c)) return [];
  const raw = Array.isArray(c.fieldReport.excerpts) ? c.fieldReport.excerpts : [];
  return raw
    .map((item, idx) => ({
      id: String(item?.id || `fr-ex-${idx + 1}`),
      factId: item?.factId ? String(item.factId) : '',
      section: '',
      title: String(item?.title || '').trim(),
      text: String(item?.text || item?.statement || '').trim(),
      status: ['matched', 'unmatched', 'unknown'].includes(item?.status) ? item.status : 'unknown',
      evidenceNote: String(item?.evidenceNote || '').trim(),
    }))
    .filter((item) => item.title || item.text);
};

/** Builds realistic structured field report excerpts from an uploaded filename. */
export const buildDefaultExcerptsFromReport = (fileName, caseContext = {}) => {
  const cleanName = String(fileName || 'Field_Report.pdf').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const loc = String(caseContext.location || 'reported junction').trim();
  const id = String(caseContext.id || 'case');
  return [
    {
      id: `fr-${Date.now()}-1`,
      factId: '',
      section: '',
      title: 'Impact position & lane geometry',
      text: `Field report (${cleanName}) documents primary contact inside the main travel corridor at ${loc}.`,
      status: 'matched',
      evidenceNote: `Extracted from ${fileName} for ${id}.`,
    },
    {
      id: `fr-${Date.now()}-2`,
      factId: '',
      section: '',
      title: 'Signal phase & approach sequence',
      text: 'Officer notes record right-of-way transition and vehicle heading immediately prior to contact.',
      status: 'matched',
      evidenceNote: `Extracted from ${fileName}.`,
    },
    {
      id: `fr-${Date.now()}-3`,
      factId: '',
      section: '',
      title: 'Point of contact & damage pattern',
      text: 'Measured crush profile indicates lateral impact consistent with documented vehicle headings.',
      status: 'unknown',
      evidenceNote: 'Verify against synchronized camera feeds if available.',
    },
  ];
};

/** Stable signature for detecting field report changes. */
export const serializeFieldReport = (report) => {
  if (!report) return 'none';
  return `${String(report.fileName || '')}|${String(report.status || '')}|${Array.isArray(report.excerpts) ? report.excerpts.length : 0}`;
};

/** Converts readable field report excerpts to Step 1 context items. */
export const toFieldReportContextItems = (report) => {
  if (!report || report.status !== 'ready' || !report.fileName) return [];
  return (Array.isArray(report.excerpts) ? report.excerpts : [])
    .filter((ex) => ex?.title || ex?.text)
    .map((ex, idx) => ({
      id: `ctx-report-${ex.id || idx + 1}`,
      kind: 'report',
      mode: 'none',
      label: `Field report · ${ex.title || ex.section || `Excerpt ${idx + 1}`}`,
      text: ex.text || ex.title || '',
    }));
};

/** Keeps case.step1Contexts synchronized with the active field report (never reference statements). */
export const syncCaseFieldReportContexts = (c) => {
  if (!c) return [];
  const preserved = (Array.isArray(c.step1Contexts) ? c.step1Contexts : [])
    .filter((x) => x.kind !== 'report' && x.kind !== 'statement');
  c.step1Contexts = [...preserved, ...toFieldReportContextItems(c.fieldReport)];
  return c.step1Contexts;
};

/** Formats compact report file metadata line (omits upload timestamp by default). */
export const formatFieldReportMeta = (report, { includeTime = false } = {}) => {
  if (!report) return '';
  const typeLabel = String(report.fileType || (/\.(pdf)$/i.test(report.fileName || '') ? 'pdf' : 'docx')).toUpperCase();
  const sizeKb = Number(report.sizeKb || 0);
  const sizeText = sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : (sizeKb > 0 ? `${Math.round(sizeKb)} KB` : '');
  const parts = [typeLabel, sizeText, includeTime ? (report.uploadedAt || '') : ''].filter(Boolean);
  return parts.join(' · ');
};

/** Renders the body HTML for previewing the original field report document. */
export const renderFieldReportPreviewHtml = (report) => {
  if (!report || !report.fileName) {
    return '<p class="ux-subtitle">No field report file attached.</p>';
  }
  const isError = report.status === 'error';
  const badgeTone = isError ? 'red' : (report.status === 'reading' ? 'blue' : 'green');
  const badgeText = isError ? 'Read failed' : (report.status === 'reading' ? 'Reading' : 'Readable');
  const mediaUrl = String(report.objectUrl || report.previewUrl || '').trim();
  const isPdf = /\.pdf$/i.test(report.fileName) || report.fileType === 'pdf';
  return `
    <div class="ux-report-preview">
      <div class="ux-report-preview__head">
        <div class="ux-report-preview__title-wrap">
          <span class="ux-report-preview__icon" aria-hidden="true">${ICON_FIELD_REPORT}</span>
          <div>
            <div class="ux-report-preview__name">${esc(report.fileName)}</div>
            <div class="ux-report-preview__meta ux-num">${esc(formatFieldReportMeta(report) || nowStamp())}</div>
          </div>
        </div>
        <ds-badge pill tone="${badgeTone}">${badgeText}</ds-badge>
      </div>
      ${isError ? `
        <ds-callout tone="danger" title="Could not read document">
          ${esc(report.errorMessage || 'File content could not be extracted. Upload a readable PDF or DOCX file.')}
        </ds-callout>
      ` : (mediaUrl && isPdf ? `
        <iframe class="ux-report-preview__frame" src="${esc(mediaUrl)}" title="${esc(report.fileName)}"></iframe>
      ` : `
        <div class="ux-empty-card">
          <div class="ds-platform-empty">
            <div class="ds-platform-empty__icon" aria-hidden="true">${ICON_FIELD_REPORT}</div>
            <strong>${esc(report.fileName)}</strong>
            <p>Original document preview appears here when the source file is loaded.</p>
          </div>
        </div>
      `)}
    </div>
  `;
};
