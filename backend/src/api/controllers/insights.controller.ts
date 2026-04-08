import { Controller, Get, Query, UseGuards, Request } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { InsightsService } from '../../application/use-cases/insights.service';
import { HouseholdsService } from '../../application/use-cases/households.service';

@Controller('insights')
@UseGuards(AuthGuard('jwt'))
export class InsightsController {
  constructor(
    private insightsService: InsightsService,
    private householdsService: HouseholdsService,
  ) {}

  private async getHouseholdId(req: any): Promise<string> {
    const household = await this.householdsService.getHouseholdByUserId(req.user.userId);
    if (!household) throw new Error('No household found');
    return household.id;
  }

  @Get('overview')
  async overview(@Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.insightsService.getOverview(householdId);
  }

  @Get()
  async getInsights(@Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.insightsService.getInsights(householdId);
  }

  @Get('trends')
  async trends(@Request() req: any, @Query('months') months?: number) {
    const householdId = await this.getHouseholdId(req);
    return this.insightsService.getTrends(householdId, months || 6);
  }

  @Get('anomalies')
  async anomalies(@Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.insightsService.getAnomalies(householdId);
  }

  @Get('suggestions')
  async suggestions(@Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.insightsService.getSuggestions(householdId);
  }
}