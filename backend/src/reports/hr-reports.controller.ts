import { Controller, Get, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { HrReportsService } from './hr-reports.service';
import { JwtOrApiTokenGuard } from '../staff/jwt-or-api-token.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { DASHBOARD_ROLES } from '../users/role.utils';
import { Param } from '@nestjs/common';

type ReqWithUser = { user?: { userId?: string; id?: string } };

@Controller('reports/hr')
@UseGuards(JwtOrApiTokenGuard, RolesGuard)
@Roles(...DASHBOARD_ROLES)
export class HrReportsController {
  constructor(private readonly hrReportsService: HrReportsService) {}

  private requesterId(req: ReqWithUser): string | undefined {
    return req?.user?.userId || req?.user?.id;
  }

  private async sendPdf(res: Response, filename: string, buffer: Buffer) {
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    });
    res.send(buffer);
  }

  @Get('rtw-analytics')
  async getRtwAnalytics() {
    return this.hrReportsService.getRtwAnalytics();
  }

  @Get('rtw-analytics/all')
  async getAllRtwRecords() {
    return this.hrReportsService.getAllRtwForAnalytics();
  }

  @Get('dbs-renewal/preview')
  async dbsRenewalPreview() {
    return this.hrReportsService.previewDbsRenewal();
  }

  @Get('visa-expiry/preview')
  async visaExpiryPreview() {
    return this.hrReportsService.previewVisaExpiry();
  }

  @Get('missing-reference/preview')
  async missingReferencePreview() {
    return this.hrReportsService.previewMissingReference();
  }

  @Get('training-compliance/preview')
  async trainingCompliancePreview() {
    return this.hrReportsService.previewTrainingCompliance();
  }

  @Get('supervision-overdue/preview')
  async supervisionOverduePreview() {
    return this.hrReportsService.previewSupervisionOverdue();
  }

  @Get('appraisal-due/preview')
  async appraisalDuePreview() {
    return this.hrReportsService.previewAppraisalDue();
  }

  @Get('review-overdue/preview')
  async reviewOverduePreview() {
    return this.hrReportsService.previewReviewOverdue();
  }

  @Get('staff-turnover/preview')
  async staffTurnoverPreview() {
    return this.hrReportsService.previewStaffTurnover();
  }

  @Get('cqc-audit/preview')
  async cqcAuditPreview() {
    return this.hrReportsService.previewCqcAudit();
  }

  @Get('dbs-renewal')
  async dbsRenewal(@Req() req: ReqWithUser, @Res() res: Response) {
    const buf = await this.hrReportsService.generateDbsRenewalReport(this.requesterId(req));
    await this.sendPdf(res, 'dbs-renewal-report.pdf', buf);
  }

  @Get('visa-expiry')
  async visaExpiry(@Req() req: ReqWithUser, @Res() res: Response) {
    const buf = await this.hrReportsService.generateVisaExpiryReport(this.requesterId(req));
    await this.sendPdf(res, 'visa-expiry-report.pdf', buf);
  }

  @Get('missing-reference')
  async missingReference(@Req() req: ReqWithUser, @Res() res: Response) {
    const buf = await this.hrReportsService.generateMissingReferenceReport(this.requesterId(req));
    await this.sendPdf(res, 'missing-reference-report.pdf', buf);
  }

  @Get('training-compliance')
  async trainingCompliance(@Req() req: ReqWithUser, @Res() res: Response) {
    const buf = await this.hrReportsService.generateTrainingComplianceReport(this.requesterId(req));
    await this.sendPdf(res, 'training-compliance-report.pdf', buf);
  }

  @Get('supervision-overdue')
  async supervisionOverdue(@Req() req: ReqWithUser, @Res() res: Response) {
    const buf = await this.hrReportsService.generateSupervisionOverdueReport(this.requesterId(req));
    await this.sendPdf(res, 'supervision-overdue-report.pdf', buf);
  }

  @Get('appraisal-due')
  async appraisalDue(@Req() req: ReqWithUser, @Res() res: Response) {
    const buf = await this.hrReportsService.generateAppraisalDueReport(this.requesterId(req));
    await this.sendPdf(res, 'appraisal-due-report.pdf', buf);
  }

  @Get('review-overdue')
  async reviewOverdue(@Req() req: ReqWithUser, @Res() res: Response) {
    const buf = await this.hrReportsService.generateReviewOverdueReport(this.requesterId(req));
    await this.sendPdf(res, 'review-overdue-report.pdf', buf);
  }

  @Get('staff-turnover')
  async staffTurnover(@Req() req: ReqWithUser, @Res() res: Response) {
    const buf = await this.hrReportsService.generateStaffTurnoverReport(this.requesterId(req));
    await this.sendPdf(res, 'staff-turnover-report.pdf', buf);
  }

  @Get('cqc-audit')
  async cqcAudit(@Req() req: ReqWithUser, @Res() res: Response) {
    const buf = await this.hrReportsService.generateCqcAuditReport(this.requesterId(req));
    await this.sendPdf(res, 'cqc-audit-report.pdf', buf);
  }

  @Get('compliance/organisation')
  async complianceOrganisation(@Req() req: ReqWithUser, @Res() res: Response) {
    const buf = await this.hrReportsService.generateComplianceReportOrg(this.requesterId(req));
    await this.sendPdf(res, 'compliance-organisation-report.pdf', buf);
  }

  @Get('compliance/staff/:userId')
  async compliancePerStaff(@Param('userId') userId: string, @Req() req: ReqWithUser, @Res() res: Response) {
    const buf = await this.hrReportsService.generateComplianceReportForUser(userId, this.requesterId(req));
    await this.sendPdf(res, `compliance-staff-${userId}.pdf`, buf);
  }
}
