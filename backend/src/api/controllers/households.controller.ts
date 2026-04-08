import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { HouseholdsService } from '../../application/use-cases/households.service';

class CreateHouseholdDto {
  name: string;
}

class AddMemberDto {
  email: string;
  role: string;
}

@Controller('households')
@UseGuards(AuthGuard('jwt'))
export class HouseholdsController {
  constructor(private householdsService: HouseholdsService) {}

  @Post()
  async create(@Body() dto: CreateHouseholdDto, @Request() req: any) {
    return this.householdsService.create(dto.name, req.user.userId);
  }

  @Get()
  async list(@Request() req: any) {
    return this.householdsService.list(req.user.userId);
  }

  @Get(':id')
  async get(@Param('id') id: string, @Request() req: any) {
    return this.householdsService.getById(id, req.user.userId);
  }

  @Post(':id/members')
  async addMember(
    @Param('id') id: string,
    @Body() dto: AddMemberDto,
    @Request() req: any,
  ) {
    return this.householdsService.addMember(id, dto.email, dto.role, req.user.userId);
  }

  @Delete(':id/members/:userId')
  async removeMember(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @Request() req: any,
  ) {
    return this.householdsService.removeMember(id, userId, req.user.userId);
  }
}