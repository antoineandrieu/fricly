import { YaxiCredentials, YaxiServiceType, YaxiTicketData } from './yaxi.interface';

export interface FinancialDataProvider {
  issueTicket(service: YaxiServiceType, data?: YaxiTicketData): string;
  verifyResult(token: string, expectedTicketId: string): any;
}

export interface AccountData {
  iban: string;
  bic?: string;
  name: string;
  displayName?: string;
  ownerName?: string;
  currency: string;
  type?: string;
}

export interface TransactionData {
  id: string;
  date: string;
  amount: number;
  currency: string;
  description: string;
  merchantName?: string;
  category?: string;
}

export interface BalanceData {
  iban: string;
  balances: {
    amount: number;
    currency: string;
    type: string;
  }[];
}

export const FINANCIAL_PROVIDER = 'FINANCIAL_PROVIDER';