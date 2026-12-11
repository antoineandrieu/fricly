import { Module, Global } from '@nestjs/common';
import { MockAdapter } from './adapters/mock.adapter';
import { ConfigModule } from '../infrastructure/config/config.module';
import { ConfigService } from '../infrastructure/config/config.service';
import { BANKING_PROVIDER } from './interfaces/banking-provider.interface';
import { isDemoRuntime } from '../infrastructure/demo/demo.config';
import { EnableBankingProvider } from './adapters/enable-banking.provider';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: BANKING_PROVIDER,
      useFactory: (configService: ConfigService) => {
        // The public demo runtime never talks to a real bank, whatever the environment says.
        if (isDemoRuntime() || configService.bankingProvider === 'mock') return new MockAdapter();
        if (configService.bankingProvider === 'enable-banking') {
          return new EnableBankingProvider({
            enabled: configService.enableBankingEnabled,
            credentialsPath: configService.enableBankingCredentialsPath,
            redirectUrl: configService.enableBankingRedirectUrl,
            aspspName: configService.enableBankingAspspName,
            aspspCountry: configService.enableBankingAspspCountry,
          });
        }
        throw new Error(`Unsupported BANKING_PROVIDER: ${configService.bankingProvider}. Expected mock or enable-banking.`);
      },
      inject: [ConfigService],
    },
  ],
  exports: [BANKING_PROVIDER],
})
export class IntegrationModule {}
