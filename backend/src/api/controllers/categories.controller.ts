import { Controller, Get, Post, Body, UseGuards, Request } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { HouseholdsService } from '../../application/use-cases/households.service';

class CreateCategoryDto {
  name: string;
  icon?: string;
  color?: string;
  type?: string;
}

class CreateTagDto {
  name: string;
}

@Controller('categories')
@UseGuards(AuthGuard('jwt'))
export class CategoriesController {
  constructor(
    private prisma: PrismaService,
    private householdsService: HouseholdsService,
  ) {}

  private async getHouseholdId(req: any): Promise<string> {
    const household = await this.householdsService.getHouseholdByUserId(req.user.userId);
    if (!household) throw new Error('No household found');
    return household.id;
  }

  @Get()
  async list() {
    return this.prisma.category.findMany({ orderBy: { name: 'asc' } });
  }

  @Post()
  async create(@Body() dto: CreateCategoryDto) {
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
    return this.prisma.tag.findMany({ where: { householdId }, orderBy: { name: 'asc' } });
  }

  @Post()
  async create(@Body() dto: CreateTagDto, @Request() req: any) {
    const householdId = await this.getHouseholdId(req);
    return this.prisma.tag.create({
      data: { name: dto.name, householdId },
    });
  }
}