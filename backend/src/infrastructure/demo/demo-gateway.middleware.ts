import { Injectable, NestMiddleware, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { NextFunction, Request, Response } from 'express';
import { readDemoCookie } from './demo-session.controller';
import { DemoSessionService } from './demo-session.service';
import { DemoWorkspaceService } from './demo-workspace.service';

/** Never reachable in the demo runtime, whatever the method: real auth, invitations by token, arbitrary CSV. */
const DENIED = [/^\/auth(\/|$)/, /^\/invites(\/|$)/, /^\/transactions\/import(\/|$)/];

/** Explicit gateway allowlist: path -> permitted methods. Everything else is a 404. */
const ALLOWED: Array<[RegExp, string[] | '*']> = [
  [/^\/demo\/session$/, ['POST']],
  [/^\/demo\/me$/, ['GET']],
  [/^\/demo\/(reset|import-example)$/, ['POST']],
  [/^\/households$/, ['GET']],
  [/^\/households\/[^/]+(\/(members|invites|guardians))?$/, ['GET']],
  [/^\/households\/[^/]+\/invites$/, ['POST']],
  [/^\/households\/[^/]+\/invites\/[^/]+$/, ['DELETE']],
  // Categories are shared by every workspace: read-only.
  [/^\/categories(\/|$)/, ['GET']],
  // Bank connections run on the in-process mock adapter (the demo runtime forces it).
  [/^\/(connections|accounts|transactions|budgets|savings|tags|forecast|insights|recurring|scenarios|assets)(\/|$)/, '*'],
];

/**
 * Derives identity from the demo cookie only. Any caller-supplied Authorization or household
 * header is discarded and replaced with the session's own values.
 */
@Injectable()
export class DemoGatewayMiddleware implements NestMiddleware {
  constructor(
    private readonly sessions: DemoSessionService,
    private readonly workspaces: DemoWorkspaceService,
    private readonly jwt: JwtService,
  ) {}

  async use(req: Request, res: Response, next: NextFunction) {
    try {
      const path = req.originalUrl.split('?')[0].replace(/\/+$/, '') || '/';
      const permitted = ALLOWED.some(([re, methods]) => re.test(path) && (methods === '*' || methods.includes(req.method)));
      if (DENIED.some((re) => re.test(path)) || !permitted) throw new NotFoundException();

      delete req.headers.authorization;
      delete req.headers['x-household-id'];
      if (path === '/demo/session') return next();

      const session = await this.sessions.resolve(readDemoCookie(req));
      if (!session) throw new UnauthorizedException('Session démo absente ou expirée.');
      req.headers.authorization = `Bearer ${this.jwt.sign({ sub: session.userId, email: 'demo@demo.invalid' }, { expiresIn: '5m' })}`;
      req.headers['x-household-id'] = session.householdId;

      if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        // One write at a time per workspace, so a reset never interleaves with other writes.
        const release = await this.workspaces.locks.acquire(session.householdId);
        const safety = setTimeout(release, 60_000);
        const done = () => { clearTimeout(safety); release(); };
        res.once('close', done);
        try {
          if (!path.startsWith('/demo/')) await this.workspaces.assertWithinQuota(session.householdId);
        } catch (e) {
          done();
          throw e;
        }
      }
      next();
    } catch (e) {
      next(e);
    }
  }
}
