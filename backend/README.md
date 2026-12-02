# Fricly backend

NestJS + Prisma (PostgreSQL) API. See the root [README](../README.md), section **Family account sharing**: roles and visibility, backup-first migration, manual multi-user verification, invite links (copy-only, no SMTP in V1).

## Commands

```bash
npm install
npx prisma migrate deploy      # apply migrations (back up the database first)
npm run prisma:seed            # demo data
npm run start:dev
npm test -- --runInBand        # DB-backed suites are skipped without env vars
npm run build
```

## Real-database end-to-end test

`src/api/controllers/family-sharing.e2e.spec.ts` runs the whole Nest app against PostgreSQL. It is gated by `E2E_DATABASE_URL` and **wipes the `public` schema** of that database (the name must contain `e2e`).

```bash
docker run -d --name fricly-e2e -e POSTGRES_PASSWORD=e2e -e POSTGRES_DB=e2e -p 127.0.0.1:54329:5432 postgres:16-alpine
E2E_DATABASE_URL=postgresql://postgres:e2e@127.0.0.1:54329/e2e npx jest --runInBand family-sharing.e2e
docker stop fricly-e2e && docker rm fricly-e2e
```

The same file also covers manual CSV import (`POST /transactions/import/preview` and `/confirm`): preview writes nothing, a re-import creates no duplicates, concurrent confirmations create each row once, and viewers, non-guardian admins and foreign households get `404`. It needs the same disposable `E2E_DATABASE_URL`; never point it at the compose database or its volume. Use throwaway CSV content only.
