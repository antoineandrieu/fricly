import { BadRequestException, Controller, Get, Query, UseGuards, Request, Headers } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { InsightsService } from '../../application/use-cases/insights.service';
import { AccessService } from '../../application/use-cases/access.service';
import { resolveAccountWhere } from './household-scope';

@Controller('insights')
@UseGuards(AuthGuard('jwt'))
export class InsightsController {
  constructor(
    private insightsService: InsightsService,
    private accessService: AccessService,
  ) {}

  private where(req: any, householdId: string | undefined) {
    return resolveAccountWhere(this.accessService, req.user.userId, householdId);
  }

  @Get('overview')
  async overview(@Request() req: any, @Headers('x-household-id') householdId: string | undefined) {
    return this.insightsService.getOverview(await this.where(req, householdId));
  }

  @Get('dashboard')
  async dashboard(
    @Request() req: any,
    @Headers('x-household-id') householdId: string | undefined,
    @Query('month') month: string,
  ) {
    const accountWhere = await this.where(req, householdId);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month ?? '')) throw new BadRequestException('Le mois doit être au format AAAA-MM.');
    return this.insightsService.getDashboard(accountWhere, new Date(`${month}-01T00:00:00.000Z`));
  }

  @Get()
  async getInsights(@Request() req: any, @Headers('x-household-id') householdId: string | undefined) {
    return this.insightsService.getInsights(await this.where(req, householdId));
  }

  @Get('trends')
  async trends(
    @Request() req: any,
    @Headers('x-household-id') householdId: string | undefined,
    @Query('months') months?: number,
  ) {
    return this.insightsService.getTrends(await this.where(req, householdId), months || 6);
  }

  @Get('anomalies')
  async anomalies(@Request() req: any, @Headers('x-household-id') householdId: string | undefined) {
    return this.insightsService.getAnomalies(await this.where(req, householdId));
  }

  @Get('suggestions')
  async suggestions(@Request() req: any, @Headers('x-household-id') householdId: string | undefined) {
    return this.insightsService.getSuggestions(await this.where(req, householdId));
  }
}
