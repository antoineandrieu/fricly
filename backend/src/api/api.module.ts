import { Module } from '@nestjs/common';
import { ApplicationModule } from '../application/application.module';
import { HouseholdsController } from './controllers/households.controller';
import { AccountsController } from './controllers/accounts.controller';
import { TransactionsController } from './controllers/transactions.controller';
import { BudgetsController } from './controllers/budgets.controller';
import { InsightsController } from './controllers/insights.controller';
import { ConnectionsController } from './controllers/connections.controller';
import { CategoriesController, TagsController } from './controllers/categories.controller';

@Module({
  imports: [ApplicationModule],
  controllers: [
    HouseholdsController,
    AccountsController,
    TransactionsController,
    BudgetsController,
    InsightsController,
    ConnectionsController,
    CategoriesController,
    TagsController,
  ],
})
export class ApiModule {}