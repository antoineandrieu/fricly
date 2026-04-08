import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { FinancialDataProvider } from '../interfaces/financial-provider.interface';

@Injectable()
export class MockAdapter implements FinancialDataProvider {
  private mockAccounts = [
    {
      iban: 'NL58YAXI1234567890',
      bic: 'YAXIDE71XXX',
      name: 'Main Checking',
      displayName: 'Primary Account',
      ownerName: 'Demo User',
      currency: 'EUR',
      type: 'CURRENT',
    },
    {
      iban: 'NL58YAXI9876543210',
      bic: 'YAXIDE71XXX',
      name: 'Savings Account',
      displayName: 'Emergency Fund',
      ownerName: 'Demo User',
      currency: 'EUR',
      type: 'SAVINGS',
    },
    {
      iban: 'NL58YAXI5555666677',
      bic: 'YAXIDE71XXX',
      name: 'Joint Account',
      displayName: 'Household Account',
      ownerName: 'Demo User',
      currency: 'EUR',
      type: 'CURRENT',
    },
  ];

  private mockTransactions = [
    { merchantName: 'Amazon', description: 'Amazon.com', amount: -49.99, category: 'Shopping' },
    { merchantName: 'Netflix', description: 'Netflix Subscription', amount: -15.99, category: 'Entertainment' },
    { merchantName: 'Uber', description: 'Uber Trip', amount: -12.50, category: 'Transport' },
    { merchantName: 'Whole Foods', description: 'Grocery Shopping', amount: -78.32, category: 'Groceries' },
    { merchantName: 'Salary', description: 'Monthly Salary', amount: 3500.00, category: 'Income' },
    { merchantName: 'Electric Company', description: 'Electricity Bill', amount: -89.00, category: 'Utilities' },
    { merchantName: 'Coffee Shop', description: 'Morning Coffee', amount: -4.50, category: 'Food' },
    { merchantName: 'Gym', description: 'Gym Membership', amount: -29.99, category: 'Health' },
    { merchantName: 'Gas Station', description: 'Fuel', amount: -45.00, category: 'Transport' },
    { merchantName: 'Restaurant', description: 'Dinner', amount: -65.00, category: 'Food' },
    { merchantName: 'Insurance', description: 'Car Insurance', amount: -120.00, category: 'Insurance' },
    { merchantName: 'Freelance', description: 'Side Project', amount: 500.00, category: 'Income' },
    { merchantName: 'Pharmacy', description: 'Prescription', amount: -22.50, category: 'Health' },
    { merchantName: 'Bookstore', description: 'Books', amount: -35.00, category: 'Shopping' },
    { merchantName: 'Internet', description: 'Internet Bill', amount: -45.00, category: 'Utilities' },
  ];

  issueTicket(service: string, data?: any): string {
    return `mock-ticket-${uuidv4()}`;
  }

  verifyResult(token: string, expectedTicketId: string): any {
    return {
      data: { ticketId: expectedTicketId },
      timestamp: new Date().toISOString(),
    };
  }

  getMockAccounts(): any[] {
    return this.mockAccounts;
  }

  getMockTransactions(accountIban: string, fromDate?: string): any[] {
    const now = new Date();
    return this.mockTransactions.map((tx, idx) => {
      const date = new Date(now);
      date.setDate(date.getDate() - idx * 3);
      return {
        endToEndId: `tx-${uuidv4()}`,
        bookingDate: date.toISOString().split('T')[0],
        amount: { currency: 'EUR', amount: tx.amount.toString() },
        creditor: tx.amount > 0 ? { name: tx.merchantName } : undefined,
        debtor: tx.amount < 0 ? { iban: accountIban } : undefined,
        remittanceInformation: [tx.description],
      };
    });
  }

  getMockBalances(accountIban: string): any[] {
    return [
      {
        account: { iban: accountIban },
        balances: [
          { amount: '2500.00', currency: 'EUR', balanceType: 'Booked' },
          { amount: '2600.00', currency: 'EUR', balanceType: 'Expected' },
        ],
      },
    ];
  }
}