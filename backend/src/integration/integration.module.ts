import { Module, Global } from '@nestjs/common';
import { YaxiAdapter } from './adapters/yaxi.adapter';
import { MockAdapter } from './adapters/mock.adapter';
import { ConfigModule } from '../infrastructure/config/config.module';
import { ConfigService } from '../infrastructure/config/config.service';
import { FINANCIAL_PROVIDER } from './interfaces/financial-provider.interface';
import { BANKING_PROVIDER } from './interfaces/banking-provider.interface';
import { OpenBankingIoProvider } from './adapters/open-banking-io.provider';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: FINANCIAL_PROVIDER,
      useFactory: (configService: ConfigService) => {
        if (configService.yaxiUseMock) {
          return new MockAdapter();
        }
        return new YaxiAdapter(configService);
      },
      inject: [ConfigService],
    },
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
    YaxiAdapter,
    MockAdapter,
  ],
  exports: [FINANCIAL_PROVIDER, BANKING_PROVIDER, YaxiAdapter, MockAdapter],
})
export class IntegrationModule {}