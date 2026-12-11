import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { AuthModule } from './infrastructure/auth/auth.module';
import { ApiModule } from './api/api.module';
import { DomainModule } from './domain/domain.module';
import { IntegrationModule } from './integration/integration.module';
import { ApplicationModule } from './application/application.module';
import { demoModules } from './infrastructure/demo/demo.config';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    PrismaModule,
    AuthModule,
    DomainModule,
    IntegrationModule,
    ApplicationModule,
    ApiModule,
    ...demoModules(),
  ],
})
export class AppModule {}