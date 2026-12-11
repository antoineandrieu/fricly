# Fricly - Personal Finance Tracker

<p align="center">
  <img src="https://via.placeholder.com/150x50?text=Fricly" alt="Fricly Logo" />
</p>

Fricly is an open-source, self-hostable, multi-user personal finance tracker. Track transactions, budgets, and gain spending insights for individuals and shared households.

---

## ✨ Features

- **Multi-User Households**: Invite family members with role-based permissions (Admin, Member, Child)
- **Bank Integration**: Provider-neutral `BankingProvider` contract; mock mode by default, experimental Enable Banking adapter
- **Transaction Tracking**: Manual CSV import with preview, or idempotent sync per bank connection
- **Category & Tags**: Organize spending with categories and custom tags
- **Budgeting**: Set monthly/weekly/yearly budgets per category
- **Spending Insights**: 
  - Overspending detection
  - Anomaly detection
  - Health score & alerts
- **Dashboard**: Month-by-month overview for the active household: total balance, income and expenses, six-month chart, budgets, recent transactions. French interface, optional clearly-marked demo mode

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    PRESENTATION LAYER                        │
│  Next.js Dashboard, Transaction Views, Budget Management   │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    APPLICATION LAYER                         │
│  Use Cases: SyncTransactions, CreateBudget, GetInsights    │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      DOMAIN LAYER                            │
│  Entities: User, Household, Account, Transaction, Budget   │
│  Services: BudgetCalculator, InsightGenerator, Categorizer │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                   INTEGRATION LAYER                          │
│  BankingProvider: MockAdapter (default) ←→ Enable Banking  │
└─────────────────────────────────────────────────────────────┘
```

---

## 🚀 Quick Start

### Prerequisites

- Docker & Docker Compose
- Node.js 20+ (for local development)

### 1. Clone & Start

```bash
git clone https://github.com/antoineandrieu/fricly.git
cd fricly
docker compose up --build
```

One command starts everything: Postgres, a one-shot `db-init` service (schema + demo seed, safe to rerun), the backend (waits for `db-init`), then the frontend. Postgres is not published on the host. Reset with `docker compose down -v`.

**Development with autoreload.** The overlay mounts your source, runs `nest start --watch` for the API and `next dev` for the frontend (file polling is enabled so it works on macOS and Windows):

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

Add `-f docker-compose.override.yml` between the two files to also load your local Enable Banking credentials. Passing `-f` disables the automatic loading of the override file. Edits to `frontend/src` and `backend/src` reload in a few seconds. Changing `package.json` or the Prisma schema still needs `--build`.

### 2. Access the App

- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:3001

### 3. Demo Credentials

```
Email: alice@fricly.com
Password: password123
```

---

## 📋 Configuration

### Environment Variables

Create a `.env` file in the root:

```env
# Backend
DATABASE_URL=postgresql://fricly:fricly@postgres:5432/fricly
JWT_SECRET=your-super-secret-jwt-key
JWT_EXPIRES_IN=7d

# Public signup is closed by default (POST /auth/register returns 403).
# Login and invite acceptance for existing accounts are unaffected.
# Reopen it explicitly on the backend with exactly:
# PUBLIC_SIGNUP_ENABLED=true

# Experimental Enable Banking provider (server-only)
BANKING_PROVIDER=mock
ENABLE_BANKING_ENABLED=false
# ENABLE_BANKING_CREDENTIALS_PATH=/run/secrets/enable-banking-credentials.json
# ENABLE_BANKING_REDIRECT_URL=http://localhost:3000/dashboard/accounts
# ENABLE_BANKING_ASPSP_NAME=BoursoBank
# ENABLE_BANKING_ASPSP_COUNTRY=FR

# Frontend
NEXT_PUBLIC_API_URL=http://localhost:3001

# Server-only URL used by Next.js for /api/demo/* (never expose it as NEXT_PUBLIC_*).
# Point it at the isolated demo proxy from docker-compose.demo.yml.
DEMO_BACKEND_URL=http://127.0.0.1:3101
```

---

## 🔧 Development

### Local Development (without Docker)

**Backend:**
```bash
cd backend
npm install
npx prisma db push
npm run prisma:seed
npm run start:dev
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev
```

### Desktop (Tauri)

Native window onto a Fricly server that is already running. It does not bundle Postgres or the API.

```bash
docker compose up --build
cd desktop
npm install
npm run tauri dev
```

The window opens `http://localhost:3000` when that port answers. **Fricly → Changer de serveur…** stores another address. `npm run tauri build` produces the packaged app under `desktop/src-tauri/target/release/bundle`.

---

## 👨‍👩‍👧 Family account sharing

### Roles & visibility

