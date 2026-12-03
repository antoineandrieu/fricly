import { Controller, Get, Post, Param, Body, Query, UseGuards, Request, Headers } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { AuthGuard } from '@nestjs/passport';
import { BudgetsService } from '../../application/use-cases/budgets.service';
import { AccessService } from '../../application/use-cases/access.service';
import { requireHouseholdHeader } from './household-scope';
import { Patch, Delete } from '@nestjs/common';

export class CreateBudgetDto {
  @IsString()
  @IsNotEmpty()
  categoryId: string;

  @Type(() => Number)
  @IsNumber()
  amount: number;

  @IsIn(['WEEKLY', 'MONTHLY', 'YEARLY'])
  period: string;

  @IsDateString()
  startDate: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class UpdateBudgetDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  amount?: number;

  @IsOptional()
  @IsIn(['WEEKLY', 'MONTHLY', 'YEARLY'])
  period?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@Controller('budgets')
@UseGuards(AuthGuard('jwt'))
export class BudgetsController {
  constructor(
    private budgetsService: BudgetsService,
    private accessService: AccessService,
  ) {}

  private async reader(req: any, header: string | undefined): Promise<string> {
    const householdId = requireHouseholdHeader(header);
    await this.accessService.requireHouseholdMember(req.user.userId, householdId);
    return householdId;
  }

  private async writer(req: any, header: string | undefined): Promise<string> {
    const householdId = requireHouseholdHeader(header);
    await this.accessService.requireHouseholdWriter(req.user.userId, householdId);
    return householdId;
  }

  @Get()
  async list(@Request() req: any, @Headers('x-household-id') header?: string) {
    return this.budgetsService.list(await this.reader(req, header));
  }

  @Get('active')
  async getActive(@Request() req: any, @Headers('x-household-id') header?: string) {
    return this.budgetsService.getActive(await this.reader(req, header));
  }

  @Get('suggestion')
  async suggestion(
    @Request() req: any,
    @Headers('x-household-id') header: string | undefined,
    @Query('categoryId') categoryId?: string,
    @Query('period') period?: string,
    @Query('startDate') startDate?: string,
  ) {
    const householdId = await this.reader(req, header);
    const userId = req.user.userId;
    return this.budgetsService.suggest(
      householdId,
      this.accessService.accessibleAccountWhere(userId, householdId),
      categoryId ?? '',
      period || 'MONTHLY',
      startDate,
    );
  }

  @Get(':id')
  async get(@Param('id') id: string, @Request() req: any, @Headers('x-household-id') header?: string) {
    return this.budgetsService.getById(id, await this.reader(req, header));
  }

  @Post()
  async create(@Body() dto: CreateBudgetDto, @Request() req: any, @Headers('x-household-id') header?: string) {
    return this.budgetsService.create(dto, await this.writer(req, header));
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateBudgetDto,
    @Request() req: any,
    @Headers('x-household-id') header?: string,
  ) {
    return this.budgetsService.update(id, dto, await this.writer(req, header));
  }

  @Delete(':id')
  async delete(@Param('id') id: string, @Request() req: any, @Headers('x-household-id') header?: string) {
    return this.budgetsService.delete(id, await this.writer(req, header));
  }
}
