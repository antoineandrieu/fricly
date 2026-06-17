import { Module } from '@nestjs/common';
import { DomainModule } from '../domain/domain.module';
import { HouseholdsService } from './use-cases/households.service';
import { AccountsService } from './use-cases/accounts.service';
import { TransactionsService } from './use-cases/transactions.service';
import { BudgetsService } from './use-cases/budgets.service';
import { InsightsService } from './use-cases/insights.service';
import { ConnectionsService } from './use-cases/connections.service';
import { CsvImportService } from './use-cases/csv-import.service';

@Module({
  imports: [DomainModule],
  providers: [
    HouseholdsService,
    AccountsService,
    TransactionsService,
    BudgetsService,
    InsightsService,
    ConnectionsService,
    CsvImportService,
  ],
  exports: [
    HouseholdsService,
    AccountsService,
    TransactionsService,
    BudgetsService,
    InsightsService,
    ConnectionsService,
    CsvImportService,
  ],
})
export class ApplicationModule {}