| Level | Role | What it means |
|-------|------|---------------|
| Household | `ADMIN` | Manages members, invites and guardians. Sees only accounts they have access to. |
| Household | `MEMBER` | Regular adult member. |
| Household | `VIEWER` | Read-only household role (budgets, tags, categories). It exists in the data model but **cannot be invited or added through the API** (invites accept only `MEMBER` or `CHILD`). |
| Household | `CHILD` | Child member; accounts they own are also visible/manageable by their guardians. |
| Account | `OWNER` | Reads and writes the account and its transactions, manages sharing. An account always keeps at least one owner (a joint account has several). |
| Account | `VIEWER` | Read-only on the account and its transactions. |

- Being in a household reveals **no** account by itself. Visibility comes only from an account access row, or from being a guardian (household `ADMIN`) of a `CHILD` who owns it.
- A second admin who is not the child's guardian does not see the child's accounts. A guardian link never exposes an adult's *individual* accounts. The one exception is a **joint account**: if a `CHILD` is one of its `OWNER`s, every current guardian (household `ADMIN`) of that child gets full owner-level access (view and manage), even when an adult also owns the account. Add a child as co-owner only if their guardians should see and manage the account.
- Budgets, tags and categories use `X-Household-Id` too. `ADMIN` and `MEMBER` may read and write; `CHILD` and `VIEWER` may only read (writes return 404). Removing a member deletes their account access and guardian links in that household only, and is refused (409) if it would leave an account without an owner or the household without an admin.
- Every request carries `X-Household-Id`; dashboards, trends and net worth are computed per household and per caller, never across households.
- New synced accounts get exactly one `OWNER`: the user who triggered the sync. Syncing never changes the access of existing accounts.
- Invitations: the API returns a one-time token that the admin copies and sends by hand (**copy-only in V1, no SMTP yet**). Only the SHA-256 hash is stored. Invites expire after 7 days, can be revoked, are single-use and only work for the invited email. Accepting one creates a membership but grants access to **no** existing account.

### Migrating an existing database

The `20261130160000_family_account_sharing` migration adds per-account access rows.

1. **Back up PostgreSQL first** (e.g. `pg_dump -Fc "$DATABASE_URL" > fricly-before-sharing.dump`). Test the restore on a scratch database.
2. Apply it: `cd backend && npx prisma migrate deploy`.
3. Legacy accounts get `OWNER` = the **oldest `ADMIN`** of their household. **The migration aborts if any account belongs to a household with no `ADMIN`**; fix the data (promote a member to `ADMIN`) and rerun.
4. Rollback = restore the backup; there is no down migration.
5. **If the migration fails** (e.g. the missing-`ADMIN` check), it aborts inside its own transaction, so nothing is applied but Prisma records it as failed and blocks later deploys. Fix the data, then run `npx prisma migrate resolve --rolled-back 20261130160000_family_account_sharing` and `npx prisma migrate deploy` again.

### Running the tests

```bash
cd backend && npm test -- --runInBand && npm run build
cd frontend && npm test && npm run build
```

**Real-database end-to-end test** (authorization boundary, real Prisma filters, Serializable transactions). It is skipped unless `E2E_DATABASE_URL` is set. It **wipes the `public` schema** and runs `prisma migrate deploy`, so use a disposable database whose name contains `e2e` (the test refuses otherwise). Requires `psql`.

```bash
docker run -d --name fricly-e2e -e POSTGRES_PASSWORD=e2e -e POSTGRES_DB=e2e \
  -p 127.0.0.1:54329:5432 postgres:16-alpine
sleep 5
cd backend
E2E_DATABASE_URL=postgresql://postgres:e2e@127.0.0.1:54329/e2e \
  npx jest --runInBand family-sharing.e2e
docker stop fricly-e2e && docker rm fricly-e2e
```

The env-gated migration test works the same way with `MIGRATION_TEST_DATABASE_URL`.

### Manual multi-user verification

1. Register three users (A, B, C). As A create a household, add B (`MEMBER`) and C (`CHILD`), and make A a guardian of C.
2. As A, sync the mock connection: A owns the new accounts, B and C see none.
3. As A, share one account with B as `VIEWER`: B sees it read-only (creating/editing/deleting transactions and changing sharing return 404). Make B a second `OWNER` of a joint account.
4. As C, own an account: A (guardian) sees it, another admin does not.
5. Revoke B's access: B gets 404 on the account immediately.
6. Try removing the last owner of an account: rejected.
7. Switch households in the UI: totals only reflect the active household.
8. Invite an unregistered email: copy the link, register with that email, open the link. The new member sees no existing account until one is shared.

---

## 📥 Manual CSV import

Fricly works without any bank connection: import an export from your bank's website.

