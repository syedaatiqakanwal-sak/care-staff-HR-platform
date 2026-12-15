import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { canEditOtherStaffProfiles, canViewOtherStaffProfiles, isPayrollRole } from '../users/role.utils';
import { isPayrollDocumentType } from '../payroll/payroll.constants';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/audit-action.enum';
import * as fs from 'fs';
import * as path from 'path';
import { StaffDocument, StaffDocumentType } from './staff-document.entity';
import { DbsRecord } from './dbs-record.entity';
import { CreateStaffDocumentDto, CreateDbsRecordDto, UpdateDbsRecordDto } from './dto/documents.dto';
import {
  computeDocumentExpiryStatus,
  computeDbsRenewalStatus,
  parseExpiryWarnDayTiers,
  daysUntil,
  DocumentExpiryStatus,
} from './document-expiry.util';
import { NotificationsService } from '../notifications/notifications.service';
import { Reminder } from '../reminders/reminder.entity';
import { StaffProfile } from '../staff/staff-profile.entity';
import { User, UserRole } from '../users/user.entity';
import {
  isLegacyLocalFilePath,
  R2FilesService,
  sanitizeUploadFilename,
} from '../common/r2-files.service';

const MAX_FILE_BYTES = 50 * 1024 * 1024;

export type DocumentWithExpiry = StaffDocument & {
  expiryStatus: DocumentExpiryStatus;
  daysUntilExpiry: number | null;
};

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);
  private readonly uploadsDir = path.join(process.cwd(), 'uploads', 'documents');
  private readonly warnTiers = parseExpiryWarnDayTiers(process.env.DOCUMENT_EXPIRY_WARN_DAYS);
  private readonly notifyCooldownDays = parseInt(
    process.env.DOCUMENT_EXPIRY_NOTIFY_COOLDOWN_DAYS || '7',
    10,
  );
  private readonly dbsDeclarationWarnDays = parseInt(
    process.env.DBS_DECLARATION_WARN_DAYS || '30',
    10,
  );

  constructor(
    @InjectRepository(StaffDocument)
    private readonly documentsRepo: Repository<StaffDocument>,
    @InjectRepository(DbsRecord)
    private readonly dbsRepo: Repository<DbsRecord>,
    @InjectRepository(StaffProfile)
    private readonly staffRepo: Repository<StaffProfile>,
    @InjectRepository(Reminder)
    private readonly remindersRepo: Repository<Reminder>,
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
    private readonly notificationsService: NotificationsService,
    private readonly audit: AuditService,
    private readonly r2: R2FilesService,
  ) {
    if (!fs.existsSync(this.uploadsDir)) {
      fs.mkdirSync(this.uploadsDir, { recursive: true });
    }
  }

  private profileDateStr(value: Date | string | null | undefined): string | null {
    if (!value) return null;
    if (typeof value === 'string') {
      const s = value.slice(0, 10);
      return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
    }
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      const y = value.getUTCFullYear();
      const m = String(value.getUTCMonth() + 1).padStart(2, '0');
      const d = String(value.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    return null;
  }

  private expiryFromStaffProfile(
    docType: StaffDocumentType | string,
    profile: StaffProfile | null | undefined,
  ): string | null {
    if (!profile) return null;
    if (docType === StaffDocumentType.RIGHT_TO_WORK) {
      return this.profileDateStr(profile.rightToWorkCheckExpiryDate);
    }
    if (docType === StaffDocumentType.SHARE_CODE) {
      return this.profileDateStr(profile.visaExpiryDate);
    }
    if (docType === StaffDocumentType.FURTHER_RIGHT_TO_WORK) {
      return this.profileDateStr(profile.furtherRightToWorkCheckExpiryDate);
    }
    if (docType === StaffDocumentType.FURTHER_SHARE_CODE) {
      return this.profileDateStr(profile.furtherVisaExpiryDate);
    }
    return null;
  }

  private enrichDocument(
    doc: StaffDocument,
    profile?: StaffProfile | null,
  ): DocumentWithExpiry {
    const expiryDate =
      this.expiryFromStaffProfile(doc.documentType, profile) ?? doc.expiryDate;
    return {
      ...doc,
      expiryDate,
      expiryStatus: computeDocumentExpiryStatus(expiryDate, this.warnTiers),
      daysUntilExpiry: daysUntil(expiryDate),
    };
  }

  async listForStaffProfile(staffProfileId: string): Promise<DocumentWithExpiry[]> {
    const [docs, profile] = await Promise.all([
      this.documentsRepo.find({
        where: { staffId: staffProfileId },
        order: { createdAt: 'DESC' },
      }),
      this.staffRepo.findOne({ where: { id: staffProfileId } }),
    ]);
    return docs
      .filter((d) => (d.filePath || '').trim().length > 0)
      .map((d) => this.enrichDocument(d, profile));
  }

  async uploadDocument(
    staffProfileId: string,
    uploadedByUserId: string,
    dto: CreateStaffDocumentDto,
    file: {
      filename: string;
      originalname: string;
      size: number;
      mimetype?: string;
      path?: string;
    },
    requestUser?: { userId: string; role: string },
    ipAddress?: string,
    options?: { payrollKeyPrefix?: boolean; r2StaffId?: string },
  ): Promise<DocumentWithExpiry> {
    if (!file) {
      throw new BadRequestException('File is required');
    }
    const localAbs =
      file.path ||
      path.join(process.cwd(), 'uploads', 'documents', file.filename);
    if (file.size > MAX_FILE_BYTES) {
      if (file.filename && fs.existsSync(localAbs)) {
        try {
          fs.unlinkSync(localAbs);
        } catch {
          /* ignore */
        }
      }
      throw new BadRequestException('File must not exceed 50MB');
    }

    const safeName = sanitizeUploadFilename(file.originalname);
    const ts = Date.now();
    const staffKey = options?.r2StaffId || staffProfileId;
    const r2Key = options?.payrollKeyPrefix
      ? `documents/${staffKey}/payroll_${ts}_${safeName}`
      : `documents/${staffKey}/${ts}_${safeName}`;

    await this.r2.promoteLocalFileToR2(
      localAbs,
      r2Key,
      file.mimetype || 'application/octet-stream',
    );

    const profile = await this.staffRepo.findOne({ where: { id: staffProfileId } });
    const expiryDate =
      this.expiryFromStaffProfile(dto.documentType, profile) ??
      dto.expiryDate ??
      null;

    const doc = this.documentsRepo.create({
      staffId: staffProfileId,
      documentType: dto.documentType,
      fileName: file.originalname,
      filePath: r2Key,
      issueDate: dto.issueDate || null,
      expiryDate,
      notes: dto.notes || null,
      uploadedBy: uploadedByUserId,
    });
    const saved = await this.documentsRepo.save(doc);
    if (requestUser) {
      const restricted = isPayrollDocumentType(saved.documentType);
      await this.audit.log({
        userId: requestUser.userId,
        userRole: requestUser.role,
        action: AuditAction.CREATE,
        entityType: 'staff_document',
        entityId: saved.id,
        summary: `Uploaded document ${saved.documentType}: ${saved.fileName}${restricted ? ' (payroll-restricted)' : ''}`,
        ipAddress,
      });
    }
    return this.enrichDocument(saved, profile);
  }

  async deleteDocument(
    documentId: string,
    requestUser?: { userId: string; role: string },
  ): Promise<void> {
    const doc = await this.documentsRepo.findOne({ where: { id: documentId } });
    if (!doc) {
      throw new NotFoundException('Document not found');
    }
    if (
      requestUser &&
      isPayrollDocumentType(doc.documentType) &&
      !isPayrollRole(requestUser.role)
    ) {
      throw new ForbiddenException('Payroll documents are restricted to Admin and HR');
    }
    await this.r2.deleteStoredFile(doc.filePath);
    await this.documentsRepo.delete({ id: documentId });
    if (requestUser) {
      await this.audit.log({
        userId: requestUser.userId,
        userRole: requestUser.role,
        action: AuditAction.DELETE,
        entityType: 'staff_document',
        entityId: documentId,
        summary: `Deleted document ${doc.documentType}: ${doc.fileName}`,
      });
    }
  }

  /**
   * Remove an uploaded DBS declaration.
   * The stored object is deleted first. The staff_documents row is removed
   * only after that succeeds. The dbs_records row is not touched.
   */
  async clearDeclarationFile(
    documentId: string,
    requestUser: { userId: string; role: string },
  ): Promise<void> {
    if (!canEditOtherStaffProfiles(requestUser.role)) {
      throw new ForbiddenException('Only management roles can upload or modify documents');
    }
    const doc = await this.documentsRepo.findOne({ where: { id: documentId } });
    if (!doc) {
      throw new NotFoundException('Document not found');
    }
    if (doc.documentType !== StaffDocumentType.DBS_DECLARATION) {
      throw new BadRequestException('Only a DBS declaration file can be removed this way');
    }
    const originalName = doc.fileName;
    const stored = (doc.filePath || '').trim();
    if (stored) {
      await this.r2.deleteStoredFileOrThrow(stored);
    }
    await this.documentsRepo.delete({ id: documentId });
    await this.audit.log({
      userId: requestUser.userId,
      userRole: requestUser.role,
      action: AuditAction.DELETE,
      entityType: 'staff_document',
      entityId: documentId,
      summary: `Removed DBS declaration file ${originalName}`,
    });
  }

  async getDocumentForDownload(
    documentId: string,
    requestUser: { userId: string; role: string },
  ): Promise<
    | { doc: StaffDocument; kind: 'local'; absPath: string }
    | { doc: StaffDocument; kind: 'r2'; r2Key: string }
  > {
    const doc = await this.documentsRepo.findOne({
      where: { id: documentId },
      relations: ['staff', 'staff.user'],
    });
    if (!doc) {
      throw new NotFoundException('Document not found');
    }
    const targetUserId = doc.staff?.user?.id;
    if (!targetUserId) {
      throw new NotFoundException('Staff user not found for document');
    }
    const isSelf = requestUser.userId === targetUserId;
    if (!canViewOtherStaffProfiles(requestUser.role) && !isSelf) {
      throw new ForbiddenException('Access denied');
    }
    if (isPayrollDocumentType(doc.documentType) && !isPayrollRole(requestUser.role)) {
      throw new ForbiddenException('Payroll documents are restricted to Admin and HR');
    }
    if (isPayrollDocumentType(doc.documentType) && isPayrollRole(requestUser.role)) {
      await this.audit.log({
        userId: requestUser.userId,
        userRole: requestUser.role,
        action: AuditAction.VIEW_RESTRICTED,
        entityType: 'staff_document',
        entityId: doc.id,
        summary: `Downloaded payroll document ${doc.documentType}: ${doc.fileName}`,
      });
    }

    const stored = (doc.filePath || '').replace(/\\/g, '/');
    if (stored.startsWith('documents/')) {
      return { doc, kind: 'r2', r2Key: stored };
    }
    if (isLegacyLocalFilePath(stored)) {
      const absPath = path.isAbsolute(doc.filePath)
        ? doc.filePath
        : path.join(process.cwd(), doc.filePath);
      if (!fs.existsSync(absPath)) {
        throw new NotFoundException('File not found on disk');
      }
      return { doc, kind: 'local', absPath };
    }
    throw new NotFoundException('File not found');
  }

  async getR2DocumentBuffer(r2Key: string): Promise<{ buffer: Buffer; contentType: string }> {
    return this.r2.getObjectBuffer(r2Key);
  }

  async findExpiring(withinDays: number): Promise<
    Array<{
      source: 'document' | 'dbs' | 'visa';
      staffProfileId: string;
      staffName: string;
      userId: string;
      documentType?: string;
      expiryDate: string;
      expiryStatus: DocumentExpiryStatus;
      daysUntilExpiry: number | null;
      documentId?: string;
      dbsRecordId?: string;
    }>
  > {
    const maxDays = Math.max(1, withinDays);
    const results: Array<{
      source: 'document' | 'dbs' | 'visa';
      staffProfileId: string;
      staffName: string;
      userId: string;
      documentType?: string;
      expiryDate: string;
      expiryStatus: DocumentExpiryStatus;
      daysUntilExpiry: number | null;
      documentId?: string;
      dbsRecordId?: string;
    }> = [];

    const docs = await this.documentsRepo
      .createQueryBuilder('d')
      .innerJoinAndSelect('d.staff', 'sp')
      .innerJoin('sp.user', 'u')
      .addSelect(['u.id'])
      .where('d.expiryDate IS NOT NULL')
      .andWhere('d.expiryDate <= :cutoff', {
        cutoff: this.datePlusDays(maxDays),
      })
      .getMany();

    for (const d of docs) {
      const staff = d.staff as StaffProfile & { user?: { id: string } };
      const expiryDate =
        this.expiryFromStaffProfile(d.documentType, staff) ?? d.expiryDate;
      const status = computeDocumentExpiryStatus(expiryDate, this.warnTiers);
      if (status === 'VALID' || status === 'NO_EXPIRY') continue;
      results.push({
        source: 'document',
        staffProfileId: d.staffId,
        staffName: `${staff.firstName} ${staff.lastName}`,
        userId: (staff as any).user?.id || '',
        documentType: d.documentType,
        expiryDate: expiryDate!,
        expiryStatus: status,
        daysUntilExpiry: daysUntil(expiryDate),
        documentId: d.id,
      });
    }

    const dbsRows = await this.dbsRepo
      .createQueryBuilder('dbs')
      .innerJoinAndSelect('dbs.staff', 'sp')
      .innerJoin('sp.user', 'u')
      .addSelect(['u.id'])
      .where('dbs.renewalDate IS NOT NULL')
      .andWhere('dbs.renewalDate <= :cutoff', {
        cutoff: this.datePlusDays(maxDays),
      })
      .getMany();

    for (const row of dbsRows) {
      const status = computeDbsRenewalStatus(row.renewalDate, this.warnTiers);
      if (status === 'VALID' || status === 'NO_EXPIRY') continue;
      const staff = row.staff as StaffProfile & { user?: { id: string } };
      results.push({
        source: 'dbs',
        staffProfileId: row.staffId,
        staffName: `${staff.firstName} ${staff.lastName}`,
        userId: (staff as any).user?.id || '',
        documentType: 'DBS',
        expiryDate: row.renewalDate!,
        expiryStatus: status,
        daysUntilExpiry: daysUntil(row.renewalDate),
        dbsRecordId: row.id,
      });
    }

    const visaProfiles = await this.staffRepo
      .createQueryBuilder('sp')
      .innerJoinAndSelect('sp.user', 'u')
      .where('sp.visaExpiryDate IS NOT NULL')
      .andWhere('sp.visaExpiryDate <= :cutoff', {
        cutoff: this.datePlusDays(maxDays),
      })
      .getMany();

    for (const sp of visaProfiles) {
      const visaStr =
        sp.visaExpiryDate instanceof Date
          ? sp.visaExpiryDate.toISOString().slice(0, 10)
          : String(sp.visaExpiryDate).slice(0, 10);
      const status = computeDocumentExpiryStatus(visaStr, this.warnTiers);
      if (status === 'VALID' || status === 'NO_EXPIRY') continue;
      results.push({
        source: 'visa',
        staffProfileId: sp.id,
        staffName: `${sp.firstName} ${sp.lastName}`,
        userId: sp.user.id,
        documentType: 'VISA',
        expiryDate: visaStr,
        expiryStatus: status,
        daysUntilExpiry: daysUntil(visaStr),
      });
    }

    return results.sort((a, b) => (a.daysUntilExpiry ?? 999) - (b.daysUntilExpiry ?? 999));
  }

  private datePlusDays(days: number): string {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }

  private async processDbsDeclarationDueReminders(): Promise<{
    processed: number;
    notifications: number;
    reminders: number;
    errors: number;
  }> {
    const dueRows = await this.dbsRepo.query(
      `
      SELECT
        d.id AS "dbsRecordId",
        d."staffId" AS "staffProfileId",
        u.id AS "userId",
        d."issueDate" AS "issueDate",
        d."lastDeclarationDate" AS "lastDeclarationDate",
        d."nextDeclarationDate" AS "nextDeclarationDate",
        d."lastDeclarationReminderSentAt" AS "lastDeclarationReminderSentAt",
        sp."firstName" AS "firstName",
        sp."lastName" AS "lastName",
        sp."lcaNumber" AS "lcaNumber",
        sp."ilccsNumber" AS "ilccsNumber",
        COALESCE(
          d."nextDeclarationDate",
          (COALESCE(d."lastDeclarationDate", d."issueDate") + INTERVAL '1 year')::date
        ) AS "dueDate"
      FROM dbs_records d
      INNER JOIN staff_profiles sp ON sp.id = d."staffId"
      INNER JOIN users u ON u.id = sp."userId"
      WHERE u.role = 'STAFF'
        AND (
          (d."nextDeclarationDate" IS NOT NULL
            AND d."nextDeclarationDate" <= (CURRENT_DATE + ($1::int * INTERVAL '1 day')))
          OR (
            d."nextDeclarationDate" IS NULL
            AND COALESCE(d."lastDeclarationDate", d."issueDate") IS NOT NULL
            AND (COALESCE(d."lastDeclarationDate", d."issueDate") + INTERVAL '1 year')
                <= (CURRENT_DATE + ($1::int * INTERVAL '1 day'))
          )
        )
      `,
      [this.dbsDeclarationWarnDays],
    );

    const admins = await this.usersRepo.find({
      where: { role: UserRole.ADMIN, isActive: true },
      select: ['id'],
    });
    if (!admins.length) {
      return { processed: dueRows.length, notifications: 0, reminders: 0, errors: 0 };
    }

    let notifications = 0;
    let reminders = 0;
    let errors = 0;

    for (const row of dueRows) {
      try {
        const dueDate = row.dueDate ? new Date(row.dueDate) : null;
        const lastSent = row.lastDeclarationReminderSentAt
          ? new Date(row.lastDeclarationReminderSentAt)
          : null;
        if (dueDate && lastSent && lastSent >= dueDate) {
          continue;
        }

        const staffName = `${row.firstName || ''} ${row.lastName || ''}`.replace(/\s+/g, ' ').trim();
        const lcacs = row.lcaNumber || row.ilccsNumber || 'N/A';
        const title = 'DBS declaration due';
        const message = `Annual DBS declaration due for ${staffName} (LCACS: ${lcacs}).`;
        const dedupeKey = `dbs-declaration-${row.dbsRecordId}-${String(row.dueDate).slice(0, 10)}`;
        const now = new Date();

        for (const admin of admins) {
          await this.notificationsService.createForUser(admin.id, title, message, {
            kind: 'dbs_declaration_due',
            dedupeKey,
            dbsRecordId: row.dbsRecordId,
            staffProfileId: row.staffProfileId,
            userId: row.userId,
            staffName,
            lcacsNumber: lcacs,
            dueDate: row.dueDate,
          });
          notifications++;

          const reminder = this.remindersRepo.create({
            userId: admin.id,
            type: 'dbs_declaration_due',
            message,
            scheduledAt: now,
            sent: true,
            sentAt: now,
            metadata: {
              dedupeKey,
              dbsRecordId: row.dbsRecordId,
              staffProfileId: row.staffProfileId,
              staffName,
              lcacsNumber: lcacs,
              dueDate: row.dueDate,
            },
          });
          await this.remindersRepo.save(reminder);
          reminders++;
        }

        await this.dbsRepo.update(
          { id: row.dbsRecordId },
          { lastDeclarationReminderSentAt: now },
        );
      } catch (e) {
        errors++;
        this.logger.error(`DBS declaration reminder failed for dbsRecord=${row.dbsRecordId}`, e);
      }
    }

    return {
      processed: dueRows.length,
      notifications,
      reminders,
      errors,
    };
  }

  async getDbsForStaff(staffProfileId: string) {
    const record = await this.dbsRepo.findOne({
      where: { staffId: staffProfileId },
      relations: ['certificateDocument'],
    });
    if (!record) return null;
    return {
      ...record,
      renewalStatus: computeDbsRenewalStatus(record.renewalDate, this.warnTiers),
      daysUntilRenewal: daysUntil(record.renewalDate),
    };
  }

  async createDbs(staffProfileId: string, dto: CreateDbsRecordDto) {
    const existing = await this.dbsRepo.findOne({ where: { staffId: staffProfileId } });
    if (existing) {
      throw new BadRequestException('DBS record already exists for this staff member. Use PATCH to update.');
    }
    if (dto.certificateDocumentId) {
      await this.assertDocumentBelongsToStaff(dto.certificateDocumentId, staffProfileId);
    }
    const record = this.dbsRepo.create({
      staffId: staffProfileId,
      dbsNumber: dto.dbsNumber,
      issueDate: dto.issueDate || null,
      renewalDate: dto.renewalDate || null,
      nextDeclarationDate: dto.nextDeclarationDate || null,
      updateServiceStatus: dto.updateServiceStatus ?? false,
      certificateDocumentId: dto.certificateDocumentId || null,
      dbsCertificateNumber: dto.dbsCertificateNumber || null,
      enrolledDate: dto.enrolledDate || null,
      dateForNextChecking: dto.dateForNextChecking || null,
      nextCheckDueDate: dto.nextCheckDueDate || null,
    });
    const saved = await this.dbsRepo.save(record);
    return {
      ...saved,
      renewalStatus: computeDbsRenewalStatus(saved.renewalDate, this.warnTiers),
      daysUntilRenewal: daysUntil(saved.renewalDate),
    };
  }

  async updateDbs(recordId: string, dto: UpdateDbsRecordDto) {
    const record = await this.dbsRepo.findOne({ where: { id: recordId } });
    if (!record) {
      throw new NotFoundException('DBS record not found');
    }
    if (dto.certificateDocumentId) {
      await this.assertDocumentBelongsToStaff(dto.certificateDocumentId, record.staffId);
    }
    Object.assign(record, {
      ...(dto.dbsNumber !== undefined ? { dbsNumber: dto.dbsNumber } : {}),
      ...(dto.issueDate !== undefined ? { issueDate: dto.issueDate } : {}),
      ...(dto.renewalDate !== undefined ? { renewalDate: dto.renewalDate } : {}),
      ...(dto.nextDeclarationDate !== undefined
        ? { nextDeclarationDate: dto.nextDeclarationDate }
        : {}),
      ...(dto.updateServiceStatus !== undefined
        ? { updateServiceStatus: dto.updateServiceStatus }
        : {}),
      ...(dto.certificateDocumentId !== undefined
        ? { certificateDocumentId: dto.certificateDocumentId }
        : {}),
      ...(dto.dbsCertificateNumber !== undefined
        ? { dbsCertificateNumber: dto.dbsCertificateNumber }
        : {}),
      ...(dto.enrolledDate !== undefined ? { enrolledDate: dto.enrolledDate } : {}),
      ...(dto.dateForNextChecking !== undefined
        ? { dateForNextChecking: dto.dateForNextChecking }
        : {}),
      ...(dto.nextCheckDueDate !== undefined
        ? { nextCheckDueDate: dto.nextCheckDueDate }
        : {}),
    });
    const saved = await this.dbsRepo.save(record);
    return {
      ...saved,
      renewalStatus: computeDbsRenewalStatus(saved.renewalDate, this.warnTiers),
      daysUntilRenewal: daysUntil(saved.renewalDate),
    };
  }

  private async assertDocumentBelongsToStaff(documentId: string, staffProfileId: string) {
    const doc = await this.documentsRepo.findOne({ where: { id: documentId } });
    if (!doc || doc.staffId !== staffProfileId) {
      throw new BadRequestException('Certificate document must belong to this staff member');
    }
  }

  /**
   * Creates in-app notifications and optional n8n reminder rows for documents/DBS/visa nearing expiry.
   * Called from process-reference-reminders cron script.
   */
  async processExpiryReminders(): Promise<{
    processed: number;
    notifications: number;
    reminders: number;
    errors: number;
  }> {
    const notifyWindow = Math.max(...this.warnTiers);
    const items = await this.findExpiring(notifyWindow);
    let notifications = 0;
    let reminders = 0;
    let errors = 0;

    const cooldownCutoff = new Date();
    cooldownCutoff.setDate(cooldownCutoff.getDate() - this.notifyCooldownDays);

    for (const item of items) {
      if (!item.userId) continue;
      try {
        const dedupeKey =
          item.documentId ||
          item.dbsRecordId ||
          `visa-${item.staffProfileId}`;
        const recent = await this.remindersRepo
          .createQueryBuilder('r')
          .where('r.user_id = :userId', { userId: item.userId })
          .andWhere("r.type = 'document_expiry'")
          .andWhere('r.sent = true')
          .andWhere("r.metadata->>'dedupeKey' = :dedupeKey", { dedupeKey })
          .andWhere('r.sent_at > :cutoff', { cutoff: cooldownCutoff })
          .getOne();
        if (recent) {
          continue;
        }

        const title =
          item.expiryStatus === 'EXPIRED'
            ? 'Document expired'
            : 'Document expiring soon';
        const message = `${item.documentType || item.source} for ${item.staffName} ${
          item.expiryStatus === 'EXPIRED' ? 'expired' : `expires`
        } on ${item.expiryDate} (${item.daysUntilExpiry ?? '?'} days).`;

        await this.notificationsService.createForUser(item.userId, title, message, {
          kind: 'document_expiry',
          dedupeKey,
          staffProfileId: item.staffProfileId,
          documentId: item.documentId,
          dbsRecordId: item.dbsRecordId,
          expiryDate: item.expiryDate,
        });
        notifications++;

        const reminder = this.remindersRepo.create({
          userId: item.userId,
          type: 'document_expiry',
          message,
          scheduledAt: new Date(),
          sent: true,
          sentAt: new Date(),
          metadata: {
            dedupeKey,
            staffProfileId: item.staffProfileId,
            documentId: item.documentId,
            dbsRecordId: item.dbsRecordId,
            expiryDate: item.expiryDate,
            expiryStatus: item.expiryStatus,
          },
        });
        await this.remindersRepo.save(reminder);
        reminders++;
      } catch (e) {
        errors++;
        this.logger.error(`Expiry reminder failed for ${item.staffProfileId}`, e);
      }
    }

    const dbsDeclaration = await this.processDbsDeclarationDueReminders();

    return {
      processed: items.length + dbsDeclaration.processed,
      notifications: notifications + dbsDeclaration.notifications,
      reminders: reminders + dbsDeclaration.reminders,
      errors: errors + dbsDeclaration.errors,
    };
  }

  async getDbsAnalytics() {
    const [row] = await this.dbsRepo.query(
      `
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE "updateServiceStatus" = true)::int AS "updateServiceEnrolled",
        COUNT(*) FILTER (
          WHERE "renewalDate" IS NOT NULL
            AND "renewalDate"::date >= CURRENT_DATE
            AND "renewalDate"::date <= CURRENT_DATE + 30
        )::int AS "expiringIn30Days",
        COUNT(*) FILTER (
          WHERE "renewalDate" IS NOT NULL
            AND "renewalDate"::date >= CURRENT_DATE
            AND "renewalDate"::date <= CURRENT_DATE + 90
        )::int AS "expiringIn90Days",
        COUNT(*) FILTER (
          WHERE "renewalDate" IS NOT NULL
            AND "renewalDate"::date < CURRENT_DATE
        )::int AS expired,
        COUNT(*) FILTER (WHERE "renewalDate" IS NULL)::int AS "noRenewalDate"
      FROM dbs_records
      `,
    );

    const [missingRow] = await this.dbsRepo.query(
      `
      SELECT COUNT(*)::int AS count
      FROM users u
      INNER JOIN staff_profiles sp ON sp."userId" = u.id
      WHERE u.role = 'STAFF'
        AND COALESCE(sp."employmentStatus"::text, 'ACTIVE') = 'ACTIVE'
        AND NOT EXISTS (
          SELECT 1 FROM dbs_records d WHERE d."staffId" = sp.id
        )
      `,
    );

    return {
      total: Number(row?.total ?? 0),
      updateServiceEnrolled: Number(row?.updateServiceEnrolled ?? 0),
      expiringIn30Days: Number(row?.expiringIn30Days ?? 0),
      expiringIn90Days: Number(row?.expiringIn90Days ?? 0),
      expired: Number(row?.expired ?? 0),
      noRenewalDate: Number(row?.noRenewalDate ?? 0),
      missingDbs: Number(missingRow?.count ?? 0),
    };
  }

  /** ACTIVE staff with no dbs_records row — same rule as HR dashboard Missing DBS. */
  async getMissingDbsStaff() {
    const rows: Array<{
      staffId: string;
      userId: string | null;
      staffName: string;
      lcaNumber: string | null;
    }> = await this.dbsRepo.query(
      `
      SELECT
        sp.id AS "staffId",
        sp."userId" AS "userId",
        TRIM(CONCAT(COALESCE(sp."firstName", ''), ' ', COALESCE(sp."lastName", ''))) AS "staffName",
        COALESCE(sp."lcaNumber", sp."ilccsNumber") AS "lcaNumber"
      FROM users u
      INNER JOIN staff_profiles sp ON sp."userId" = u.id
      WHERE u.role = 'STAFF'
        AND COALESCE(sp."employmentStatus"::text, 'ACTIVE') = 'ACTIVE'
        AND NOT EXISTS (
          SELECT 1 FROM dbs_records d WHERE d."staffId" = sp.id
        )
      ORDER BY sp."lastName" ASC NULLS LAST, sp."firstName" ASC NULLS LAST
      `,
    );

    return rows.map((r) => ({
      staffId: r.staffId,
      userId: r.userId,
      staffName: (r.staffName || '').trim() || 'Unknown',
      lcaNumber: r.lcaNumber,
    }));
  }

  async getAllDbsForAnalytics(page = 1, limit = 100) {
    const take = Math.min(Math.max(1, limit), 200);
    const skip = (Math.max(1, page) - 1) * take;
    const [records, total] = await this.dbsRepo.findAndCount({
      relations: ['staff', 'staff.user'],
      order: { renewalDate: 'ASC' },
      skip,
      take,
    });

    return {
      data: records.map((d) => ({
        id: d.id,
        staffId: d.staffId,
        staffName: d.staff
          ? `${d.staff.firstName || ''} ${d.staff.lastName || ''}`.trim()
          : 'Unknown',
        dbsNumber: d.dbsNumber,
        dbsCertificateNumber: d.dbsCertificateNumber,
        issueDate: d.issueDate,
        renewalDate: d.renewalDate,
        lastDeclarationDate: d.lastDeclarationDate,
        updateServiceStatus: d.updateServiceStatus,
      })),
      meta: {
        page: Math.max(1, page),
        limit: take,
        total,
        totalPages: Math.max(1, Math.ceil(total / take)),
      },
    };
  }
}
