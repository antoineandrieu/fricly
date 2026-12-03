import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return 'hash_' + Math.abs(hash).toString(16);
}

async function main() {
  console.log('Seeding database...');

  const existingAlice = await prisma.user.findUnique({ where: { email: 'alice@fricly.com' } });
  if (existingAlice) {
    const accounts = await prisma.account.findMany({
      where: {
        externalId: { in: ['mock-account-current', 'mock-account-savings'] },
        household: { members: { some: { userId: existingAlice.id } } },
      },
      select: { id: true },
    });

    await Promise.all(accounts.map((account) => prisma.accountAccess.upsert({
      where: { accountId_userId: { accountId: account.id, userId: existingAlice.id } },
      create: { accountId: account.id, userId: existingAlice.id, role: 'OWNER' },
      update: { role: 'OWNER' },
    })));

    console.log('Demo data already exists; ensured Alice owns its accounts.');
    return;
  }

  // Create demo users
  const passwordHash = simpleHash('password123');
  
  const alice = await prisma.user.upsert({
    where: { email: 'alice@fricly.com' },
    update: {},
    create: {
      email: 'alice@fricly.com',
      name: 'Alice Smith',
      passwordHash,
      role: 'USER',
    },
  });

  const bob = await prisma.user.upsert({
    where: { email: 'bob@fricly.com' },
    update: {},
    create: {
      email: 'bob@fricly.com',
      name: 'Bob Smith',
      passwordHash,
      role: 'USER',
    },
  });

  console.log('Created users:', { alice: alice.id, bob: bob.id });

  // Create default categories
  const defaultCategories = [
    { name: 'Groceries', icon: '🛒', color: '#22c55e', type: 'DEBIT' },
    { name: 'Entertainment', icon: '🎬', color: '#a855f7', type: 'DEBIT' },
    { name: 'Transport', icon: '🚗', color: '#f97316', type: 'DEBIT' },
    { name: 'Food & Drink', icon: '🍽️', color: '#eab308', type: 'DEBIT' },
    { name: 'Utilities', icon: '💡', color: '#3b82f6', type: 'DEBIT' },
    { name: 'Shopping', icon: '🛍️', color: '#ec4899', type: 'DEBIT' },
    { name: 'Health', icon: '🏥', color: '#ef4444', type: 'DEBIT' },
    { name: 'Income', icon: '💰', color: '#10b981', type: 'CREDIT' },
    { name: 'Logement', icon: '🏠', color: '#0ea5e9', type: 'DEBIT' },
    { name: 'Impôts', icon: '🏛️', color: '#64748b', type: 'DEBIT' },
  ];

  const createdCategories = [];
  for (const cat of defaultCategories) {
    const created = await prisma.category.upsert({
      where: { id: cat.name.toLowerCase().replace(/[^a-z]/g, '-') },
      update: {},
      create: {
        name: cat.name,
        icon: cat.icon,
        color: cat.color,
        type: cat.type as any,
        isDefault: true,
      },
    });
    createdCategories.push(created);
  }

  console.log('Created categories');

  // Create household for Alice
  const household = await prisma.household.create({
    data: {
      name: 'Smith Family',
      members: {
        create: {
          userId: alice.id,
          role: 'ADMIN',
        },
      },
    },
  });

  // Add Bob as member
  await prisma.householdMember.create({
    data: {
      userId: bob.id,
      householdId: household.id,
      role: 'MEMBER',
    },
  });

  console.log('Created household:', household.id);

  // Create bank connection
  const bankConnection = await prisma.bankConnection.create({
    data: {
      householdId: household.id,
      connectionId: 'demo-connection-1',
      provider: 'mock',
      providerConnectionId: `mock-${household.id}`,
      connectionData: { demo: true },
      status: 'active',
    },
  });

  // Create accounts
  const account1 = await prisma.account.create({
    data: {
      bankConnectionId: bankConnection.id,
      householdId: household.id,
      externalId: 'mock-account-current',
      iban: 'NL58MOCK1234567890',
      bic: 'MOCKNL2A',
      name: 'Main Checking',
      displayName: 'Primary Account',
      currency: 'EUR',
      type: 'CURRENT',
      balance: 2500,
      lastSyncAt: new Date(),
    },
  });

  const account2 = await prisma.account.create({
    data: {
      bankConnectionId: bankConnection.id,
      householdId: household.id,
      externalId: 'mock-account-savings',
      iban: 'NL58MOCK9876543210',
      bic: 'MOCKNL2A',
      name: 'Savings Account',
      displayName: 'Emergency Fund',
      currency: 'EUR',
      type: 'SAVINGS',
      balance: 10000,
      lastSyncAt: new Date(),
    },
  });

  await Promise.all([account1, account2].map((account) => prisma.accountAccess.upsert({
    where: { accountId_userId: { accountId: account.id, userId: alice.id } },
    create: { accountId: account.id, userId: alice.id, role: 'OWNER' },
    update: { role: 'OWNER' },
  })));

  console.log('Created accounts');

  // Create transactions
  const merchants = [
    { name: 'Whole Foods Market', desc: 'Grocery Shopping', amount: -87.45, category: 'Groceries' },
    { name: 'Netflix', desc: 'Monthly Subscription', amount: -15.99, category: 'Entertainment' },
    { name: 'Uber', desc: 'Ride to Airport', amount: -32.50, category: 'Transport' },
    { name: 'Starbucks', desc: 'Morning Coffee', amount: -5.75, category: 'Food & Drink' },
    { name: 'Electric Company', desc: 'Monthly Bill', amount: -125.00, category: 'Utilities' },
    { name: 'Amazon', desc: 'Online Purchase', amount: -49.99, category: 'Shopping' },
    { name: 'Gym Membership', desc: 'Monthly Fee', amount: -49.99, category: 'Health' },
    { name: 'Salary', desc: 'Monthly Salary', amount: 4200.00, category: 'Income' },
    { name: 'Shell Gas Station', desc: 'Fuel', amount: -55.00, category: 'Transport' },
    { name: 'Local Restaurant', desc: 'Dinner with Friends', amount: -78.50, category: 'Food & Drink' },
    { name: 'Internet Provider', desc: 'Monthly Internet', amount: -45.00, category: 'Utilities' },
    { name: 'Pharmacy', desc: 'Prescription', amount: -22.50, category: 'Health' },
    { name: 'Target', desc: 'Household Items', amount: -65.30, category: 'Shopping' },
    { name: 'Freelance Payment', desc: 'Side Project', amount: 750.00, category: 'Income' },
    { name: 'CVS Pharmacy', desc: 'Health Products', amount: -18.75, category: 'Health' },
  ];

  const categoryMap = new Map(createdCategories.map(c => [c.name, c.id]));
  const now = new Date();

  for (let i = 0; i < 50; i++) {
    const merchant = merchants[Math.floor(Math.random() * merchants.length)];
    const daysAgo = Math.floor(Math.random() * 90);
    const date = new Date(now);
    date.setDate(date.getDate() - daysAgo);

    await prisma.transaction.create({
      data: {
        accountId: account1.id,
        householdId: household.id,
        externalId: `tx-${Date.now()}-${i}`,
        amount: merchant.amount,
        currency: 'EUR',
        description: merchant.desc,
        merchantName: merchant.name,
        categoryId: categoryMap.get(merchant.category) || null,
        date,
        isManual: false,
        rawData: { demo: true },
      },
    });
  }

  console.log('Created 50 transactions');

  // Create budgets
  const budgets = [
    { category: 'Groceries', amount: 500 },
    { category: 'Entertainment', amount: 150 },
    { category: 'Transport', amount: 200 },
    { category: 'Food & Drink', amount: 300 },
    { category: 'Shopping', amount: 250 },
  ];

  for (const budget of budgets) {
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    await prisma.budget.create({
      data: {
        householdId: household.id,
        categoryId: categoryMap.get(budget.category)!,
        amount: budget.amount,
        period: 'MONTHLY',
        startDate: startOfMonth,
        isActive: true,
      },
    });
  }

  console.log('Created budgets');
  console.log('Seeding complete!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });