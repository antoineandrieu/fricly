import { Body, Controller, Get, Headers, Post, Request, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsNumber, Max, Min } from 'class-validator';
import { AuthGuard } from '@nestjs/passport';
import { AccessService } from '../../application/use-cases/access.service';
import { ScenarioService } from '../../application/use-cases/scenario.service';
import { requireHouseholdHeader } from './household-scope';

export class PreviewScenarioDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000)
  monthlyIncome!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000)
  monthlyExpenses!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000)
  currentSavings!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000)
  projectCost!: number;
}

@Controller('scenarios')
@UseGuards(AuthGuard('jwt'))
export class ScenarioController {
  constructor(
    private scenarioService: ScenarioService,
    private accessService: AccessService,
  ) {}

  @Get()
  async suggest(@Request() req: any, @Headers('x-household-id') header?: string) {
    const householdId = requireHouseholdHeader(header);
    await this.accessService.requireHouseholdMember(req.user.userId, householdId);
    return this.scenarioService.suggest(this.accessService.accessibleAccountWhere(req.user.userId, householdId));
  }

  @Post('preview')
  async preview(@Body() dto: PreviewScenarioDto, @Request() req: any, @Headers('x-household-id') header?: string) {
    const householdId = requireHouseholdHeader(header);
    await this.accessService.requireHouseholdMember(req.user.userId, householdId);
    return this.scenarioService.preview(dto);
  }
}
