import { Injectable } from '@nestjs/common';
import { ConfigService as NestConfigService } from '@nestjs/config';

@Injectable()
export class ConfigService {
  constructor(private configService: NestConfigService) {}

  get databaseUrl(): string {
    return this.configService.get('DATABASE_URL', '') as string;
  }

  get jwtSecret(): string {
    return this.configService.get<string>('JWT_SECRET') || 'default-secret-change-me';
  }

  get jwtExpiresIn(): string {
    return this.configService.get<string>('JWT_EXPIRES_IN') || '7d';
  }

  get yaxiHmacKey(): string {
    return this.configService.get<string>('YAXI_HMAC_KEY') || '';
  }

  get yaxiKeyId(): string {
    return this.configService.get<string>('YAXI_KEY_ID') || '';
  }

  get yaxiApiUrl(): string {
    return this.configService.get<string>('YAXI_API_URL') || 'https://integration.yaxi.tech';
  }

  get bankingProvider(): string {
    return this.configService.get<string>('BANKING_PROVIDER') || 'mock';
  }

  get openBankingIoEnabled(): boolean {
    return this.configService.get<string>('OPEN_BANKING_IO_ENABLED') === 'true';
  }

  get openBankingIoCredentialsPath(): string {
    return this.configService.get<string>('OPEN_BANKING_IO_CREDENTIALS_PATH') || '';
  }

  get yaxiUseMock(): boolean {
    return this.configService.get<boolean>('YAXI_USE_MOCK') || false;
  }
}