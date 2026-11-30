import { Body, Controller, Delete, Get, Param, Post, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { HouseholdRole } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsNotEmpty, IsString, IsUUID } from 'class-validator';
import { HouseholdsService } from '../../application/use-cases/households.service';

const INVITABLE_ROLES = [HouseholdRole.MEMBER, HouseholdRole.CHILD];

export class CreateHouseholdDto {
  @IsString()
  @IsNotEmpty()
  name: string;
}

export class AddMemberDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail()
  email: string;

  @IsIn(INVITABLE_ROLES)
  role: HouseholdRole;
}

export class CreateInviteDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail()
  email: string;

  @IsIn(INVITABLE_ROLES)
  role: HouseholdRole;
}

export class SetGuardianDto {
  @IsUUID()
  guardianUserId: string;
}

@Controller('households')
@UseGuards(AuthGuard('jwt'))
export class HouseholdsController {
  constructor(private householdsService: HouseholdsService) {}

  @Post()
  create(@Body() dto: CreateHouseholdDto, @Request() req: any) {
    return this.householdsService.create(dto.name, req.user.userId);
  }

  @Get()
  list(@Request() req: any) {
    return this.householdsService.list(req.user.userId);
  }

  @Get(':id')
  get(@Param('id') id: string, @Request() req: any) {
    return this.householdsService.getById(id, req.user.userId);
  }

  @Get(':id/members')
  listMembers(@Param('id') id: string, @Request() req: any) {
    return this.householdsService.listMembers(id, req.user.userId);
  }

  @Get(':id/invites')
  listInvites(@Param('id') id: string, @Request() req: any) {
    return this.householdsService.listInvites(id, req.user.userId);
  }

  @Get(':id/guardians')
  listGuardians(@Param('id') id: string, @Request() req: any) {
    return this.householdsService.listGuardians(id, req.user.userId);
  }

  @Post(':id/members')
  addMember(@Param('id') id: string, @Body() dto: AddMemberDto, @Request() req: any) {
    return this.householdsService.addMember(id, dto.email, dto.role, req.user.userId);
  }

  @Delete(':id/members/:userId')
  removeMember(@Param('id') id: string, @Param('userId') userId: string, @Request() req: any) {
    return this.householdsService.removeMember(id, userId, req.user.userId);
  }

  @Post(':id/invites')
  createInvite(@Param('id') id: string, @Body() dto: CreateInviteDto, @Request() req: any) {
    return this.householdsService.createInvite({ householdId: id, email: dto.email, role: dto.role }, req.user.userId);
  }

  @Delete(':id/invites/:inviteId')
  revokeInvite(@Param('inviteId') inviteId: string, @Request() req: any) {
    return this.householdsService.revokeInvite(inviteId, req.user.userId);
  }

  @Post(':id/children/:childUserId/guardians')
  setGuardian(@Param('id') id: string, @Param('childUserId') childUserId: string, @Body() dto: SetGuardianDto, @Request() req: any) {
    return this.householdsService.setGuardian(childUserId, dto.guardianUserId, id, req.user.userId);
  }

  @Delete(':id/children/:childUserId/guardians/:guardianUserId')
  removeGuardian(@Param('id') id: string, @Param('childUserId') childUserId: string, @Param('guardianUserId') guardianUserId: string, @Request() req: any) {
    return this.householdsService.removeGuardian(childUserId, guardianUserId, id, req.user.userId);
  }
}
