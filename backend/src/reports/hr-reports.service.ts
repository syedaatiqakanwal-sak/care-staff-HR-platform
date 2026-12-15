import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { StaffProfile } from '../staff/staff-profile.entity';
import {
  renderReportPdf,
  lookupGeneratedBy,
  ReportColumn,
  ReportPill,
} from './report-pdf.util';

export type HrReportPreviewResult<T extends Record<string, unknown> = Record<string, unknown>> = {
  count: number;
  rows: T[];
};

@Injectable()
export class HrReportsService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  private toBool(v: unknown): boolean {
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v !== 0;
    if (typeof v === 'string') return ['true', '1', 't', 'yes', 'y'].includes(v.toLowerCase());
    return false;
  }

  private failedChecks(row: Record<string, unknown>) {
    const failed: string[] = [];
    if (!this.toBool(row.dbs_ok)) failed.push('DBS');
    if (!this.toBool(row.visa_ok)) failed.push('Visa/RTW');
    if (!this.toBool(row.training_ok)) failed.push('Training');
    if (!this.toBool(row.references_ok)) failed.push('References');
    if (!this.toBool(row.policies_ok)) failed.push('Policies');
    return failed;
  }

  private staffName(r: { firstName?: string; lastName?: string }) {
    return [r.firstName, r.lastName].filter(Boolean).join(' ').trim() || r.firstName || 'Staff';
  }

  private async queryDbsRenewalRows() {
    const warn = parseInt(process.env.DOCUMENT_EXPIRY_WARN_DAYS?.split(',')[0] || '90', 10);
    return this.dataSource.query(
      `
      SELECT sp."userId", sp."firstName", sp."lastName",
             COALESCE(sp."lcaNumber", sp."ilccsNumber") AS lcacs,
             d."dbsNumber",
             d."renewalDate"::text AS "renewalDate",
             d."issueDate"::text AS "issueDate",
             (d."renewalDate" - CURRENT_DATE)::int AS "daysUntilExpiry"
      FROM dbs_records d
      JOIN staff_profiles sp ON sp.id = d."staffId"
      WHERE d."renewalDate" IS NOT NULL
        AND d."renewalDate" <= CURRENT_DATE + ($1::int * INTERVAL '1 day')
      ORDER BY d."renewalDate" ASC
      `,
      [warn],
    );
  }

  private async queryVisaExpiryRows() {
    const warn = parseInt(process.env.DOCUMENT_EXPIRY_WARN_DAYS?.split(',')[0] || '90', 10);
    return this.dataSource.query(
      `
      SELECT sp."userId", sp."firstName", sp."lastName",
             COALESCE(sp."lcaNumber", sp."ilccsNumber") AS lcacs,
             sp."visaType",
             COALESCE(sp."visaOrBrpNumber", sp."shareCode") AS "visaOrBrpNumber",
             sp."visaExpiryDate"::text AS "expiryDate",
             sp."rightToWorkStatus", sp."shareCode"
      FROM staff_profiles sp
      WHERE sp."visaExpiryDate" IS NOT NULL
        AND sp."visaExpiryDate" <= CURRENT_DATE + ($1::int * INTERVAL '1 day')
      ORDER BY sp."visaExpiryDate" ASC
      `,
      [warn],
    );
  }

  private async queryMissingReferenceRows() {
    return this.dataSource.query(`
      SELECT sp."userId", sp."firstName", sp."lastName",
             COALESCE(sp."lcaNumber", sp."ilccsNumber") AS lcacs,
             COUNT(r.id) FILTER (WHERE r.status IN ('submitted','completed'))::int AS "referencesReceived",
             COUNT(r.id)::int AS total
      FROM staff_profiles sp
      LEFT JOIN "references" r ON r."staffId" = sp.id
      JOIN users u ON u.id = sp."userId" AND u.role = 'STAFF'
      GROUP BY sp.id, sp."userId", sp."firstName", sp."lastName", sp."lcaNumber", sp."ilccsNumber"
      HAVING COUNT(r.id) FILTER (WHERE r.status IN ('submitted','completed')) < 2
      ORDER BY "referencesReceived" ASC, sp."lastName"
    `);
  }

  private async queryTrainingComplianceRows() {
    return this.dataSource.query(`
      SELECT sp."userId", sp."firstName", sp."lastName", sp."ilccsNumber",
             COALESCE(sp."lcaNumber", sp."ilccsNumber") AS lcacs,
             tr."courseName", tr.status, tr."dueDate"::text, tr."completedAt"::text
      FROM training_records tr
      JOIN users u ON u.id = tr."userId"
      JOIN staff_profiles sp ON sp."userId" = u.id
      WHERE tr.status = 'PENDING'
      ORDER BY tr."dueDate" NULLS LAST, sp."lastName"
    `);
  }

  private async querySupervisionOverdueRows() {
    return this.dataSource.query(`
      SELECT sp."userId", sp."firstName", sp."lastName",
             COALESCE(sp."lcaNumber", sp."ilccsNumber") AS lcacs,
             MAX(rf."dateOfReview")::text AS "lastSupervisionDate"
      FROM staff_profiles sp
      JOIN users u ON u.id = sp."userId" AND u.role = 'STAFF'
      LEFT JOIN review_forms rf ON rf."staffId" = sp.id AND rf."formType" = 'supervision'
      WHERE u."createdAt" < NOW() - INTERVAL '90 days'
      GROUP BY sp.id, sp."userId", sp."firstName", sp."lastName", sp."lcaNumber", sp."ilccsNumber"
      HAVING MAX(rf."dateOfReview") IS NULL OR MAX(rf."dateOfReview") < CURRENT_DATE - INTERVAL '180 days'
      ORDER BY "lastSupervisionDate" NULLS FIRST
    `);
  }

  private async queryAppraisalDueRows() {
    return this.dataSource.query(`
      SELECT sp."userId", sp."firstName", sp."lastName",
             COALESCE(sp."lcaNumber", sp."ilccsNumber") AS lcacs,
             MAX(rf."dateOfReview")::text AS "lastAppraisalDate"
      FROM staff_profiles sp
      JOIN users u ON u.id = sp."userId" AND u.role = 'STAFF'
      LEFT JOIN review_forms rf ON rf."staffId" = sp.id AND rf."formType" = 'appraisal'
      WHERE u."createdAt" < NOW() - INTERVAL '365 days'
      GROUP BY sp.id, sp."userId", sp."firstName", sp."lastName", sp."lcaNumber", sp."ilccsNumber"
      HAVING MAX(rf."dateOfReview") IS NULL OR MAX(rf."dateOfReview") < CURRENT_DATE - INTERVAL '365 days'
      ORDER BY "lastAppraisalDate" NULLS FIRST
    `);
  }

  private async queryReviewOverdueRows() {
    return this.dataSource.query(`
      SELECT sp."userId", sp."firstName", sp."lastName",
             COALESCE(sp."lcaNumber", sp."ilccsNumber") AS lcacs,
             MAX(rf."dateOfReview")::text AS "lastReviewDate"
      FROM staff_profiles sp
      JOIN users u ON u.id = sp."userId" AND u.role = 'STAFF'
      LEFT JOIN review_forms rf ON rf."staffId" = sp.id AND rf."formType" = 'review'
      WHERE u."createdAt" < NOW() - INTERVAL '60 days'
      GROUP BY sp.id, sp."userId", sp."firstName", sp."lastName", sp."lcaNumber", sp."ilccsNumber"
      HAVING MAX(rf."dateOfReview") IS NULL OR MAX(rf."dateOfReview") < CURRENT_DATE - INTERVAL '60 days'
      ORDER BY "lastReviewDate" NULLS FIRST
    `);
  }

  private async queryStaffTurnoverRows() {
    return this.dataSource.query(`
      SELECT sp."userId", sp."firstName", sp."lastName",
             COALESCE(sp."lcaNumber", sp."ilccsNumber") AS lcacs,
             sp."employmentStatus", u."createdAt"::text, u."lastLoginAt"::text,
             u."updatedAt"::text AS "statusChangedDate"
      FROM staff_profiles sp
      JOIN users u ON u.id = sp."userId"
      WHERE UPPER(COALESCE(sp."employmentStatus"::text, '')) IN ('LEFT', 'LEAVER', 'INACTIVE')
         OR COALESCE(sp."employmentStatus"::text, '') ILIKE '%left%'
      ORDER BY u."lastLoginAt" DESC NULLS LAST
    `);
  }

  private async queryCqcAuditSummary() {
    const [summary] = await this.dataSource.query(`
      SELECT
        (SELECT COUNT(*) FROM users WHERE role = 'STAFF')::int AS total_staff,
        (SELECT COUNT(*) FROM dbs_records WHERE "renewalDate" >= CURRENT_DATE OR "renewalDate" IS NULL)::int AS dbs_ok,
        (SELECT COUNT(*) FROM staff_profiles WHERE "visaExpiryDate" IS NULL OR "visaExpiryDate" >= CURRENT_DATE)::int AS visa_ok,
        (SELECT COUNT(*) FROM training_records WHERE status = 'COMPLETED')::int AS training_completed,
        (SELECT COUNT(*) FROM training_records WHERE status = 'PENDING')::int AS training_pending,
        (SELECT COUNT(*) FROM "references" WHERE status = 'submitted')::int AS refs_submitted,
        (SELECT COUNT(*) FROM policy_reading_sessions WHERE status = 'COMPLETED')::int AS policies_read
    `);
    return summary;
  }

  private async queryCqcAuditStaffRows() {
    return this.dataSource.query(`
      WITH staff_base AS (
        SELECT
          u.id AS "userId",
          sp.id AS "staffId",
          sp."firstName",
          sp."lastName",
          COALESCE(sp."lcaNumber", sp."ilccsNumber", '-') AS lcacs,
          COALESCE(sp."employmentStatus"::text, 'ACTIVE') AS "employmentStatus",
          sp."visaExpiryDate" AS visa_expiry
        FROM users u
        INNER JOIN staff_profiles sp ON sp."userId" = u.id
        WHERE u.role = 'STAFF'
      )
      SELECT
        sb.*,
        EXISTS (
          SELECT 1 FROM dbs_records d
          WHERE d."staffId" = sb."staffId"
            AND (d."renewalDate" IS NULL OR d."renewalDate" >= CURRENT_DATE)
        ) AS dbs_ok,
        (sb.visa_expiry IS NULL OR sb.visa_expiry >= CURRENT_DATE) AS visa_ok,
        NOT EXISTS (
          SELECT 1 FROM training_records tr
          WHERE tr."userId" = sb."userId"
            AND tr.status = 'PENDING'
            AND (
              (tr."dueDate" IS NOT NULL AND tr."dueDate" <= CURRENT_DATE + INTERVAL '30 days')
              OR (tr."dueDate" IS NULL AND tr."enrollmentDate" < NOW() - INTERVAL '30 days')
            )
        ) AS training_ok,
        (
          SELECT COUNT(*) FROM "references" r
          WHERE r."staffId" = sb."staffId"
            AND r.status IN ('submitted', 'completed')
        ) >= 2 AS references_ok,
        EXISTS (
          SELECT 1 FROM policy_reading_sessions prs
          WHERE prs."staffId" = sb."staffId"
            AND prs.status = 'COMPLETED'
            AND prs."endTime" >= NOW() - INTERVAL '90 days'
        ) AS policies_ok
      FROM staff_base sb
      ORDER BY sb."lastName" NULLS LAST, sb."firstName" NULLS LAST
    `);
  }

  private daysUntil(dateStr: string | null | undefined): number | null {
    if (!dateStr) return null;
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    d.setHours(0, 0, 0, 0);
    return Math.round((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  }

  private daysOverdue(lastDateStr: string | null | undefined, thresholdDays: number): number | null {
    if (!lastDateStr) return thresholdDays + 1;
    const d = new Date(lastDateStr);
    if (Number.isNaN(d.getTime())) return thresholdDays + 1;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    d.setHours(0, 0, 0, 0);
    const daysSince = Math.round((today.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
    if (daysSince < thresholdDays) return null;
    return daysSince - thresholdDays;
  }

  private complianceLabel(ok: unknown): string {
    return this.toBool(ok) ? 'Compliant' : 'Non-compliant';
  }

  async previewDbsRenewal(): Promise<HrReportPreviewResult> {
    const rows = await this.queryDbsRenewalRows();
    return {
      count: rows.length,
      rows: rows.map((r: Record<string, unknown>) => ({
        userId: r.userId,
        name: this.staffName(r as { firstName?: string; lastName?: string }),
        lcacs: r.lcacs || '-',
        dbsNumber: r.dbsNumber || '-',
        renewalDate: r.renewalDate || '-',
        daysUntilExpiry: r.daysUntilExpiry ?? this.daysUntil(String(r.renewalDate || '')),
      })),
    };
  }

  async previewVisaExpiry(): Promise<HrReportPreviewResult> {
    const rows = await this.queryVisaExpiryRows();
    return {
      count: rows.length,
      rows: rows.map((r: Record<string, unknown>) => {
        const daysUntilExpiry = this.daysUntil(String(r.expiryDate || ''));
        return {
          userId: r.userId,
          name: this.staffName(r as { firstName?: string; lastName?: string }),
          lcacs: r.lcacs || '-',
          visaType: r.visaType || r.rightToWorkStatus || '-',
          visaOrBrpNumber: r.visaOrBrpNumber || '-',
          expiryDate: r.expiryDate || '-',
          daysUntilExpiry,
        };
      }),
    };
  }

  async previewMissingReference(): Promise<HrReportPreviewResult> {
    const rows = await this.queryMissingReferenceRows();
    return {
      count: rows.length,
      rows: rows.map((r: Record<string, unknown>) => ({
        userId: r.userId,
        name: this.staffName(r as { firstName?: string; lastName?: string }),
        lcacs: r.lcacs || '-',
        referencesReceived: r.referencesReceived ?? 0,
        referencesRequired: 2,
      })),
    };
  }

  async previewTrainingCompliance(): Promise<HrReportPreviewResult> {
    const raw = await this.queryTrainingComplianceRows();
    const byStaff = new Map<string, Record<string, unknown>>();
    for (const r of raw) {
      const key = String(r.userId);
      const existing = byStaff.get(key);
      const due = r.dueDate ? String(r.dueDate) : null;
      if (!existing) {
        byStaff.set(key, {
          userId: r.userId,
          name: this.staffName(r as { firstName?: string; lastName?: string }),
          lcacs: r.lcacs || r.ilccsNumber || '-',
          pendingTrainingItems: 1,
          oldestDueDate: due,
        });
      } else {
        existing.pendingTrainingItems = Number(existing.pendingTrainingItems) + 1;
        const currentOldest = existing.oldestDueDate as string | null;
        if (due && (!currentOldest || due < currentOldest)) {
          existing.oldestDueDate = due;
        }
      }
    }
    const rows = Array.from(byStaff.values());
    return { count: rows.length, rows };
  }

  async previewSupervisionOverdue(): Promise<HrReportPreviewResult> {
    const rows = await this.querySupervisionOverdueRows();
    return {
      count: rows.length,
      rows: rows.map((r: Record<string, unknown>) => ({
        userId: r.userId,
        name: this.staffName(r as { firstName?: string; lastName?: string }),
        lcacs: r.lcacs || '-',
        lastSupervisionDate: r.lastSupervisionDate || 'Never',
        daysOverdue: this.daysOverdue(
          r.lastSupervisionDate ? String(r.lastSupervisionDate) : null,
          180,
        ),
      })),
    };
  }

  async previewAppraisalDue(): Promise<HrReportPreviewResult> {
    const rows = await this.queryAppraisalDueRows();
    return {
      count: rows.length,
      rows: rows.map((r: Record<string, unknown>) => ({
        userId: r.userId,
        name: this.staffName(r as { firstName?: string; lastName?: string }),
        lcacs: r.lcacs || '-',
        lastAppraisalDate: r.lastAppraisalDate || 'Never',
        daysOverdue: this.daysOverdue(
          r.lastAppraisalDate ? String(r.lastAppraisalDate) : null,
          365,
        ),
      })),
    };
  }

  async previewReviewOverdue(): Promise<HrReportPreviewResult> {
    const rows = await this.queryReviewOverdueRows();
    return {
      count: rows.length,
      rows: rows.map((r: Record<string, unknown>) => ({
        userId: r.userId,
        name: this.staffName(r as { firstName?: string; lastName?: string }),
        lcacs: r.lcacs || '-',
        lastReviewDate: r.lastReviewDate || 'Never',
        daysOverdue: this.daysOverdue(
          r.lastReviewDate ? String(r.lastReviewDate) : null,
          60,
        ),
      })),
    };
  }

  async previewStaffTurnover(): Promise<HrReportPreviewResult> {
    const rows = await this.queryStaffTurnoverRows();
    return {
      count: rows.length,
      rows: rows.map((r: Record<string, unknown>) => ({
        userId: r.userId,
        name: this.staffName(r as { firstName?: string; lastName?: string }),
        lcacs: r.lcacs || '-',
        employmentStatus: r.employmentStatus || '-',
        statusChangedDate: r.statusChangedDate || r.lastLoginAt || r.createdAt || '-',
      })),
    };
  }

  async previewCqcAudit(): Promise<HrReportPreviewResult> {
    const rows = await this.queryCqcAuditStaffRows();
    return {
      count: rows.length,
      rows: rows.map((r: Record<string, unknown>) => {
        const failed = this.failedChecks(r);
        return {
          userId: r.userId,
          name: this.staffName(r as { firstName?: string; lastName?: string }),
          lcacs: r.lcacs || '-',
          dbsStatus: this.complianceLabel(r.dbs_ok),
          visaStatus: this.complianceLabel(r.visa_ok),
          trainingStatus: this.complianceLabel(r.training_ok),
          referencesStatus: this.complianceLabel(r.references_ok),
          overallCompliance: failed.length === 0 ? 'Compliant' : `Non-compliant (${failed.join(', ')})`,
        };
      }),
    };
  }

  /** Landscape list report through the shared template. Rows are supplied unchanged by the callers. */
  private async renderListReport(
    requestedBy: string | undefined,
    title: string,
    description: string,
    columns: ReportColumn[],
    rows: Array<Record<string, unknown>>,
  ): Promise<Buffer> {
    const generatedBy = await lookupGeneratedBy(this.dataSource, requestedBy);
    return renderReportPdf({
      title,
      description,
      generatedBy,
      recordCount: rows.length,
      columns,
      rows,
      orientation: 'landscape',
    });
  }

  async generateDbsRenewalReport(requestedBy?: string): Promise<Buffer> {
    const rows = await this.queryDbsRenewalRows();
    return this.renderListReport(
      requestedBy,
      'DBS Renewal Report',
      'Staff with DBS renewals due within the warning window.',
      [
        { key: 'name', label: 'Name', width: '26%' },
        { key: 'lcacs', label: 'Staff Number', width: '16%' },
        { key: 'dbsNumber', label: 'Certificate', width: '22%' },
        { key: 'issueDate', label: 'Issue', width: '16%', type: 'date' },
        { key: 'renewalDate', label: 'Renewal', width: '16%', type: 'date' },
      ],
      rows.map((r: Record<string, string>) => ({
        name: this.staffName(r),
        lcacs: r.lcacs || r.ilccsNumber || '-',
        dbsNumber: r.dbsNumber || '-',
        issueDate: r.issueDate || '-',
        renewalDate: r.renewalDate || '-',
      })),
    );
  }

  async generateVisaExpiryReport(requestedBy?: string): Promise<Buffer> {
    const rows = await this.queryVisaExpiryRows();
    return this.renderListReport(
      requestedBy,
      'Visa Expiry Report',
      'Staff with visa or right to work expiry approaching.',
      [
        { key: 'name', label: 'Name', width: '26%' },
        { key: 'lcacs', label: 'Staff Number', width: '16%' },
        { key: 'expiry', label: 'Expiry', width: '16%', type: 'date' },
        { key: 'rtw', label: 'RTW Status', width: '20%', type: 'status' },
        { key: 'shareCode', label: 'Share Code', width: '22%' },
      ],
      rows.map((r: Record<string, string>) => ({
        name: this.staffName(r),
        lcacs: r.lcacs || '-',
        expiry: r.expiryDate || r.visaExpiryDate || '-',
        rtw: r.rightToWorkStatus || '-',
        shareCode: r.shareCode || '-',
      })),
    );
  }

  async generateMissingReferenceReport(requestedBy?: string): Promise<Buffer> {
    const rows = await this.queryMissingReferenceRows();
    return this.renderListReport(
      requestedBy,
      'Missing Reference Report',
      'Staff with fewer than two submitted references.',
      [
        { key: 'name', label: 'Name', width: '40%' },
        { key: 'lcacs', label: 'Staff Number', width: '24%' },
        { key: 'received', label: 'Submitted', width: '18%', align: 'center', type: 'number' },
        { key: 'total', label: 'Total Requests', width: '18%', align: 'center', type: 'number' },
      ],
      rows.map((r: Record<string, number | string>) => ({
        name: this.staffName(r),
        lcacs: String(r.lcacs || '-'),
        received: String(r.referencesReceived ?? 0),
        total: String(r.total ?? 0),
      })),
    );
  }

  async generateTrainingComplianceReport(requestedBy?: string): Promise<Buffer> {
    const rows = await this.queryTrainingComplianceRows();
    return this.renderListReport(
      requestedBy,
      'Training Compliance Report',
      'Pending training assignments and due dates.',
      [
        { key: 'name', label: 'Name', width: '20%' },
        { key: 'lcacs', label: 'Staff Number', width: '14%' },
        { key: 'course', label: 'Course', width: '28%' },
        { key: 'status', label: 'Status', width: '12%', type: 'status' },
        { key: 'dueDate', label: 'Due', width: '13%', type: 'date' },
        { key: 'completedAt', label: 'Completed', width: '13%', type: 'date' },
      ],
      rows.map((r: Record<string, string>) => ({
        name: this.staffName(r),
        lcacs: r.lcacs || r.ilccsNumber || '-',
        course: r.courseName || '-',
        status: r.status || '-',
        dueDate: r.dueDate || '-',
        completedAt: r.completedAt || '-',
      })),
    );
  }

  async generateSupervisionOverdueReport(requestedBy?: string): Promise<Buffer> {
    const rows = await this.querySupervisionOverdueRows();
    return this.renderListReport(
      requestedBy,
      'Supervision Overdue Report',
      'Staff without a supervision in the last 180 days.',
      [
        { key: 'name', label: 'Name', width: '44%' },
        { key: 'lcacs', label: 'Staff Number', width: '24%' },
        { key: 'last', label: 'Last Supervision', width: '32%', type: 'date' },
      ],
      rows.map((r: Record<string, string>) => ({
        name: this.staffName(r),
        lcacs: r.lcacs || '-',
        last: r.lastSupervisionDate || 'Never',
      })),
    );
  }

  async generateAppraisalDueReport(requestedBy?: string): Promise<Buffer> {
    const rows = await this.queryAppraisalDueRows();
    return this.renderListReport(
      requestedBy,
      'Appraisal Due Report',
      'Staff without an appraisal in the last 12 months.',
      [
        { key: 'name', label: 'Name', width: '44%' },
        { key: 'lcacs', label: 'Staff Number', width: '24%' },
        { key: 'last', label: 'Last Appraisal', width: '32%', type: 'date' },
      ],
      rows.map((r: Record<string, string>) => ({
        name: this.staffName(r),
        lcacs: r.lcacs || '-',
        last: r.lastAppraisalDate || 'Never',
      })),
    );
  }

  async generateReviewOverdueReport(requestedBy?: string): Promise<Buffer> {
    const rows = await this.queryReviewOverdueRows();
    return this.renderListReport(
      requestedBy,
      'Review Due Report',
      'Staff without a review in the last 60 days.',
      [
        { key: 'name', label: 'Name', width: '44%' },
        { key: 'lcacs', label: 'Staff Number', width: '24%' },
        { key: 'last', label: 'Last Review', width: '32%', type: 'date' },
      ],
      rows.map((r: Record<string, string>) => ({
        name: this.staffName(r),
        lcacs: r.lcacs || '-',
        last: r.lastReviewDate || 'Never',
      })),
    );
  }

  async generateStaffTurnoverReport(requestedBy?: string): Promise<Buffer> {
    const rows = await this.queryStaffTurnoverRows();
    return this.renderListReport(
      requestedBy,
      'Staff Turnover Report',
      'Leavers and employment status changes.',
      [
        { key: 'name', label: 'Name', width: '26%' },
        { key: 'lcacs', label: 'Staff Number', width: '16%' },
        { key: 'status', label: 'Status', width: '16%', type: 'status' },
        { key: 'joined', label: 'Joined', width: '21%', type: 'datetime' },
        { key: 'lastLogin', label: 'Last Login', width: '21%', type: 'datetime' },
      ],
      rows.map((r: Record<string, string>) => ({
        name: this.staffName(r),
        lcacs: r.lcacs || '-',
        status: r.employmentStatus || '-',
        joined: r.createdAt || '-',
        lastLogin: r.lastLoginAt || '-',
      })),
    );
  }

  async generateCqcAuditReport(requestedBy?: string): Promise<Buffer> {
    const s = (await this.queryCqcAuditSummary()) || {};
    const generatedBy = await lookupGeneratedBy(this.dataSource, requestedBy);

    const lines: Array<{ label: string; value: string; tone: 'green' | 'amber' | 'grey' }> = [
      { label: 'Total Staff (STAFF role)', value: String(s.total_staff ?? 0), tone: 'grey' },
      { label: 'DBS records valid / on file', value: String(s.dbs_ok ?? 0), tone: 'green' },
      { label: 'Visa / RTW not expired', value: String(s.visa_ok ?? 0), tone: 'green' },
      { label: 'Training completed records', value: String(s.training_completed ?? 0), tone: 'green' },
      { label: 'Training pending records', value: String(s.training_pending ?? 0), tone: 'amber' },
      { label: 'References submitted', value: String(s.refs_submitted ?? 0), tone: 'grey' },
      { label: 'Policy reading sessions completed', value: String(s.policies_read ?? 0), tone: 'green' },
    ];

    return renderReportPdf({
      title: 'CQC Audit Summary Report',
      description: 'Organisation-wide compliance summary for audits.',
      generatedBy,
      summary: lines.map((l) => ({ label: l.label, value: l.value, tone: l.tone })),
      tableTitle: 'Summary figures',
      columns: [
        { key: 'label', label: 'Measure', width: '75%' },
        { key: 'value', label: 'Count', width: '25%', align: 'right', type: 'number' },
      ],
      rows: lines.map((l) => ({ label: l.label, value: l.value })),
      orientation: 'portrait',
      notes: [
        'This summary supports CQC evidence gathering. Run individual compliance reports for staff-level detail.',
      ],
    });
  }

  async generateComplianceReportOrg(requestedBy?: string): Promise<Buffer> {
    const rows = await this.queryCqcAuditStaffRows();

    const total = rows.length;
    const nonCompliant = rows.filter((r: Record<string, unknown>) => this.failedChecks(r).length > 0);
    const compliant = total - nonCompliant.length;
    const percent = total > 0 ? Math.round((compliant / total) * 100) : 0;
    const LIST_CAP = 200;
    const shown = nonCompliant.slice(0, LIST_CAP);

    const notes: string[] = [];
    if (nonCompliant.length > LIST_CAP) {
      notes.push(`Showing ${LIST_CAP} of ${nonCompliant.length} non-compliant staff.`);
    }
    notes.push(
      'Only non-compliant staff are listed. Checks: DBS, Visa/RTW, Training, References and Policies.',
    );

    const generatedBy = await lookupGeneratedBy(this.dataSource, requestedBy);
    return renderReportPdf({
      title: 'Whole Organisation Compliance Report',
      description: 'Compliance status across all staff.',
      generatedBy,
      recordCount: shown.length,
      summary: [
        { label: 'Total staff', value: total, tone: 'grey' },
        { label: 'Compliant', value: compliant, tone: 'green' },
        { label: 'Non-compliant', value: nonCompliant.length, tone: 'red' },
        { label: '% compliant', value: `${percent}%`, tone: 'grey' },
      ],
      tableTitle: 'Non-compliant staff',
      columns: [
        { key: 'name', label: 'Staff Name', width: '28%' },
        { key: 'lcacs', label: 'Staff Number', width: '19%' },
        { key: 'status', label: 'Status', width: '18%', type: 'status' },
        { key: 'failed', label: 'Failed checks', width: '35%', type: 'chips' },
      ],
      rows: shown.map((r: Record<string, unknown>) => ({
        name: this.staffName(r as { firstName?: string; lastName?: string }),
        lcacs: String(r.lcacs || '-'),
        status: 'Non-compliant',
        failed: this.failedChecks(r),
      })),
      emptyMessage: 'No non-compliant staff found.',
      orientation: 'portrait',
      notes,
    });
  }

  async generateComplianceReportForUser(userId: string, requestedBy?: string): Promise<Buffer> {
    const [row] = await this.dataSource.query(
      `
      WITH staff_base AS (
        SELECT
          u.id AS "userId",
          sp.id AS "staffId",
          sp."firstName",
          sp."lastName",
          COALESCE(sp."lcaNumber", sp."ilccsNumber", '-') AS lcacs,
          COALESCE(sp."employmentStatus"::text, 'ACTIVE') AS "employmentStatus",
          sp."visaExpiryDate" AS visa_expiry
        FROM users u
        INNER JOIN staff_profiles sp ON sp."userId" = u.id
        WHERE u.role = 'STAFF'
          AND u.id = $1
      )
      SELECT
        sb.*,
        EXISTS (
          SELECT 1 FROM dbs_records d
          WHERE d."staffId" = sb."staffId"
            AND (d."renewalDate" IS NULL OR d."renewalDate" >= CURRENT_DATE)
        ) AS dbs_ok,
        (sb.visa_expiry IS NULL OR sb.visa_expiry >= CURRENT_DATE) AS visa_ok,
        NOT EXISTS (
          SELECT 1 FROM training_records tr
          WHERE tr."userId" = sb."userId"
            AND tr.status = 'PENDING'
            AND (
              (tr."dueDate" IS NOT NULL AND tr."dueDate" <= CURRENT_DATE + INTERVAL '30 days')
              OR (tr."dueDate" IS NULL AND tr."enrollmentDate" < NOW() - INTERVAL '30 days')
            )
        ) AS training_ok,
        (
          SELECT COUNT(*) FROM "references" r
          WHERE r."staffId" = sb."staffId"
            AND r.status IN ('submitted', 'completed')
        ) >= 2 AS references_ok,
        EXISTS (
          SELECT 1 FROM policy_reading_sessions prs
          WHERE prs."staffId" = sb."staffId"
            AND prs.status = 'COMPLETED'
            AND prs."endTime" >= NOW() - INTERVAL '90 days'
        ) AS policies_ok
      FROM staff_base sb
      `,
      [userId],
    );

    const generatedBy = await lookupGeneratedBy(this.dataSource, requestedBy);

    if (!row) {
      return renderReportPdf({
        title: 'Staff Compliance Report',
        description: 'Compliance status for a single staff member.',
        generatedBy,
        columns: [
          { key: 'area', label: 'Area', width: '50%' },
          { key: 'status', label: 'Status', width: '50%', type: 'status' },
        ],
        rows: [],
        emptyMessage: 'Staff member not found.',
        orientation: 'portrait',
      });
    }

    const staffName = this.staffName(row);
    const checks: Array<[string, boolean]> = [
      ['DBS', this.toBool(row.dbs_ok)],
      ['Visa / RTW', this.toBool(row.visa_ok)],
      ['Training', this.toBool(row.training_ok)],
      ['References', this.toBool(row.references_ok)],
      ['Policies', this.toBool(row.policies_ok)],
    ];
    const passed = checks.filter(([, ok]) => ok).length;

    return renderReportPdf({
      title: 'Staff Compliance Report',
      subtitle: staffName,
      description: 'Compliance status for a single staff member.',
      generatedBy,
      summary: [
        { label: 'Checks compliant', value: `${passed} of ${checks.length}`, tone: 'green' },
        { label: 'Checks non-compliant', value: checks.length - passed, tone: checks.length - passed > 0 ? 'red' : 'grey' },
      ],
      details: [
        { label: 'Staff Name', value: staffName },
        { label: 'Staff Number', value: String(row.lcacs || '-') },
        { label: 'Role', value: 'Staff' },
        { label: 'Employment Status', value: String(row.employmentStatus || '-').replace(/_/g, ' ') },
      ],
      detailsTitle: 'Staff details',
      tableTitle: 'Compliance checks',
      columns: [
        { key: 'area', label: 'Area', width: '50%' },
        { key: 'status', label: 'Status', width: '50%' },
      ],
      rows: checks.map(([area, ok]) => ({
        area,
        status: { pill: this.complianceLabel(ok), tone: ok ? 'green' : 'red' } as ReportPill,
      })),
      orientation: 'portrait',
      signatureBlock: true,
    });
  }

  async getRtwAnalytics() {
    const [row] = await this.dataSource.query(
      `
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE "isUkNational" = true)::int AS "ukNationals",
        COUNT(*) FILTER (WHERE "isEeaNational" = true)::int AS "eeaNationals",
        COUNT(*) FILTER (WHERE "right_to_work_check_completed" = true)::int AS "rtwCompleted",
        COUNT(*) FILTER (WHERE "right_to_work_check_completed" IS DISTINCT FROM true)::int AS "rtwNotCompleted",
        COUNT(*) FILTER (
          WHERE "visaExpiryDate" IS NOT NULL
            AND "visaExpiryDate"::date >= CURRENT_DATE
            AND "visaExpiryDate"::date <= CURRENT_DATE + 30
        )::int AS "shareCodeExpiring30",
        COUNT(*) FILTER (
          WHERE "visaExpiryDate" IS NOT NULL
            AND "visaExpiryDate"::date >= CURRENT_DATE
            AND "visaExpiryDate"::date <= CURRENT_DATE + 90
        )::int AS "shareCodeExpiring90",
        COUNT(*) FILTER (
          WHERE "visaExpiryDate" IS NOT NULL
            AND "visaExpiryDate"::date < CURRENT_DATE
        )::int AS "shareCodeExpired"
      FROM staff_profiles
      `,
    );

    return {
      total: Number(row?.total ?? 0),
      ukNationals: Number(row?.ukNationals ?? 0),
      eeaNationals: Number(row?.eeaNationals ?? 0),
      rtwCompleted: Number(row?.rtwCompleted ?? 0),
      rtwNotCompleted: Number(row?.rtwNotCompleted ?? 0),
      shareCodeExpiring30: Number(row?.shareCodeExpiring30 ?? 0),
      shareCodeExpiring90: Number(row?.shareCodeExpiring90 ?? 0),
      shareCodeExpired: Number(row?.shareCodeExpired ?? 0),
    };
  }

  async getAllRtwForAnalytics() {
    // Current RTW on staff_profiles plus archived checks from rtw_history,
    // so previous completed records stay visible after Add RTW.
    const allStaff = await this.dataSource.query(
      `
      SELECT
        sp.id::text AS id,
        'current'::text AS "recordKind",
        TRIM(CONCAT(COALESCE(sp."firstName", ''), ' ', COALESCE(sp."lastName", ''))) AS "staffName",
        sp."isUkNational" AS "isUkNational",
        sp."isEeaNational" AS "isEeaNational",
        sp."visaType" AS "visaType",
        sp."visaOrBrpNumber" AS "visaOrBrpNumber",
        sp."visaExpiryDate" AS "visaExpiryDate",
        sp."shareCode" AS "shareCode",
        sp."share_code_generated_date" AS "shareCodeGeneratedDate",
        sp."rightToWorkStatus" AS "rightToWorkStatus",
        sp."right_to_work_check_completed" AS "rightToWorkCheckCompleted",
        sp."right_to_work_check_date" AS "rightToWorkCheckDate",
        sp."right_to_work_check_expiry_date" AS "rightToWorkCheckExpiryDate",
        NULL::timestamptz AS "archivedAt",
        sp."lastName" AS "sortLastName",
        sp."firstName" AS "sortFirstName"
      FROM staff_profiles sp

      UNION ALL

      SELECT
        h.id::text AS id,
        'history'::text AS "recordKind",
        TRIM(CONCAT(COALESCE(sp."firstName", ''), ' ', COALESCE(sp."lastName", ''))) AS "staffName",
        h."isUkNational" AS "isUkNational",
        h."isEeaNational" AS "isEeaNational",
        h."visaType" AS "visaType",
        h."visaOrBrpNumber" AS "visaOrBrpNumber",
        h."visaExpiryDate" AS "visaExpiryDate",
        COALESCE(h."shareCode", h."visaOrBrpNumber") AS "shareCode",
        h."shareCodeGeneratedDate" AS "shareCodeGeneratedDate",
        NULL::varchar AS "rightToWorkStatus",
        h."rightToWorkCheckCompleted" AS "rightToWorkCheckCompleted",
        h."rightToWorkCheckDate" AS "rightToWorkCheckDate",
        h."rightToWorkCheckExpiryDate" AS "rightToWorkCheckExpiryDate",
        h."archivedAt" AS "archivedAt",
        sp."lastName" AS "sortLastName",
        sp."firstName" AS "sortFirstName"
      FROM rtw_history h
      INNER JOIN staff_profiles sp ON sp.id = h."staffId"

      ORDER BY "sortLastName" ASC NULLS LAST, "sortFirstName" ASC NULLS LAST, "archivedAt" DESC NULLS FIRST
      `,
    );

    return allStaff.map((row: Record<string, unknown>) => {
      const { sortLastName: _l, sortFirstName: _f, ...rest } = row;
      return rest;
    });
  }
}
