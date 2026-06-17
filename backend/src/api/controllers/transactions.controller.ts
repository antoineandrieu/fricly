import { Controller, Get, Post, Patch, Delete, Param, Body, Query, UseGuards, Request } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { IsIn, IsNotEmpty, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { TransactionsService } from '../../application/use-cases/transactions.service';
import { HouseholdsService } from '../../application/use-cases/households.service';
import { CsvColumnMapping, CsvImportService } from '../../application/use-cases/csv-import.service';

class CreateTransactionDto {
  accountId: string;
  amount: number;
  description: string;
  merchantName?: string;
  date: string;
  categoryId?: string;
  tagIds?: string[];
}

class UpdateCategoryDto {
  categoryId: string | null;
}

class CsvImportDto {
  @IsString()
  @IsNotEmpty()
  accountId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1024 * 1024)
  csvContent: string;

  @IsOptional()
  @IsObject()
  mapping?: CsvColumnMapping;

  @IsOptional()
  @IsIn([',', ';', '\t'])
  delimiter?: string;
}

@Controller('transactions')
@UseGuards(AuthGuard('jwt'))
export class TransactionsController {
  constructor(
    private transactionsService: TransactionsService,
    private householdsService: HouseholdsService,
    private csvImportService: CsvImportService,
  ) {}

  private async getHouseholdId(req: any): Promise<string> {
    const household = await this.householdsService.getHouseholdByUserId(req.user.userId);
    if (!household) throw new Error('No household found');
    return household.id;
  }

  @Get()
  async list(
    @Request() req: any,
    @Query('accountId') accountId?: string,
    @Query('categoryId') categoryId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    const householdId = await this.getHouseholdId(req);
    return this.transactionsService.list(householdId, {
      accountId,
      categoryId,
      startDate,
      endDate,
      limit: limit ? parseInt(String(limit)) : 50,
      offset: offset ? parseInt(String(offset)) : 0,
    });
  }

  @Get(':id')
  async get(@Param('id') id: string, @Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.transactionsService.getById(id, householdId);
  }

  @Post()
  async create(@Body() dto: CreateTransactionDto, @Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.transactionsService.createManual(dto, householdId);
  }

  @Post('import/preview')
  async previewCsvImport(@Body() dto: CsvImportDto, @Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.csvImportService.preview(dto, householdId);
  }

  @Post('import/commit')
  async commitCsvImport(@Body() dto: CsvImportDto, @Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.csvImportService.commit(dto, householdId);
  }

  @Patch(':id/category')
  async updateCategory(
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
    @Request() req: any,
  ) {
    const householdId = await this.getHouseholdId(req);
    return this.transactionsService.updateCategory(id, dto.categoryId, householdId);
  }

  @Delete(':id')
  async delete(@Param('id') id: string, @Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.transactionsService.delete(id, householdId);
  }

  @Post(':id/tags/:tagId')
  async addTag(
    @Param('id') id: string,
    @Param('tagId') tagId: string,
    @Request() req: any,
  ) {
    const householdId = await this.getHouseholdId(req);
    return this.transactionsService.addTag(id, tagId, householdId);
  }

  @Delete(':id/tags/:tagId')
  async removeTag(
    @Param('id') id: string,
    @Param('tagId') tagId: string,
    @Request() req: any,
  ) {
    const householdId = await this.getHouseholdId(req);
    return this.transactionsService.removeTag(id, tagId, householdId);
  }

  @Post(':accountId/sync')
  async sync(@Param('accountId') accountId: string, @Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.transactionsService.syncFromMock(accountId, householdId);
  }
}