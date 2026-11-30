# Fricly - Personal Finance Tracker

<p align="center">
  <img src="https://via.placeholder.com/150x50?text=Fricly" alt="Fricly Logo" />
</p>

Fricly is an open-source, self-hostable, multi-user personal finance tracker. Track transactions, budgets, and gain spending insights for individuals and shared households.

---

## ✨ Features

- **Multi-User Households**: Invite family members with role-based permissions (Admin, Member, Viewer)
- **Bank Integration**: Provider-neutral `BankingProvider` contract; mock mode by default, experimental self-hosted open-banking.io adapter (BYOOB)
- **Transaction Tracking**: Manual, idempotent sync per bank connection
- **Category & Tags**: Organize spending with categories and custom tags
- **Budgeting**: Set monthly/weekly/yearly budgets per category
- **Spending Insights**: 
  - Overspending detection
  - Anomaly detection
  - Health score & alerts
- **Dashboard**: Net worth, income vs expenses, trends, category breakdown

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
│  BankingProvider: MockAdapter (default) ←→ OpenBankingIo    │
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

# Experimental self-hosted banking provider (server-only)
BANKING_PROVIDER=mock
OPEN_BANKING_IO_ENABLED=false
# OPEN_BANKING_IO_CREDENTIALS_PATH=/run/secrets/open-banking-credentials.json

# Frontend
NEXT_PUBLIC_API_URL=http://localhost:3001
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

---

## 📁 Project Structure

```
fricly/
├── docker-compose.yml          # Docker Compose configuration
├── backend/
│   ├── src/
│   │   ├── domain/             # Domain entities & services
│   │   ├── integration/        # BankingProvider contract, Mock + open-banking.io adapters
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
└── README.md
```

---

## 🔌 Experimental BYOOB banking

Fricly defaults to `BANKING_PROVIDER=mock`. The experimental `open-banking-io` option is for a self-hosted deployment only.

1. Export a credentials bundle from open-banking.io and keep it outside Git.
2. Mount the bundle read-only into the backend container (e.g. a `docker-compose.override.yml` with `volumes: ["./open-banking-credentials.json:/run/secrets/open-banking-credentials.json:ro"]`). `open-banking-credentials*.json` is git-ignored.
3. Set `BANKING_PROVIDER=open-banking-io`, `OPEN_BANKING_IO_ENABLED=true`, and `OPEN_BANKING_IO_CREDENTIALS_PATH` to the in-container read-only path.
4. Restart the backend and use the manual sync action from Accounts.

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
| `GET /insights/overview` | Dashboard data |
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

---

## 📝 License

MIT License - feel free to use, modify, and distribute.

---

## 🤝 Contributing

Contributions welcome! Please open an issue or submit a PR.