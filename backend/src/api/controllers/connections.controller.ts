import { Controller, Get, Post, Delete, Param, Body, UseGuards, Request } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ConnectionsService } from '../../application/use-cases/connections.service';
import { HouseholdsService } from '../../application/use-cases/households.service';

@Controller('connections')
@UseGuards(AuthGuard('jwt'))
export class ConnectionsController {
  constructor(
    private connectionsService: ConnectionsService,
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
    return this.connectionsService.list(householdId);
  }

  @Get(':id')
  async get(@Param('id') id: string, @Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.connectionsService.getById(id, householdId);
  }

  @Delete(':id')
  async disconnect(@Param('id') id: string, @Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.connectionsService.disconnect(id, householdId);
  }

  @Post(':id/sync')
  async sync(@Param('id') id: string, @Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    const result = await this.connectionsService.sync(id, householdId, req.user.userId);
    return {
      status: result.syncedAt ? 'synced' : 'reconnect_required',
      accountsCreated: result.accountsCreated,
      accountsUpdated: result.accountsUpdated,
      transactionsCreated: result.transactionsCreated,
      transactionsUpdated: result.transactionsUpdated,
      syncedAt: result.syncedAt,
    };
  }
}