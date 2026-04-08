import { Controller, Get, Post, Param, Body, UseGuards, Request } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { BudgetsService } from '../../application/use-cases/budgets.service';
import { HouseholdsService } from '../../application/use-cases/households.service';
import { Patch, Delete } from '@nestjs/common';

class CreateBudgetDto {
  categoryId: string;
  amount: number;
  period: string;
  startDate: string;
  endDate?: string;
}

class UpdateBudgetDto {
  amount?: number;
  period?: string;
  startDate?: string;
  endDate?: string;
  isActive?: boolean;
}

@Controller('budgets')
@UseGuards(AuthGuard('jwt'))
export class BudgetsController {
  constructor(
    private budgetsService: BudgetsService,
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
    return this.budgetsService.list(householdId);
  }

  @Get('active')
  async getActive(@Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.budgetsService.getActive(householdId);
  }

  @Get(':id')
  async get(@Param('id') id: string, @Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.budgetsService.getById(id, householdId);
  }

  @Post()
  async create(@Body() dto: CreateBudgetDto, @Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.budgetsService.create(dto, householdId);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateBudgetDto,
    @Request() req: any,
  ) {
    const householdId = await this.getHouseholdId(req);
    return this.budgetsService.update(id, dto, householdId);
  }

  @Delete(':id')
  async delete(@Param('id') id: string, @Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.budgetsService.delete(id, householdId);
  }
}