import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from './audit-log.entity';
import { AuditAction } from './audit-action.enum';

export type AuditLogParams = {
  userId: string;
  userRole: string;
  action: AuditAction | string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  ipAddress?: string | null;
};

export type AuditLogQuery = {
  entityType?: string;
  entityId?: string;
  userId?: string;
  staffName?: string;
  userName?: string;
  action?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
};

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditRepo: Repository<AuditLog>,
  ) {}

  /**
   * Append-only audit entry. Call from sensitive services (HR notes, payroll, documents, user admin).
   */
  async log(params: AuditLogParams): Promise<AuditLog> {
    const entry = this.auditRepo.create({
      userId: params.userId,
      userRole: params.userRole?.toUpperCase?.() ?? params.userRole,
      action: String(params.action),
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      summary: params.summary,
      ipAddress: params.ipAddress ?? null,
    });
    return this.auditRepo.save(entry);
  }

  async findFiltered(query: AuditLogQuery): Promise<{ items: AuditLog[]; total: number }> {
    const qb = this.auditRepo.createQueryBuilder('a').orderBy('a.createdAt', 'DESC');

    if (query.entityType) {
      qb.andWhere('a.entityType = :entityType', { entityType: query.entityType });
    }
    if (query.entityId) {
      qb.andWhere('a.entityId = :entityId', { entityId: query.entityId });
    }
    if (query.userId) {
      qb.andWhere('a.userId = :userId', { userId: query.userId });
    }
    if (query.staffName?.trim()) {
      qb.andWhere(
        `(
          EXISTS (
            SELECT 1
            FROM staff_profiles sp
            WHERE (
              sp."firstName" ILIKE :staffName
              OR COALESCE(sp."lastName", '') ILIKE :staffName
              OR CONCAT_WS(' ', sp."firstName", sp."lastName") ILIKE :staffName
            )
            AND (
              (a."entityType" = 'user' AND a."entityId" = sp."userId")
              OR (
                a."entityType" = 'staff_document'
                AND (
                  a."entityId" = sp.id
                  OR EXISTS (
                    SELECT 1 FROM staff_documents d
                    WHERE d.id = a."entityId" AND d."staffId" = sp.id
                  )
                )
              )
              OR (
                a."entityType" = 'payroll_info'
                AND (
                  a."entityId" = sp.id
                  OR EXISTS (
                    SELECT 1 FROM payroll_info p
                    WHERE p.id = a."entityId" AND p."staffId" = sp.id
                  )
                )
              )
              OR (
                a."entityType" = 'hr_case_note'
                AND (
                  a."entityId" = sp.id
                  OR EXISTS (
                    SELECT 1 FROM hr_case_notes n
                    WHERE n.id = a."entityId" AND n."staffId" = sp.id
                  )
                )
              )
              OR (
                a."entityType" = 'leave_record'
                AND EXISTS (
                  SELECT 1 FROM leave_records l
                  WHERE l.id = a."entityId" AND l."staffId" = sp.id
                )
              )
              OR (
                a."entityType" = 'reference'
                AND EXISTS (
                  SELECT 1 FROM "references" r
                  WHERE r.id = a."entityId" AND r."staffId" = sp.id
                )
              )
            )
          )
          OR a.summary ILIKE :staffName
        )`,
        { staffName: `%${query.staffName.trim()}%` },
      );
    }
    if (query.userName?.trim()) {
      qb.andWhere(
        `(
          EXISTS (
            SELECT 1
            FROM staff_profiles sp
            WHERE sp."userId" = a."userId"
              AND (
                sp."firstName" ILIKE :userName
                OR COALESCE(sp."lastName", '') ILIKE :userName
                OR CONCAT_WS(' ', sp."firstName", sp."lastName") ILIKE :userName
              )
          )
          OR EXISTS (
            SELECT 1
            FROM users u
            WHERE u.id = a."userId"
              AND u.email ILIKE :userName
          )
        )`,
        { userName: `%${query.userName.trim()}%` },
      );
    }
    if (query.action) {
      qb.andWhere('a.action = :action', { action: query.action });
    }
    if (query.from) {
      qb.andWhere('a.createdAt >= :from', { from: new Date(query.from) });
    }
    if (query.to) {
      const to = new Date(query.to);
      to.setHours(23, 59, 59, 999);
      qb.andWhere('a.createdAt <= :to', { to });
    }

    const total = await qb.getCount();
    const limit = Math.min(Math.max(query.limit ?? 100, 1), 500);
    const offset = Math.max(query.offset ?? 0, 0);
    qb.take(limit).skip(offset);

    const items = await qb.getMany();
    return { items, total };
  }
}

/** @deprecated Use AuditService — alias for gradual migration */
export const AuditTrailService = AuditService;
export type AuditLogInput = AuditLogParams;
