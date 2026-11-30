import { execFileSync } from 'child_process';
import { join } from 'path';

const databaseUrl = process.env.MIGRATION_TEST_DATABASE_URL;
const describeMigration = databaseUrl ? describe : describe.skip;
const migrations = __dirname;

function psql(sql: string) {
  return execFileSync('psql', [databaseUrl!, '-v', 'ON_ERROR_STOP=1', '-Atqc', sql], { encoding: 'utf8' }).trim();
}

function apply(name: string) {
  execFileSync('psql', [databaseUrl!, '-v', 'ON_ERROR_STOP=1', '-f', join(migrations, name, 'migration.sql')], { stdio: 'pipe' });
}

describeMigration('family account sharing migration', () => {
  beforeEach(() => {
    psql('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    apply('20261130100000_init');
    apply('20261130112000_provider_neutral_banking');
  });

  it('backfills the oldest admin, rejects accounts without admins, and enforces unique access rows', () => {
    psql(`
      INSERT INTO "User" ("id", "email", "passwordHash", "name", "updatedAt") VALUES
        ('older-admin', 'older@example.test', 'hash', 'Older', CURRENT_TIMESTAMP),
        ('newer-admin', 'newer@example.test', 'hash', 'Newer', CURRENT_TIMESTAMP),
        ('no-admin-user', 'none@example.test', 'hash', 'None', CURRENT_TIMESTAMP);
      INSERT INTO "Household" ("id", "name", "updatedAt") VALUES
        ('household-with-admin', 'With admin', CURRENT_TIMESTAMP),
        ('household-without-admin', 'Without admin', CURRENT_TIMESTAMP);
      INSERT INTO "HouseholdMember" ("id", "userId", "householdId", "role", "joinedAt") VALUES
        ('member-old', 'older-admin', 'household-with-admin', 'ADMIN', '2020-01-01T00:00:00.000Z'),
        ('member-new', 'newer-admin', 'household-with-admin', 'ADMIN', '2021-01-01T00:00:00.000Z'),
        ('member-none', 'no-admin-user', 'household-without-admin', 'MEMBER', '2020-01-01T00:00:00.000Z');
      INSERT INTO "BankConnection" ("id", "householdId", "connectionId", "updatedAt") VALUES
        ('connection-admin', 'household-with-admin', 'connection-admin', CURRENT_TIMESTAMP),
        ('connection-none', 'household-without-admin', 'connection-none', CURRENT_TIMESTAMP);
      INSERT INTO "Account" ("id", "bankConnectionId", "householdId", "externalId", "name", "updatedAt") VALUES
        ('account-admin', 'connection-admin', 'household-with-admin', 'account-admin', 'Account', CURRENT_TIMESTAMP),
        ('account-none', 'connection-none', 'household-without-admin', 'account-none', 'Account', CURRENT_TIMESTAMP);
    `);

    expect(() => apply('20261130160000_family_account_sharing')).toThrow('every legacy account requires an ADMIN household membership');

    psql('DELETE FROM "Account" WHERE "id" = \'account-none\';');
    apply('20261130160000_family_account_sharing');

    expect(psql('SELECT "userId" FROM "AccountAccess" WHERE "accountId" = \'account-admin\';')).toBe('older-admin');
    expect(() => psql(`INSERT INTO "AccountAccess" ("id", "accountId", "userId", "role", "updatedAt") VALUES ('duplicate', 'account-admin', 'older-admin', 'OWNER', CURRENT_TIMESTAMP);`)).toThrow();
  });
});
