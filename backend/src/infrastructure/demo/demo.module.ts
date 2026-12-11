import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DemoGatewayMiddleware } from './demo-gateway.middleware';
import { DemoSessionController } from './demo-session.controller';
import { DemoSessionService } from './demo-session.service';

/** Mounted only when DEMO_RUNTIME=true (see demo.config.ts). */
@Module({
  imports: [AuthModule],
  controllers: [DemoSessionController],
  providers: [DemoSessionService, DemoGatewayMiddleware],
  exports: [DemoSessionService],
})
export class DemoModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(DemoGatewayMiddleware).forRoutes('*');
  }
}
