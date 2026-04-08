export interface YaxiAccount {
  iban: string;
  bic?: string;
  name: string;
  displayName?: string;
  ownerName?: string;
  currency: string;
  type?: string;
}

export interface YaxiTransaction {
  bookingDate: string;
  valueDate?: string;
  transactionData?: string;
  status: string;
  endToEndId?: string;
  amount: {
    currency: string;
    amount: string;
  };
  creditor?: {
    name: string;
    iban?: string;
  };
  debtor?: {
    name?: string;
    iban?: string;
  };
  remittanceInformation?: string[];
}

export interface YaxiBalance {
  account: { iban: string };
  balances: {
    amount: string;
    currency: string;
    balanceType: string;
  }[];
}

export interface YaxiCredentials {
  connectionId: string;
  userId: string;
  password: string;
}

export interface YaxiTicketData {
  account?: {
    iban: string;
    currency: string;
  };
  range?: {
    from?: string;
    to?: string;
  };
}

export type YaxiServiceType = 'Accounts' | 'Balances' | 'Transactions';

export interface YaxiResult<T> {
  data: T[];
  ticketId: string;
  timestamp: string;
}