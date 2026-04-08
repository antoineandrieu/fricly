import { Injectable, NotFoundException, BadRequestException, Inject } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { FINANCIAL_PROVIDER, FinancialDataProvider } from '../../integration/interfaces/financial-provider.interface';
import { YaxiServiceType, YaxiTicketData } from '../../integration/interfaces/yaxi.interface';

@Injectable()
export class ConnectionsService {
  constructor(
    private prisma: PrismaService,
    @Inject(FINANCIAL_PROVIDER) private financialProvider: FinancialDataProvider,
  ) {}

  async issueTicket(service: YaxiServiceType, data?: YaxiTicketData, account?: { iban: string; currency: string }) {
    const ticketData = data || (account ? { account } : undefined);
    const ticket = this.financialProvider.issueTicket(service, ticketData as any);
    return { ticket, service };
  }

  async verifyAndStore(token: string, ticketId: string, householdId: string) {
    const result = this.financialProvider.verifyResult(token, ticketId);
    
    const accounts = (this.financialProvider as any).parseAccounts 
      ? (this.financialProvider as any).parseAccounts(token)
      : [];
    
    const connection = await this.prisma.bankConnection.create({
      data: {
        householdId,
        connectionId: `conn-${Date.now()}`,
        connectionData: { accounts, verifiedAt: new Date().toISOString() },
        status: 'active',
      },
    });

    return { connection, accounts };
  }

  async list(householdId: string) {
    return this.prisma.bankConnection.findMany({
      where: { householdId },
      include: { accounts: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getById(id: string, householdId: string) {
    const connection = await this.prisma.bankConnection.findFirst({
      where: { id, householdId },
      include: { accounts: true },
    });

    if (!connection) {
      throw new NotFoundException('Connection not found');
    }

    return connection;
  }

  async disconnect(id: string, householdId: string) {
    const connection = await this.prisma.bankConnection.findFirst({
      where: { id, householdId },
    });

    if (!connection) {
      throw new NotFoundException('Connection not found');
    }

    await this.prisma.account.deleteMany({ where: { bankConnectionId: id } });
    
    return this.prisma.bankConnection.update({
      where: { id },
      data: { status: 'disconnected' },
    });
  }

  async sync(connectionId: string, householdId: string) {
    const connection = await this.prisma.bankConnection.findFirst({
      where: { id: connectionId, householdId },
      include: { accounts: true },
    });

    if (!connection) {
      throw new NotFoundException('Connection not found');
    }

    const now = new Date();
    await this.prisma.bankConnection.update({
      where: { id: connectionId },
      data: { lastSyncAt: now },
    });

    for (const account of connection.accounts) {
      const accountRef = { iban: account.iban || '', currency: account.currency };
      this.financialProvider.issueTicket('Transactions', { account: accountRef } as any);
      this.financialProvider.issueTicket('Balances');
      
      console.log('Would sync transactions and balances for:', account.name);
    }

    return { synced: true, syncedAt: now };
  }
}