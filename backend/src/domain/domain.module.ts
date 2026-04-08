import { Module } from '@nestjs/common';
import { BudgetCalculatorService } from './services/budget-calculator.service';
import { InsightGeneratorService } from './services/insight-generator.service';
import { CategorizerService } from './services/categorizer.service';

@Module({
  providers: [
    BudgetCalculatorService,
    InsightGeneratorService,
    CategorizerService,
  ],
  exports: [
    BudgetCalculatorService,
    InsightGeneratorService,
    CategorizerService,
  ],
})
export class DomainModule {}