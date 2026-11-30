import { Controller, Get, Post, Patch, Delete, Param, Body, Query, UseGuards, Request, Headers } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Type } from 'class-transformer';
import { IsArray, IsDateString, IsNotEmpty, IsNumber, IsOptional, IsString, ValidateIf } from 'class-validator';
import { TransactionsService } from '../../application/use-cases/transactions.service';
import { AccessService } from '../../application/use-cases/access.service';
import { resolveAccountWhere } from './household-scope';

export class CreateTransactionDto {
  @IsString()
  @IsNotEmpty()
  accountId: string;

  @Type(() => Number)
  @IsNumber()
  amount: number;

  @IsString()
  description: string;

  @IsOptional()
  @IsString()
  merchantName?: string;

  @IsDateString()
  date: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tagIds?: string[];
}

export class UpdateCategoryDto {
  @ValidateIf((_, value) => value !== null)
  @IsString()
  categoryId: string | null;
}

@Controller('transactions')
@UseGuards(AuthGuard('jwt'))
export class TransactionsController {
  constructor(
    private transactionsService: TransactionsService,
    private accessService: AccessService,
  ) {}

  private where(req: any, householdId: string | undefined) {
    return resolveAccountWhere(this.accessService, req.user.userId, householdId);
  }

  @Get()
  async list(
    @Request() req: any,
    @Headers('x-household-id') householdId: string | undefined,
    @Query('accountId') accountId?: string,
    @Query('categoryId') categoryId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return this.transactionsService.list(await this.where(req, householdId), {
      accountId,
      categoryId,
      startDate,
      endDate,
      limit: limit ? parseInt(String(limit)) : 50,
      offset: offset ? parseInt(String(offset)) : 0,
    });
  }

  @Get(':id')
  async get(@Param('id') id: string, @Request() req: any, @Headers('x-household-id') householdId: string | undefined) {
    return this.transactionsService.getById(id, await this.where(req, householdId));
  }

  @Post()
  async create(
    @Body() dto: CreateTransactionDto,
    @Request() req: any,
    @Headers('x-household-id') householdId: string | undefined,
  ) {
    return this.transactionsService.createManual(dto, await this.where(req, householdId));
  }

  @Patch(':id/category')
  async updateCategory(
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
    @Request() req: any,
    @Headers('x-household-id') householdId: string | undefined,
  ) {
    return this.transactionsService.updateCategory(id, dto.categoryId, await this.where(req, householdId));
  }

  @Delete(':id')
  async delete(@Param('id') id: string, @Request() req: any, @Headers('x-household-id') householdId: string | undefined) {
    return this.transactionsService.delete(id, await this.where(req, householdId));
  }

  @Post(':id/tags/:tagId')
  async addTag(
    @Param('id') id: string,
    @Param('tagId') tagId: string,
    @Request() req: any,
    @Headers('x-household-id') householdId: string | undefined,
  ) {
    return this.transactionsService.addTag(id, tagId, await this.where(req, householdId));
  }

  @Delete(':id/tags/:tagId')
  async removeTag(
    @Param('id') id: string,
    @Param('tagId') tagId: string,
    @Request() req: any,
    @Headers('x-household-id') householdId: string | undefined,
  ) {
    return this.transactionsService.removeTag(id, tagId, await this.where(req, householdId));
  }
}
