/**
 * Shared PDF template for HR / compliance reports.
 *
 * Design follows the Monthly Activity report (green #139639 + blue #267FBA, Arial)
 * and is rendered with Puppeteer through the shared launch options and semaphore.
 * Presentation only: callers decide which rows are printed.
 */
import * as puppeteer from 'puppeteer';
import { pdfSemaphore, puppeteerLaunchOptions } from '../common/puppeteer-pool';
import { REPORT_LOGO_DATA_URI } from '../assets/report-logo';

export type ReportTone = 'green' | 'red' | 'amber' | 'grey';

export type ReportColumnType =
  | 'text'
  | 'number'
  | 'date'
  | 'datetime'
  | 'status'
  | 'chips';

export interface ReportColumn {
  key: string;
  label: string;
  /** CSS width, e.g. '18%' or '90px'. Columns without a width share the remaining space. */
  width?: string;
  align?: 'left' | 'center' | 'right';
  type?: ReportColumnType;
}

export interface ReportSummaryItem {
  label: string;
  value: string | number;
  tone?: ReportTone;
}

export interface ReportDetail {
  label: string;
  value: string;
}

/** A cell that should be drawn as a pill with an explicit tone. */
export interface ReportPill {
  pill: string;
  tone?: ReportTone;
}

export interface ReportPdfOptions {
  title: string;
  subtitle?: string;
  description?: string;
  generatedAt?: Date;
  generatedBy?: string;
  /** Number shown as "Records: N" in the sub-header. Omit to hide. */
  recordCount?: number;
  summary?: ReportSummaryItem[];
  /** Optional label / value block shown above the table. */
  details?: ReportDetail[];
  detailsTitle?: string;
  tableTitle?: string;
  columns: ReportColumn[];
  rows: Array<Record<string, unknown>>;
  emptyMessage?: string;
  orientation?: 'landscape' | 'portrait';
  notes?: string[];
  /** Adds an empty "Reviewed by / Signature / Date" block at the end. */
  signatureBlock?: boolean;
}

const LONDON_TZ = 'Europe/London';
export const DEFAULT_EMPTY_MESSAGE = 'No records found for this report.';

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function londonParts(d: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: LONDON_TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  return {
    dd: get('day'),
    mm: get('month'),
    yyyy: get('year'),
    hh: get('hour'),
    mi: get('minute'),
  };
}

/** DD/MM/YYYY HH:mm in Europe/London. */
export function formatLondonDateTime(d: Date): string {
  const p = londonParts(d);
  return `${p.dd}/${p.mm}/${p.yyyy} ${p.hh}:${p.mi}`;
}

const ISO_DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATE_PREFIX = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)?(Z|[+-]\d{2}(?::?\d{2})?)?$/;

function toDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'string') {
    const s = value.trim();
    if (!ISO_DATE_PREFIX.test(s)) return null;
    // Plain "YYYY-MM-DD HH:mm:ss" (no zone) is parsed as server-local time by JS,
    // which matches how the database driver stored it.
    const d = new Date(s.includes(' ') && !/[zZ+]/.test(s.slice(10)) ? s.replace(' ', 'T') : s);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/** DD/MM/YYYY. Date-only strings are reformatted without any timezone shift. */
export function formatDateGB(value: unknown): string {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'string') {
    const m = ISO_DATE_ONLY.exec(value.trim());
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  }
  const d = toDate(value);
  if (!d) return String(value);
  const p = londonParts(d);
  return `${p.dd}/${p.mm}/${p.yyyy}`;
}

/** DD/MM/YYYY HH:mm in Europe/London. */
export function formatDateTimeGB(value: unknown): string {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'string') {
    const m = ISO_DATE_ONLY.exec(value.trim());
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  }
  const d = toDate(value);
  if (!d) return String(value);
  return formatLondonDateTime(d);
}