1. **Transactions → Importer un CSV**, choose the account, then the `.csv` file (5 MB and 10,000 rows maximum).
2. **Check the preview.** Fricly proposes the date, description and amount (or debit/credit) columns; correct them if needed. Nothing is saved yet.
3. **Deselect** any line you do not want. Lines with a problem are flagged and must be deselected before you can confirm.
4. **Confirm.** The summary shows what was imported, which duplicates were skipped and how many lines were in error.

What is accepted:

- Delimiters `,` `;` or tab, UTF-8 or Windows-1252 text.
- Dates as `DD/MM/YYYY`, `DD-MM-YYYY` or `YYYY-MM-DD`. A date like `01/02/2026` is ambiguous on its own: Fricly asks you to confirm day-first (`JJ/MM/AAAA`) instead of guessing, unless another date in the file (such as `31/01/2026`) already settles it.
- Amounts as one signed column or as separate debit and credit columns, with `,` or `.` decimals, spaces or a single `.` / `,` followed by exactly three digits as thousands separators (`1.234` is read as 1,234.00; at most two decimals are accepted), parentheses for negatives, and a currency symbol or code (`1 234,56 €`, `EUR 1,234.56`, `(42.50)`).

Behaviour to know:

- **Duplicates:** importing the same file again creates nothing new. Two genuinely identical lines in one file are both kept.
- **Who can import:** the account's owner, or the guardian of a child's account. Read-only viewers cannot.
- **Currency:** imported transactions take the currency of the account you import into; the file's own currency symbols are ignored.
- **Imported transactions** are uncategorised and untagged; categorise them afterwards.
- **Privacy:** the file is read to build the preview and then discarded. Fricly stores only the transactions you confirm, never the CSV.
- Enable Banking stays optional and independent from this feature.

## 🏠 Landing and public demo

- `/` is the public landing page. **Se connecter** opens `/login`; **Essayer la démo** opens `/demo`. A signed-in visitor is redirected to `/dashboard`.
- `/demo` is the interactive, anonymous dashboard: it reuses all ten signed-in screens with one isolated fictional workspace per browser session. Changes survive reloads and the persistent banner can restore the initial sample data after confirmation.
- A demo workspace expires 24 hours after creation; browsing and resetting do not extend that deadline. Returning after expiry creates a fresh workspace and displays an expiry notice. The demo database is ephemeral, so a runtime restart can also replace a workspace and is reported separately.
- CSV upload is disabled in public demo mode. **Importer l’exemple Fricly** imports only the bundled sample through the normal transaction import path. Banking is forced to the mock adapter and invitations remain database-only; no bank request or email is sent.
- The Next.js deployment must expose `/demo` and `/api/demo/*` on the same public origin. Set the server-only `DEMO_BACKEND_URL` to the loopback demo proxy; never publish that proxy directly or put its URL in `NEXT_PUBLIC_*`. The legacy standalone entry at `landing/demo/index.html` redirects to the deployed public route `https://fricly.com/demo`.
- Run the isolated services separately with `docker compose -f docker-compose.demo.yml`; do not merge them with the production Compose project. See `docs/demo-runtime.md` for topology, disposable credentials, limits and verification.

### Brand assets

- `frontend/public/brand/` supplies the web app with logos, illustrations and category icons. The category icon manifest and Lucide license live alongside the icons.
- `landing/` contains the standalone site's logos, favicons and social preview. The mobile and desktop launchers use the icons in their respective app directories.
- `brand-exports/` and `fricly-kit-de-marque.zip` are the distribution kit; `generated_images/` holds artwork sources, not runtime assets.

## 📊 Dashboard overview

`/dashboard` shows one month at a time for the **active household**, restricted to the accounts the caller can see (same rules as everywhere else).

- **Month picker**: previous/next month, never beyond the current one. Each month calls `GET /insights/dashboard?month=YYYY-MM` with `X-Household-Id`. A malformed month returns 400; a missing or foreign household returns 404.
- **Data states**: loading, error (with *Réessayer*), empty and unavailable are distinct. `0,00 €` is a real value; *Pas disponible pour le moment.* means the data cannot be computed. Nothing is ever shown as a fake zero. The month opens with one sentence: what is left after expenses, or by how much expenses exceed income.
- **Currency**: amounts use the currency of the visible accounts and are formatted in `fr-FR`. The snapshot has no currency conversion: it uses the first visible account's currency, so a multi-currency household needs a reference currency decision first.
- **Budgets**: labelled *Dans le budget*, *Proche de la limite* or *Budget dépassé*, never by colour alone.
- **Demo mode**: *Voir un exemple* swaps in fictional figures (balance 8 420 €, income 4 850 €, expenses 3 275 €) under a persistent banner. It makes no API call, writes nothing and is never mixed with real data. *Revenir à mes données* goes back.
- **Navigation**: persistent sidebar from 1024 px (logo, household selector, icon navigation, Family, user card with sign-out); on smaller screens a burger opens the same navigation in a drawer (closes with Escape, the backdrop or a link). Layout checked at 320, 768 and 1280 px.
- **Language**: the interface and the API error messages are in French (`lang="fr"`).

