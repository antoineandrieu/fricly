import { Body, Controller, Get, Post, Delete, Param, UseGuards, Request, Headers } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { IsString, MinLength } from 'class-validator';
import { ConnectionsService } from '../../application/use-cases/connections.service';
import { AccessService } from '../../application/use-cases/access.service';
import { requireHouseholdHeader, resolveAccountWhere } from './household-scope';

class BankCallbackDto {
  @IsString()
  @MinLength(1)
  code!: string;

  @IsString()
  @MinLength(1)
  state!: string;
}

@Controller('connections')
@UseGuards(AuthGuard('jwt'))
export class ConnectionsController {
  constructor(
    private connectionsService: ConnectionsService,
    private accessService: AccessService,
  ) {}

  private where(req: any, householdId: string | undefined) {
    return resolveAccountWhere(this.accessService, req.user.userId, householdId);
  }

  @Post()
  async start(@Request() req: any, @Headers('x-household-id') householdId: string | undefined) {
    const id = requireHouseholdHeader(householdId);
    await this.accessService.requireHouseholdMember(req.user.userId, id);
    return this.connectionsService.start(req.user.userId, id);
  }

  @Post('callback')
  async callback(@Body() body: BankCallbackDto, @Request() req: any, @Headers('x-household-id') householdId: string | undefined) {
    const id = requireHouseholdHeader(householdId);
    await this.accessService.requireHouseholdMember(req.user.userId, id);
    return this.connectionsService.complete(req.user.userId, id, body.code, body.state);
  }

  @Get()
  async list(@Request() req: any, @Headers('x-household-id') householdId: string | undefined) {
    return this.connectionsService.list(await this.where(req, householdId));
  }

  @Get(':id')
  async get(@Param('id') id: string, @Request() req: any, @Headers('x-household-id') householdId: string | undefined) {
    return this.connectionsService.getById(id, await this.where(req, householdId));
  }

  @Delete(':id')
  async disconnect(@Param('id') id: string, @Request() req: any, @Headers('x-household-id') householdId: string | undefined) {
    await this.accessService.requireHouseholdMember(req.user.userId, requireHouseholdHeader(householdId));
    return this.connectionsService.disconnect(id, req.user.userId, householdId as string);
  }

  @Post(':id/sync')
  async sync(@Param('id') id: string, @Request() req: any, @Headers('x-household-id') householdId: string | undefined) {
    await this.accessService.requireHouseholdMember(req.user.userId, requireHouseholdHeader(householdId));
    const result = await this.connectionsService.sync(id, householdId as string, req.user.userId);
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
