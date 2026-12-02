import { NestExpressApplication } from '@nestjs/platform-express';

/**
 * A confirmed CSV import posts up to 10,000 rows as JSON (about 1.2 MB), well over
 * Express's 100 KB default. Shared by main.ts and the end-to-end suite so both run the same limit.
 */
export const JSON_BODY_LIMIT = '2mb';

export function applyHttpLimits(app: NestExpressApplication) {
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT });
}
