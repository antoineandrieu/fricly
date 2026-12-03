import { Body, Controller, Delete, Get, Headers, Param, Patch, Post, Request, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsNotEmpty, IsNumber, IsString, Min } from 'class-validator';
import { AuthGuard } from '@nestjs/passport';
import { AccessService } from '../../application/use-cases/access.service';
import { AssetsService } from '../../application/use-cases/assets.service';
import { requireHouseholdHeader } from './household-scope';

export class SaveAssetDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsIn(['PEA', 'LIFE_INSURANCE', 'REAL_ESTATE', 'CREDIT', 'OTHER'])
  kind!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsDateString()
  valuedAt!: string;
}

@Controller('assets')
@UseGuards(AuthGuard('jwt'))
export class AssetsController {
  constructor(
    private assetsService: AssetsService,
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
    return this.assetsService.get(householdId, this.accessService.accessibleAccountWhere(req.user.userId, householdId));
  }

  @Post()
  async create(@Body() dto: SaveAssetDto, @Request() req: any, @Headers('x-household-id') header?: string) {
    return this.assetsService.create(await this.writer(req, header), dto);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: SaveAssetDto, @Request() req: any, @Headers('x-household-id') header?: string) {
    return this.assetsService.update(id, await this.writer(req, header), dto);
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Request() req: any, @Headers('x-household-id') header?: string) {
    await this.assetsService.remove(id, await this.writer(req, header));
  }
}
