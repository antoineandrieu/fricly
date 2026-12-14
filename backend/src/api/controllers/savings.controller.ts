import { Body, Controller, Delete, Get, Headers, Put, Request, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsNotEmpty, IsNumber, IsString, Min } from 'class-validator';
import { AuthGuard } from '@nestjs/passport';
import { AccessService } from '../../application/use-cases/access.service';
import { SavingsService } from '../../application/use-cases/savings.service';
import { requireHouseholdHeader } from './household-scope';

export class SaveSavingsGoalDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  targetAmount!: number;
}

@Controller('savings')
@UseGuards(AuthGuard('jwt'))
export class SavingsController {
  constructor(
    private savingsService: SavingsService,
    private accessService: AccessService,
  ) {}

  private async reader(req: any, header: string | undefined) {
    const householdId = requireHouseholdHeader(header);
    await this.accessService.requireHouseholdMember(req.user.userId, householdId);
    return householdId;
  }

  private async writer(req: any, header: string | undefined) {
    const householdId = requireHouseholdHeader(header);
    await this.accessService.requireHouseholdWriter(req.user.userId, householdId);
    return householdId;
  }

  @Get()
  async get(@Request() req: any, @Headers('x-household-id') header?: string) {
    const householdId = await this.reader(req, header);
    return this.savingsService.get(householdId, this.accessService.accessibleAccountWhere(req.user.userId, householdId), req.user.userId);
  }

  @Put()
  async save(@Body() dto: SaveSavingsGoalDto, @Request() req: any, @Headers('x-household-id') header?: string) {
    return this.savingsService.save(await this.writer(req, header), dto);
  }

  @Delete()
  async remove(@Request() req: any, @Headers('x-household-id') header?: string) {
    await this.savingsService.remove(await this.writer(req, header));
  }
}
