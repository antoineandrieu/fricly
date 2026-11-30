import { Module, Global } from '@nestjs/common';
import { MockAdapter } from './adapters/mock.adapter';
import { ConfigModule } from '../infrastructure/config/config.module';
import { ConfigService } from '../infrastructure/config/config.service';
import { BANKING_PROVIDER } from './interfaces/banking-provider.interface';
import { OpenBankingIoProvider } from './adapters/open-banking-io.provider';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: BANKING_PROVIDER,
      useFactory: (configService: ConfigService) => {
        if (configService.bankingProvider === 'mock') return new MockAdapter();
        if (configService.bankingProvider === 'open-banking-io') {
          return new OpenBankingIoProvider({
            enabled: configService.openBankingIoEnabled,
            credentialsPath: configService.openBankingIoCredentialsPath,
          });
        }
        throw new Error(`Unsupported BANKING_PROVIDER: ${configService.bankingProvider}`);
      },
      inject: [ConfigService],
    },
  ],
  exports: [BANKING_PROVIDER],
})
export class IntegrationModule {}