/** Maps free-text statuses to a pill colour. Text is always shown with the colour. */
export function statusTone(text: string): ReportTone {
  const t = text.toLowerCase().replace(/[_-]+/g, ' ').trim();
  if (!t || t === '-') return 'grey';
  if (/(non compliant|noncompliant|overdue|expired|failed|fail\b|leaver|left\b|inactive|rejected|terminated|declined)/.test(t)) {
    return 'red';
  }
  if (/(due soon|expiring|pending|in progress|awaiting|warning|probation|suspended)/.test(t)) {
    return 'amber';
  }
  if (/(compliant|complete|completed|active|submitted|valid|approved|passed|\bok\b|verified|yes)/.test(t)) {
    return 'green';
  }
  return 'grey';
}

function pill(text: string, tone: ReportTone): string {
  return `<span class="pill pill-${tone}">${escapeHtml(text)}</span>`;
}

function isReportPill(v: unknown): v is ReportPill {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && 'pill' in (v as object);
}

function renderCell(col: ReportColumn, raw: unknown): string {
  if (isReportPill(raw)) {
    return pill(raw.pill, raw.tone || statusTone(raw.pill));
  }
  const type = col.type || 'text';
  if (type === 'chips') {
    const items = Array.isArray(raw) ? raw.map((x) => String(x)).filter(Boolean) : [];
    if (items.length === 0) return '<span class="muted">-</span>';
    return `<div class="chips">${items.map((c) => `<span class="chip">${escapeHtml(c)}</span>`).join('')}</div>`;
  }
  if (raw === null || raw === undefined || raw === '') return '<span class="muted">-</span>';
  if (type === 'date' || type === 'datetime') {
    const text = type === 'date' ? formatDateGB(raw) : formatDateTimeGB(raw);
    if (/^never$/i.test(text)) return pill(text, 'grey');
    return escapeHtml(text);
  }
  if (type === 'status') {
    const text = String(raw).replace(/_/g, ' ');
    return pill(text, statusTone(text));
  }
  return escapeHtml(String(raw));
}

const TONE_COLOURS: Record<ReportTone, { bg: string; fg: string; border: string }> = {
  green: { bg: '#E8F6EC', fg: '#0e7a2d', border: '#139639' },
  red: { bg: '#FDECEC', fg: '#B71C1C', border: '#E57373' },
  amber: { bg: '#FFF4E0', fg: '#8A5300', border: '#F0B14A' },
  grey: { bg: '#F1F3F4', fg: '#455A64', border: '#B0BEC5' },
};

function toneCss(): string {
  return (Object.keys(TONE_COLOURS) as ReportTone[])
    .map((t) => {
      const c = TONE_COLOURS[t];
      return `
        .pill-${t} { background: ${c.bg}; color: ${c.fg}; border: 1px solid ${c.border}; }
        .box-${t} { background: ${c.bg}; border: 1px solid ${c.border}; }
        .box-${t} .box-value { color: ${c.fg}; }`;
    })
    .join('\n');
}

