import { Module } from '@nestjs/common';
import { ApiTokensModule } from '../api-tokens/api-tokens.module';
import { JwtOrApiTokenGuard } from '../staff/jwt-or-api-token.guard';
import { HrDashboardService } from './hr-dashboard.service';
import { TrainingOverviewController } from './training-overview.controller';

/** HrDashboardService uses InjectDataSource only — do not import StaffModule (circular dep). */
@Module({
  imports: [ApiTokensModule],
  controllers: [TrainingOverviewController],
  providers: [HrDashboardService, JwtOrApiTokenGuard],
  exports: [HrDashboardService],
})
export class DashboardModule {}
