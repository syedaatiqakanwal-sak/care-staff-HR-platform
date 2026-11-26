import { Controller, Get, Logger, UseGuards } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { JwtOrApiTokenGuard } from '../staff/jwt-or-api-token.guard';
import { DASHBOARD_ROLES } from '../users/role.utils';

type TrainingOverviewRow = {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  ilccsNumber: string;
  employmentStatus: string;
  standard: { total: number; completed: number; pending: number };
  inhouse: { total: number; completed: number; pending: number };
};

@Controller('dashboard')
@UseGuards(JwtOrApiTokenGuard, RolesGuard)
export class TrainingOverviewController {
  private readonly logger = new Logger(TrainingOverviewController.name);

  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  @Get('training-overview')
  @Roles(...DASHBOARD_ROLES)
  async getTrainingOverview(): Promise<TrainingOverviewRow[]> {
    try {
      const rows: Array<Record<string, unknown>> = await this.dataSource.query(`
        WITH staff_base AS (
          SELECT
            u.id AS "userId",
            sp."firstName" AS "firstName",
            sp."lastName" AS "lastName",
            u.email AS email,
            COALESCE(sp."lcaNumber", sp."ilccsNumber", '') AS "ilccsNumber",
            COALESCE(sp."employmentStatus"::text, 'ACTIVE') AS "employmentStatus",
            sp.start_date AS start_date
          FROM users u
          INNER JOIN staff_profiles sp ON sp."userId" = u.id
          WHERE u.role = 'STAFF'
            AND COALESCE(u."isActive", true) = true
        ),
        standard_due AS (
          SELECT
            sb."userId",
            COUNT(c.id)::int AS total
          FROM staff_base sb
          INNER JOIN courses c ON c.month >= 1
          WHERE sb.start_date IS NOT NULL
            AND (sb.start_date + MAKE_INTERVAL(days => (c.month - 1) * 30)) <= CURRENT_DATE
          GROUP BY sb."userId"
        ),
        standard_completed AS (
          SELECT
            tr."userId",
            COUNT(*)::int AS completed
          FROM training_records tr
          WHERE tr.status = 'COMPLETED'
          GROUP BY tr."userId"
        ),
        inhouse_agg AS (
          SELECT
            ihr."staffId" AS "staffId",
            COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE ihr.status = 'completed')::int AS completed
          FROM inhouse_training_records ihr
          GROUP BY ihr."staffId"
        )
        SELECT
          sb."userId",
          sb."firstName",
          sb."lastName",
          sb.email,
          sb."ilccsNumber",
          sb."employmentStatus",
          COALESCE(sd.total, 0)::int AS standard_total,
          COALESCE(sc.completed, 0)::int AS standard_completed,
          GREATEST(COALESCE(sd.total, 0) - COALESCE(sc.completed, 0), 0)::int AS standard_pending,
          COALESCE(ih.total, 0)::int AS inhouse_total,
          COALESCE(ih.completed, 0)::int AS inhouse_completed,
          GREATEST(COALESCE(ih.total, 0) - COALESCE(ih.completed, 0), 0)::int AS inhouse_pending
        FROM staff_base sb
        LEFT JOIN standard_due sd ON sd."userId" = sb."userId"
        LEFT JOIN standard_completed sc ON sc."userId" = sb."userId"
        LEFT JOIN inhouse_agg ih ON ih."staffId" = sb."userId"::text
        ORDER BY sb."lastName" NULLS LAST, sb."firstName" NULLS LAST
      `);

      return rows.map((row) => ({
        userId: String(row.userId || ''),
        firstName: String(row.firstName || ''),
        lastName: String(row.lastName || ''),
        email: String(row.email || ''),
        ilccsNumber: String(row.ilccsNumber || ''),
        employmentStatus: String(row.employmentStatus || 'ACTIVE'),
        standard: {
          total: Number(row.standard_total) || 0,
          completed: Number(row.standard_completed) || 0,
          pending: Number(row.standard_pending) || 0,
        },
        inhouse: {
          total: Number(row.inhouse_total) || 0,
          completed: Number(row.inhouse_completed) || 0,
          pending: Number(row.inhouse_pending) || 0,
        },
      }));
    } catch (err) {
      this.logger.error(
        'training-overview query failed',
        err instanceof Error ? err.stack : err,
      );
      return [];
    }
  }
}