function buildBodyHtml(opts: ReportPdfOptions, generatedAt: Date): string {
  const columns = opts.columns;
  const rows = opts.rows || [];

  const metaBits: string[] = [`<span><strong>Generated:</strong> ${escapeHtml(formatLondonDateTime(generatedAt))}</span>`];
  if (opts.generatedBy) {
    metaBits.push(`<span><strong>Generated by:</strong> ${escapeHtml(opts.generatedBy)}</span>`);
  }
  if (typeof opts.recordCount === 'number') {
    metaBits.push(`<span><strong>Records:</strong> ${opts.recordCount}</span>`);
  }

  const subtitle = opts.subtitle ? `<div class="subtitle">${escapeHtml(opts.subtitle)}</div>` : '';

  const summary =
    opts.summary && opts.summary.length > 0
      ? `<div class="summary">${opts.summary
          .map(
            (s) => `
        <div class="box box-${s.tone || 'grey'}">
          <div class="box-value${String(s.value).length > 9 ? ' box-value-long' : ''}">${escapeHtml(s.value)}</div>
          <div class="box-label">${escapeHtml(s.label)}</div>
        </div>`,
          )
          .join('')}</div>`
      : '';

  const details =
    opts.details && opts.details.length > 0
      ? `${opts.detailsTitle ? `<div class="section-title">${escapeHtml(opts.detailsTitle)}</div>` : ''}
        <table class="details">
          <tbody>${opts.details
            .map(
              (d) =>
                `<tr><th>${escapeHtml(d.label)}</th><td>${escapeHtml(d.value === '' ? '-' : d.value)}</td></tr>`,
            )
            .join('')}</tbody>
        </table>`
      : '';

  let table: string;
  if (rows.length === 0) {
    table = `${opts.tableTitle ? `<div class="section-title">${escapeHtml(opts.tableTitle)}</div>` : ''}
      <div class="empty">${escapeHtml(opts.emptyMessage || DEFAULT_EMPTY_MESSAGE)}</div>`;
  } else {
    const colgroup = columns.map((c) => `<col${c.width ? ` style="width:${escapeHtml(c.width)}"` : ''}>`).join('');
    const thead = columns
      .map((c) => `<th style="text-align:${c.align || 'left'}">${escapeHtml(c.label)}</th>`)
      .join('');
    const tbody = rows
      .map(
        (row) =>
          `<tr>${columns
            .map((c) => `<td style="text-align:${c.align || 'left'}">${renderCell(c, row[c.key])}</td>`)
            .join('')}</tr>`,
      )
      .join('');
    table = `${opts.tableTitle ? `<div class="section-title">${escapeHtml(opts.tableTitle)}</div>` : ''}
      <table class="data">
        <colgroup>${colgroup}</colgroup>
        <thead><tr>${thead}</tr></thead>
        <tbody>${tbody}</tbody>
      </table>`;
  }

  const notes =
    opts.notes && opts.notes.length > 0
      ? `<div class="notes">${opts.notes.map((n) => `<p>${escapeHtml(n)}</p>`).join('')}</div>`
      : '';

  const signature = opts.signatureBlock
    ? `<div class="signature">
        <div class="sig-box"><div class="sig-line"></div><div class="sig-label">Reviewed by</div></div>
        <div class="sig-box"><div class="sig-line"></div><div class="sig-label">Signature</div></div>
        <div class="sig-box sig-small"><div class="sig-line"></div><div class="sig-label">Date</div></div>
      </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<title>${escapeHtml(opts.title)}</title>
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: Arial, 'Segoe UI', Helvetica, sans-serif;
    font-size: 9.5pt;
    color: #1b1b1b;
    line-height: 1.35;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .meta { display: flex; flex-wrap: wrap; gap: 4px 22px; font-size: 9pt; color: #555; margin: 0 0 8px 0; }
  .subtitle { color: #267FBA; font-weight: 700; font-size: 12pt; margin: 0 0 6px 0; }
  .summary { display: flex; flex-wrap: wrap; gap: 10px; margin: 10px 0 14px 0; }
  .box { flex: 1 1 21%; border-radius: 8px; padding: 10px 12px; text-align: center; page-break-inside: avoid; }
  .box-value { font-size: 20pt; font-weight: 700; line-height: 1.1; }
  .box-value-long { font-size: 12pt; padding: 6px 0; }
  .box-label { font-size: 8.5pt; color: #444; margin-top: 3px; }
  .section-title {
    font-weight: bold; font-size: 11pt; margin: 14px 0 8px 0; padding: 7px 10px;
    background: #E8F6EC; color: #0e7a2d; border-left: 4px solid #139639;
  }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  table.data { margin: 6px 0 4px 0; font-size: 9pt; }
  table.data thead { display: table-header-group; }
  table.data tr, table.details tr { page-break-inside: avoid; break-inside: avoid; }
  table.data th, table.data td {
    border: 1px solid #C5D9CE; padding: 6px 8px; vertical-align: top;
    overflow-wrap: anywhere; word-break: break-word;
  }
  table.data th { background: #139639; color: #fff; font-weight: bold; }
  table.data tbody tr:nth-child(even) { background: #F4FBF6; }
  table.details { margin: 4px 0 8px 0; font-size: 9.5pt; }
  table.details th, table.details td { border: 1px solid #C5D9CE; padding: 6px 10px; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
  table.details th { width: 28%; background: #E8F6EC; color: #0e7a2d; }
  .pill { display: inline-block; padding: 2px 9px; border-radius: 999px; font-size: 8pt; font-weight: 700; white-space: nowrap; }
  .chips { display: flex; flex-wrap: wrap; gap: 4px; }
  .chip {
    display: inline-block; padding: 1px 8px; border-radius: 999px; font-size: 8pt; font-weight: 700;
    background: #FDECEC; color: #B71C1C; border: 1px solid #E57373; white-space: nowrap;
  }
  .muted { color: #8a8a8a; }
  .empty {
    margin: 24px 0; padding: 36px 16px; text-align: center; font-size: 12pt; color: #555;
    border: 1px dashed #B0BEC5; border-radius: 8px; background: #FAFAFA;
  }
  .notes { margin-top: 12px; font-size: 8.5pt; color: #555; }
  .notes p { margin: 3px 0; }
  .signature { display: flex; gap: 24px; margin-top: 36px; page-break-inside: avoid; }
  .sig-box { flex: 1 1 0; }
  .sig-small { flex: 0 0 22%; }
  .sig-line { border-bottom: 1px solid #333; height: 30px; }
  .sig-label { font-size: 8.5pt; color: #555; margin-top: 4px; }
  ${toneCss()}
</style>
</head>
<body>
  <div class="meta">${metaBits.join('')}</div>
  ${subtitle}
  ${summary}
  ${details}
  ${table}
  ${notes}
  ${signature}
</body>
</html>`;
}

