import { Controller, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { DemoSessionService } from './demo-session.service';
import { DEMO_COOKIE } from './demo.config';

export function readDemoCookie(req: Request): string {
  const header = req.headers.cookie ?? '';
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === DEMO_COOKIE) return rest.join('=');
  }
  return '';
}

@Controller('demo')
export class DemoSessionController {
  constructor(private readonly sessions: DemoSessionService) {}

  @Post('session')
  async open(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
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
}
