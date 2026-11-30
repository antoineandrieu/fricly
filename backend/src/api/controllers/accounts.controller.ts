import { Body, Controller, Delete, Get, Headers, NotFoundException, Param, Patch, Post, Request, UseGuards } from '@nestjs/common';
import { AccountAccessRole } from '@prisma/client';
import { IsIn, IsNotEmpty, IsString } from 'class-validator';
import { AuthGuard } from '@nestjs/passport';
import { AccountsService } from '../../application/use-cases/accounts.service';
import { AccessService } from '../../application/use-cases/access.service';

const ACCESS_ROLES = [AccountAccessRole.OWNER, AccountAccessRole.VIEWER];

export class GrantAccessDto {
  @IsString()
  @IsNotEmpty()
  userId: string;

  @IsIn(ACCESS_ROLES)
  role: AccountAccessRole;
}

export class ChangeAccessDto {
  @IsIn(ACCESS_ROLES)
  role: AccountAccessRole;
}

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
    return this.accountsService.list(await this.authorizedAccountWhere(req, householdId), { userId: req.user.userId, householdId: householdId! });
  }

  @Get(':id')
  async get(
    @Param('id') id: string,
    @Request() req: any,
    @Headers('x-household-id') householdId: string | undefined,
  ) {
    return this.accountsService.getById(id, await this.authorizedAccountWhere(req, householdId), { userId: req.user.userId, householdId: householdId! });
  }

  private requireHousehold(householdId: string | undefined): string {
    if (!householdId?.trim()) throw new NotFoundException('Household not found');
    return householdId;
  }

  @Post(':id/access')
  async grant(
    @Param('id') id: string,
    @Body() dto: GrantAccessDto,
    @Request() req: any,
    @Headers('x-household-id') householdId: string | undefined,
  ) {
    return this.accountsService.grantAccess(id, dto.userId, dto.role, req.user.userId, this.requireHousehold(householdId));
  }

  @Patch(':id/access/:userId')
  async change(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @Body() dto: ChangeAccessDto,
    @Request() req: any,
    @Headers('x-household-id') householdId: string | undefined,
  ) {
    return this.accountsService.changeAccessRole(id, userId, dto.role, req.user.userId, this.requireHousehold(householdId));
  }

  @Delete(':id/access/:userId')
  async revoke(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @Request() req: any,
    @Headers('x-household-id') householdId: string | undefined,
  ) {
    return this.accountsService.revokeAccess(id, userId, req.user.userId, this.requireHousehold(householdId));
  }
}
