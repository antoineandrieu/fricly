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

  get bankingProvider(): string {
    return this.configService.get<string>('BANKING_PROVIDER') || 'mock';
  }

  get enableBankingEnabled(): boolean {
    return this.configService.get<string>('ENABLE_BANKING_ENABLED') === 'true';
  }

  get enableBankingCredentialsPath(): string {
    return this.configService.get<string>('ENABLE_BANKING_CREDENTIALS_PATH') || '';
  }

  get enableBankingRedirectUrl(): string {
    return this.configService.get<string>('ENABLE_BANKING_REDIRECT_URL') || '';
  }

  get enableBankingAspspName(): string {
    return this.configService.get<string>('ENABLE_BANKING_ASPSP_NAME') || '';
  }

  get enableBankingAspspCountry(): string {
    return this.configService.get<string>('ENABLE_BANKING_ASPSP_COUNTRY') || '';
  }

}
