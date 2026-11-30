import { Controller, Get, Headers, NotFoundException, Param, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AccountsService } from '../../application/use-cases/accounts.service';
import { AccessService } from '../../application/use-cases/access.service';

@Controller('accounts')
@UseGuards(AuthGuard('jwt'))
export class AccountsController {
  constructor(
    private accountsService: AccountsService,
    private accessService: AccessService,
  ) {}

  private async authorizedAccountWhere(req: any, householdId: string | undefined) {
    if (!householdId?.trim()) {
      throw new NotFoundException('Household not found');
    }

    const userId = req.user.userId;
    await this.accessService.requireHouseholdMember(userId, householdId);
    return this.accessService.accessibleAccountWhere(userId, householdId);
  }

  @Get()
  async list(@Request() req: any, @Headers('x-household-id') householdId: string | undefined) {
    return this.accountsService.list(await this.authorizedAccountWhere(req, householdId));
  }

  @Get(':id')
  async get(
    @Param('id') id: string,
    @Request() req: any,
    @Headers('x-household-id') householdId: string | undefined,
  ) {
    return this.accountsService.getById(id, await this.authorizedAccountWhere(req, householdId));
  }
}