The balance stays visible when the sync is old. `asOf` is the oldest `lastSyncAt` among the accounts the caller can see. It is marked *Synchronisation ancienne* when that date is more than 7 days ago, or when one of those accounts has never been synced (*Pas encore synchronisé* if none have a date). A hidden account does not affect the date.

The dashboard month, the balance and its sync date are checked against a real PostgreSQL database in `family-sharing.e2e.spec.ts` (skipped unless `E2E_DATABASE_URL` is set).

## 📁 Project Structure

```
fricly/
├── docker-compose.yml          # Docker Compose configuration
├── backend/
│   ├── src/
│   │   ├── domain/             # Domain entities & services
│   │   ├── integration/        # BankingProvider contract, Mock + Enable Banking adapters
│   │   ├── application/        # Use cases
│   │   ├── infrastructure/     # Prisma, Auth, Config
│   │   └── api/               # REST controllers
│   ├── prisma/
│   │   ├── schema.prisma       # Database schema
│   │   └── seed.ts            # Demo data seeder
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── app/               # Next.js pages
│   │   ├── components/         # React components
│   │   ├── hooks/              # Custom hooks
│   │   ├── lib/               # API client
│   │   └── types/             # TypeScript types
│   └── package.json
├── desktop/                    # Tauri window onto the running Fricly server
└── README.md
```

---

## 🔌 Experimental Enable Banking

Fricly defaults to `BANKING_PROVIDER=mock`. The experimental `enable-banking` option talks to [Enable Banking](https://enablebanking.com) from the backend only.

1. Register an application on Enable Banking and keep the private key outside Git.
2. Write `enable-banking-credentials.json` (git-ignored):

```json
{
  "applicationId": "<application id>",
  "privateKey": "<PEM private key>"
}
```

`privateKeyPath` can point at a PEM file instead of inlining `privateKey`.
3. Mount that file read-only into the backend container (a `docker-compose.override.yml` with `volumes: ["./enable-banking-credentials.json:/run/secrets/enable-banking-credentials.json:ro"]`).
4. Set `BANKING_PROVIDER=enable-banking`, `ENABLE_BANKING_ENABLED=true`, and `ENABLE_BANKING_CREDENTIALS_PATH` to the in-container path. Set `ENABLE_BANKING_REDIRECT_URL`, `ENABLE_BANKING_ASPSP_NAME` and `ENABLE_BANKING_ASPSP_COUNTRY` before starting a bank authorization.
5. Restart the backend. Sync reads the Enable Banking session id stored as `providerConnectionId`, then the booked balance and the last 90 days of booked transactions.

Never commit credentials, place them in `NEXT_PUBLIC_*`, or expose their path to the browser. This integration is experimental and must not be enabled in Fricly Cloud without explicit provider approval.

---

## 🛠️ API Endpoints

| Endpoint | Description |
|----------|-------------|
| `POST /auth/register` | Register new user |
| `POST /auth/login` | Login |
| `POST /households` | Create household |
| `GET /accounts` | List accounts |
| `GET /transactions` | List transactions |
| `GET /connections` | List bank connections |
| `POST /connections/:id/sync` | Manual, idempotent sync (returns status + counters only) |
| `GET /budgets` | List budgets |
| `POST /budgets` | Create budget |
| `GET /insights/dashboard?month=YYYY-MM` | Month snapshot for the active household (balance, flows, six-month trend, budgets, recent transactions) |
| `GET /insights/overview` | Legacy overview data |
| `GET /insights` | Spending insights |

---

## 📊 Demo Data

The seed script creates:

- 2 demo users (alice@fricly.com, bob@fricly.com)
- 1 household "Smith Family"
- 1 mock bank connection with 2 accounts
- 50+ transactions across 3 months
- 5 category budgets
- Sample insights

---

## 🧩 Tech Stack

| Component | Technology |
|-----------|------------|
| Frontend | Next.js 14, React, Tailwind, Recharts |
| Backend | NestJS, TypeScript |
| Database | PostgreSQL, Prisma ORM |
| Auth | JWT, bcrypt |
| Docker | Docker Compose |
| Desktop | Tauri 2 (native window on the running server) |

---

## 📝 License

MIT License - feel free to use, modify, and distribute.

---

## 🤝 Contributing

Contributions welcome! Please open an issue or submit a PR.
