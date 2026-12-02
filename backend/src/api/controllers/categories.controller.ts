import { Controller, Get, Post, Body, UseGuards, Request, Headers } from '@nestjs/common';
import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { AuthGuard } from '@nestjs/passport';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AccessService } from '../../application/use-cases/access.service';
import { requireHouseholdHeader } from './household-scope';

export class CreateCategoryDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsOptional()
  @IsString()
  icon?: string;

  @IsOptional()
  @IsString()
  color?: string;

  @IsOptional()
  @IsIn(['DEBIT', 'CREDIT'])
  type?: string;
}

export class CreateTagDto {
  @IsString()
  @IsNotEmpty()
  name: string;
}

@Controller('categories')
@UseGuards(AuthGuard('jwt'))
export class CategoriesController {
  constructor(
    private prisma: PrismaService,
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
    await this.reader(req, header);
    return this.prisma.category.findMany({ orderBy: { name: 'asc' } });
  }

  @Post()
  async create(@Body() dto: CreateCategoryDto, @Request() req: any, @Headers('x-household-id') header?: string) {
    await this.writer(req, header);
    return this.prisma.category.create({
      data: {
        name: dto.name,
        icon: dto.icon || '📦',
        color: dto.color || '#6366f1',
        type: (dto.type as any) || 'DEBIT',
        isDefault: false,
      },
    });
  }
}

@Controller('tags')
@UseGuards(AuthGuard('jwt'))
export class TagsController {
  constructor(
    private prisma: PrismaService,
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
    const householdId = await this.reader(req, header);
    return this.prisma.tag.findMany({ where: { householdId }, orderBy: { name: 'asc' } });
  }

  @Post()
  async create(@Body() dto: CreateTagDto, @Request() req: any, @Headers('x-household-id') header?: string) {
    const householdId = await this.writer(req, header);
    return this.prisma.tag.create({
      data: { name: dto.name, householdId },
    });
  }
}