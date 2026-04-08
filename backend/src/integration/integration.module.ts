import { Module, Global } from '@nestjs/common';
import { YaxiAdapter } from './adapters/yaxi.adapter';
import { MockAdapter } from './adapters/mock.adapter';
import { ConfigModule } from '../infrastructure/config/config.module';
import { ConfigService } from '../infrastructure/config/config.service';
import { FINANCIAL_PROVIDER } from './interfaces/financial-provider.interface';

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
    YaxiAdapter,
    MockAdapter,
  ],
  exports: [FINANCIAL_PROVIDER, YaxiAdapter, MockAdapter],
})
export class IntegrationModule {}