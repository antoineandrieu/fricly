import { Injectable } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { ConfigService } from '../../infrastructure/config/config.service';
import { YaxiServiceType, YaxiTicketData } from '../interfaces/yaxi.interface';
import { FinancialDataProvider } from '../interfaces/financial-provider.interface';

@Injectable()
export class YaxiAdapter implements FinancialDataProvider {
  private hmacKey: Buffer;
  private keyId: string;

  constructor(private configService: ConfigService) {
    const key = this.configService.yaxiHmacKey;
    this.hmacKey = Buffer.from(key, 'base64');
    this.keyId = this.configService.yaxiKeyId;
  }

  issueTicket(service: YaxiServiceType, data?: YaxiTicketData): string {
    const ticketId = uuidv4();
    
    return jwt.sign(
      {
        data: {
          service,
          id: ticketId,
          data: data || null,
        },
      },
      this.hmacKey,
      {
        expiresIn: '10m',
        keyid: this.keyId,
      }
    );
  }

  verifyResult(token: string, expectedTicketId: string): any {
    try {
      const decoded = jwt.verify(token, this.hmacKey, {
        algorithms: ['HS256'],
      }) as any;
      
      if (decoded.data?.ticketId !== expectedTicketId) {
        throw new Error('Ticket ID mismatch');
      }
      
      return decoded;
    } catch (error) {
      throw new Error(`Invalid Yaxi result: ${error.message}`);
    }
  }

  parseTransactions(token: string): any[] {
    const decoded = jwt.decode(token) as any;
    return decoded?.data?.data || [];
  }

  parseAccounts(token: string): any[] {
    const decoded = jwt.decode(token) as any;
    return decoded?.data?.data || [];
  }

  parseBalances(token: string): any[] {
    const decoded = jwt.decode(token) as any;
    return decoded?.data?.data || [];
  }
}