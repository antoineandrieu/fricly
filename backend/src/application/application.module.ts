import { Module } from '@nestjs/common';
import { DomainModule } from '../domain/domain.module';
import { HouseholdsService } from './use-cases/households.service';
import { AccountsService } from './use-cases/accounts.service';
import { TransactionsService } from './use-cases/transactions.service';
import { BudgetsService } from './use-cases/budgets.service';
import { SavingsService } from './use-cases/savings.service';
import { SavingsMilestoneService } from './use-cases/savings-milestone.service';
import { RecurringService } from './use-cases/recurring.service';
import { ForecastService } from './use-cases/forecast.service';
import { ScenarioService } from './use-cases/scenario.service';
import { AssetsService } from './use-cases/assets.service';
import { InsightsService } from './use-cases/insights.service';
import { ConnectionsService } from './use-cases/connections.service';
import { AccessService } from './use-cases/access.service';
import { CsvImportService } from './use-cases/csv-import.service';

@Module({
  imports: [DomainModule],
  providers: [
    HouseholdsService,
    AccountsService,
    TransactionsService,
    BudgetsService,
    SavingsService,
    SavingsMilestoneService,
    RecurringService,
    ForecastService,
    ScenarioService,
    AssetsService,
    InsightsService,
    ConnectionsService,
    AccessService,
    CsvImportService,
  ],
  exports: [
    HouseholdsService,
    AccountsService,
    TransactionsService,
    BudgetsService,
    SavingsService,
    SavingsMilestoneService,
    RecurringService,
    ForecastService,
    ScenarioService,
    AssetsService,
    InsightsService,
    ConnectionsService,
    AccessService,
    CsvImportService,
  ],
})
export class ApplicationModule {}