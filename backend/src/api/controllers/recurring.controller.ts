import { Controller, Get, Headers, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AccessService } from '../../application/use-cases/access.service';
import { RecurringService } from '../../application/use-cases/recurring.service';
import { requireHouseholdHeader } from './household-scope';

@Controller('recurring')
@UseGuards(AuthGuard('jwt'))
export class RecurringController {
  constructor(
    private recurringService: RecurringService,
    private accessService: AccessService,
  ) {}

  @Get()
  async list(@Request() req: any, @Headers('x-household-id') header?: string) {
    const householdId = requireHouseholdHeader(header);
    await this.accessService.requireHouseholdMember(req.user.userId, householdId);
    return this.recurringService.get(
      householdId,
      this.accessService.accessibleAccountWhere(req.user.userId, householdId),
    );
  }
}
