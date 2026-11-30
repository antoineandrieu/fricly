import { Controller, Param, Post, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { HouseholdsService } from '../../application/use-cases/households.service';

@Controller('invites')
@UseGuards(AuthGuard('jwt'))
export class InvitesController {
  constructor(private householdsService: HouseholdsService) {}

  @Post(':token/accept')
  accept(@Param('token') token: string, @Request() req: any) {
    return this.householdsService.acceptInvite(token, req.user.userId);
  }
}
