import { Injectable, NestMiddleware, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { NextFunction, Request, Response } from 'express';
import { readDemoCookie } from './demo-session.controller';
import { DemoSessionService } from './demo-session.service';

/** Explicit gateway allowlist: path prefix -> permitted methods. Everything else is a 404. */
const ALLOWED: Array<[RegExp, string[] | '*']> = [
  [/^\/demo\/session$/, ['POST']],
  [/^\/households(\/|$)/, ['GET']],
  [/^\/(accounts|transactions|budgets|savings|categories|tags|forecast|insights|recurring|scenarios|assets)(\/|$)/, '*'],
];

/**
 * Derives identity from the demo cookie only. Any caller-supplied Authorization or household
 * header is discarded and replaced with the session's own values.
 */
@Injectable()
export class DemoGatewayMiddleware implements NestMiddleware {
  constructor(
    private readonly sessions: DemoSessionService,
    private readonly jwt: JwtService,
  ) {}

  async use(req: Request, _res: Response, next: NextFunction) {
    try {
      const path = req.originalUrl.split('?')[0].replace(/\/+$/, '') || '/';
      const rule = ALLOWED.find(([re]) => re.test(path));
      if (!rule || (rule[1] !== '*' && !rule[1].includes(req.method))) throw new NotFoundException();

      delete req.headers.authorization;
      delete req.headers['x-household-id'];
      if (path === '/demo/session') return next();

      const session = await this.sessions.resolve(readDemoCookie(req));
      if (!session) throw new UnauthorizedException('Session démo absente ou expirée.');
      req.headers.authorization = `Bearer ${this.jwt.sign({ sub: session.userId, email: 'demo@demo.invalid' }, { expiresIn: '5m' })}`;
      req.headers['x-household-id'] = session.householdId;
      next();
    } catch (e) {
      next(e);
    }
  }
}
