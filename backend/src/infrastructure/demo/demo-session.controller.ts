import { BadRequestException, Body, Controller, Get, Headers, HttpCode, Post, Req, Request, Res, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { Request as ExpressRequest, Response } from 'express';
import { DemoSessionService } from './demo-session.service';
import { DemoWorkspaceService } from './demo-workspace.service';
import { DEMO_COOKIE } from './demo.config';

export function readDemoCookie(req: ExpressRequest): string {
  const header = req.headers.cookie ?? '';
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === DEMO_COOKIE) return rest.join('=');
  }
  return '';
}

@Controller('demo')
export class DemoSessionController {
  constructor(
    private readonly sessions: DemoSessionService,
    private readonly workspaces: DemoWorkspaceService,
  ) {}

  @Post('session')
  async open(@Req() req: ExpressRequest, @Res({ passthrough: true }) res: Response) {
    const current = readDemoCookie(req);
    const existing = current ? await this.sessions.resolve(current) : null;
    if (existing) {
      return { expiresAt: existing.expiresAt.toISOString(), replacedExpiredSession: false, replacedLostSession: false };
    }
    const state = current ? await this.sessions.classify(current) : 'unknown';
    const replacedExpiredSession = state === 'expired';
    const replacedLostSession = state === 'lost';
    const { token, expiresAt } = await this.sessions.create(req.ip ?? 'unknown');
    res.cookie(DEMO_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      expires: expiresAt,
    });
    return { expiresAt: expiresAt.toISOString(), replacedExpiredSession, replacedLostSession };
  }

  /** Who the session is: lets the shared screens know the caller's own member row. */
  @Get('me')
  @UseGuards(AuthGuard('jwt'))
  me(@Request() req: any) {
    return { id: req.user.userId, name: 'Démo' };
  }

  /** Identity and household come from the gateway (session cookie), never from the caller. */
  @Post('reset')
  @HttpCode(204)
  @UseGuards(AuthGuard('jwt'))
  async reset(@Request() req: any, @Headers('x-household-id') householdId: string, @Body() body: { confirm?: unknown } | undefined) {
    if (body?.confirm !== true) throw new BadRequestException('La réinitialisation doit être confirmée.');
    await this.workspaces.reset(householdId, req.user.userId);
  }

  /** Imports the bundled sample CSV. Accepts no file or content. */
  @Post('import-example')
  @UseGuards(AuthGuard('jwt'))
  async importExample(@Request() req: any, @Headers('x-household-id') householdId: string) {
    return this.workspaces.importExample(householdId, req.user.userId);
  }
}