function buildHeaderTemplate(opts: ReportPdfOptions): string {
  const desc = opts.description
    ? `<div style="font-size:10.5px;color:#555;margin-top:3px;">${escapeHtml(opts.description)}</div>`
    : '';
  return `<div style="width:100%;padding:0 14mm;font-family:Arial,'Segoe UI',sans-serif;-webkit-print-color-adjust:exact;">
    <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:6px;border-bottom:3px solid #139639;box-shadow:0 3px 0 #267FBA;">
      <div style="display:flex;align-items:center;">
        <img src="${REPORT_LOGO_DATA_URI}" style="width:48px;height:45px;object-fit:contain;margin-right:10px;" />
        <div style="font-size:20px;font-weight:700;color:#139639;letter-spacing:0.3px;">LETS CARE ALL</div>
      </div>
      <div style="text-align:right;max-width:60%;">
        <div style="font-size:16px;font-weight:700;color:#267FBA;">${escapeHtml(opts.title)}</div>
        ${desc}
      </div>
    </div>
  </div>`;
}

function buildFooterTemplate(): string {
  return `<div style="width:100%;padding:0 14mm;font-family:Arial,'Segoe UI',sans-serif;font-size:10.5px;color:#777;display:flex;justify-content:space-between;">
    <span>Lets Care All &ndash; HR &amp; Compliance Portal &middot; Confidential</span>
    <span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
  </div>`;
}

/**
 * Renders a report to PDF. Uses the shared Puppeteer launch options and concurrency
 * limit; the browser is always closed.
 */
export async function renderReportPdf(opts: ReportPdfOptions): Promise<Buffer> {
  const generatedAt = opts.generatedAt || new Date();
  const html = buildBodyHtml(opts, generatedAt);
  const landscape = (opts.orientation || 'portrait') === 'landscape';

  return pdfSemaphore.run(async () => {
    const browser = await puppeteer.launch(puppeteerLaunchOptions());
    try {
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'load' });
      const pdf = await page.pdf({
        format: 'A4',
        landscape,
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: buildHeaderTemplate(opts),
        footerTemplate: buildFooterTemplate(),
        margin: { top: '32mm', right: '14mm', bottom: '16mm', left: '14mm' },
      });
      return Buffer.from(pdf);
    } finally {
      await browser.close();
    }
  });
}

/** Display name for "Generated by": staff profile name, falling back to the account email. */
export async function lookupGeneratedBy(
  dataSource: { query: (sql: string, params?: unknown[]) => Promise<any[]> },
  userId?: string | null,
): Promise<string | undefined> {
  if (!userId) return undefined;
  try {
    const [row] = await dataSource.query(
      `SELECT sp."firstName", sp."lastName", u.email
       FROM users u
       LEFT JOIN staff_profiles sp ON sp."userId" = u.id
       WHERE u.id = $1
       LIMIT 1`,
      [userId],
    );
    if (!row) return undefined;
    const name = [row.firstName, row.lastName].filter(Boolean).join(' ').trim();
    return name || row.email || undefined;
  } catch {
    return undefined;
  }
}
