import {
  BadRequestException, Controller, Get, Post, Patch, Delete, Param, Body, Query, UseGuards, UseInterceptors,
  UploadedFile, Request, Headers,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '@nestjs/passport';
import { plainToInstance, Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsDateString, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength,
  Min, validateSync, ValidateIf, ValidateNested,
} from 'class-validator';
import { TransactionsService } from '../../application/use-cases/transactions.service';
import { CsvColumnMapping, MAX_CSV_BYTES, MAX_CSV_ROWS, MAX_DESCRIPTION_LENGTH } from '../../application/use-cases/csv-import.service';
import { AccessService } from '../../application/use-cases/access.service';
import { resolveAccountWhere, resolveOwnerWhere } from './household-scope';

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

export class CsvMappingDto implements CsvColumnMapping {
  @IsString() @IsNotEmpty() @MaxLength(200)
  dateColumn: string;

  @IsString() @IsNotEmpty() @MaxLength(200)
  descriptionColumn: string;

  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200)
  amountColumn?: string;

  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200)
  debitColumn?: string;

  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200)
  creditColumn?: string;

  @IsOptional() @IsIn(['DMY'])
  dateFormat?: 'DMY';
}

export class PreviewCsvImportDto {
  @IsString()
  @IsNotEmpty()
  accountId: string;

  /** JSON-encoded CsvMappingDto: multipart forms only carry strings. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  mapping?: string;
}

export class ConfirmCsvRowDto {
  @IsInt() @Min(1) @Max(MAX_CSV_ROWS + 1)
  rowNumber: number;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date: string;

  @IsString() @IsNotEmpty() @MaxLength(MAX_DESCRIPTION_LENGTH)
  description: string;

  @IsInt()
  amountCents: number;

  @IsOptional() @IsInt() @Min(0) @Max(MAX_CSV_ROWS)
  occurrence?: number;
}

export class ConfirmCsvImportDto {
  @IsString()
  @IsNotEmpty()
  accountId: string;

  @IsArray()
  @ArrayMaxSize(MAX_CSV_ROWS)
  @ValidateNested({ each: true })
  @Type(() => ConfirmCsvRowDto)
  rows: ConfirmCsvRowDto[];
}

interface UploadedCsv {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

const CSV_MIME_TYPES = new Set([
  'text/csv', 'application/csv', 'text/plain', 'application/vnd.ms-excel', 'application/octet-stream',
]);

function parseMapping(raw: string | undefined): CsvColumnMapping | undefined {
  if (raw === undefined || raw === '') return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new BadRequestException('La correspondance des colonnes doit être un JSON valide.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new BadRequestException('La correspondance des colonnes est invalide.');
  const dto = plainToInstance(CsvMappingDto, parsed);
  const problems = validateSync(dto, { whitelist: true, forbidNonWhitelisted: true });
  if (problems.length) throw new BadRequestException('La correspondance des colonnes est invalide.');
  return dto;
}

function requireCsvFile(file: UploadedCsv | undefined): Buffer {
  if (!file?.buffer) throw new BadRequestException('Un fichier CSV est obligatoire.');
  const looksLikeCsv = /\.csv$/i.test(file.originalname ?? '') || /^(text\/csv|application\/csv)$/i.test(file.mimetype ?? '');
  if (!looksLikeCsv || !CSV_MIME_TYPES.has((file.mimetype ?? '').toLowerCase())) {
    throw new BadRequestException('Seuls les fichiers CSV sont acceptés.');
  }
  return file.buffer;
}

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

function clampLimit(raw: unknown): number {
  const n = parseInt(String(raw), 10);
  if (!Number.isFinite(n) || n < 1) return DEFAULT_LIMIT;
  return Math.min(n, MAX_LIMIT);
}

function clampOffset(raw: unknown): number {
  const n = parseInt(String(raw), 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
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

  private ownerWhere(req: any, householdId: string | undefined) {
    return resolveOwnerWhere(this.accessService, req.user.userId, householdId);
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
      limit: clampLimit(limit),
      offset: clampOffset(offset),
    });
  }

  @Get(':id')
  async get(@Param('id') id: string, @Request() req: any, @Headers('x-household-id') householdId: string | undefined) {
    return this.transactionsService.getById(id, await this.where(req, householdId));
  }

  @Post('import/preview')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_CSV_BYTES, files: 1 } }))
  async previewImport(
    @UploadedFile() file: UploadedCsv | undefined,
    @Body() dto: PreviewCsvImportDto,
    @Request() req: any,
    @Headers('x-household-id') householdId: string | undefined,
  ) {
    // Authorization first: a caller who cannot import must learn nothing about the file or the account.
    const ownerWhere = await this.ownerWhere(req, householdId);
    await this.transactionsService.assertCanImport(dto.accountId, ownerWhere);
    const input = requireCsvFile(file);
    return this.transactionsService.previewCsvImport(dto.accountId, input, parseMapping(dto.mapping), ownerWhere);
  }

  @Post('import/confirm')
  async confirmImport(
    @Body() dto: ConfirmCsvImportDto,
    @Request() req: any,
    @Headers('x-household-id') householdId: string | undefined,
  ) {
    return this.transactionsService.confirmCsvImport(dto.accountId, dto.rows, await this.ownerWhere(req, householdId));
  }

  @Post()
  async create(
    @Body() dto: CreateTransactionDto,
    @Request() req: any,
    @Headers('x-household-id') householdId: string | undefined,
  ) {
    return this.transactionsService.createManual(dto, await this.ownerWhere(req, householdId));
  }

  @Patch(':id/category')
  async updateCategory(
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
    @Request() req: any,
    @Headers('x-household-id') householdId: string | undefined,
  ) {
    return this.transactionsService.updateCategory(id, dto.categoryId, await this.ownerWhere(req, householdId));
  }

  @Delete(':id')
  async delete(@Param('id') id: string, @Request() req: any, @Headers('x-household-id') householdId: string | undefined) {
    return this.transactionsService.delete(id, await this.ownerWhere(req, householdId));
  }

  @Post(':id/tags/:tagId')
  async addTag(
    @Param('id') id: string,
    @Param('tagId') tagId: string,
    @Request() req: any,
    @Headers('x-household-id') householdId: string | undefined,
  ) {
    return this.transactionsService.addTag(id, tagId, await this.ownerWhere(req, householdId));
  }

  @Delete(':id/tags/:tagId')
  async removeTag(
    @Param('id') id: string,
    @Param('tagId') tagId: string,
    @Request() req: any,
    @Headers('x-household-id') householdId: string | undefined,
  ) {
    return this.transactionsService.removeTag(id, tagId, await this.ownerWhere(req, householdId));
  }
}
