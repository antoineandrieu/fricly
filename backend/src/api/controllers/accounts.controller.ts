import { Controller, Get, Post, Param, Body, UseGuards, Request, Query } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AccountsService } from '../../application/use-cases/accounts.service';
import { HouseholdsService } from '../../application/use-cases/households.service';

@Controller('accounts')
@UseGuards(AuthGuard('jwt'))
export class AccountsController {
  constructor(
    private accountsService: AccountsService,
    private householdsService: HouseholdsService,
  ) {}

  private async getHouseholdId(req: any): Promise<string> {
    const household = await this.householdsService.getHouseholdByUserId(req.user.userId);
    if (!household) throw new Error('No household found');
    return household.id;
  }

  @Get()
  async list(@Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.accountsService.list(householdId);
  }

  @Get(':id')
  async get(@Param('id') id: string, @Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.accountsService.getById(id, householdId);
  }

  @Post(':id/sync')
  async sync(@Param('id') id: string, @Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.accountsService.syncBalances(householdId);
  }
}