import { Module } from '@nestjs/common';
import { ApplicationModule } from '../application/application.module';
import { HouseholdsController } from './controllers/households.controller';
import { AccountsController } from './controllers/accounts.controller';
import { TransactionsController } from './controllers/transactions.controller';
import { BudgetsController } from './controllers/budgets.controller';
import { SavingsController } from './controllers/savings.controller';
import { RecurringController } from './controllers/recurring.controller';
import { ForecastController } from './controllers/forecast.controller';
import { ScenarioController } from './controllers/scenario.controller';
import { AssetsController } from './controllers/assets.controller';
import { InsightsController } from './controllers/insights.controller';
import { ConnectionsController } from './controllers/connections.controller';
import { InvitesController } from './controllers/invites.controller';
import { CategoriesController, TagsController } from './controllers/categories.controller';

@Module({
  imports: [ApplicationModule],
  controllers: [
    HouseholdsController,
    InvitesController,
    AccountsController,
    TransactionsController,
    BudgetsController,
    SavingsController,
    RecurringController,
    ForecastController,
    ScenarioController,
    AssetsController,
    InsightsController,
    ConnectionsController,
    CategoriesController,
    TagsController,
  ],
})
export class ApiModule {}