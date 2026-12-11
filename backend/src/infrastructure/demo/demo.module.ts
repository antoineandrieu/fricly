import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ApplicationModule } from '../../application/application.module';
import { AuthModule } from '../auth/auth.module';
import { DemoGatewayMiddleware } from './demo-gateway.middleware';
import { DemoSessionController } from './demo-session.controller';
import { DemoSessionService } from './demo-session.service';
import { DemoWorkspaceService } from './demo-workspace.service';

/** Mounted only when DEMO_RUNTIME=true (see demo.config.ts). */
@Module({
  imports: [AuthModule, ApplicationModule],
  controllers: [DemoSessionController],
  providers: [DemoSessionService, DemoWorkspaceService, DemoGatewayMiddleware],
  exports: [DemoSessionService, DemoWorkspaceService],
})
export class DemoModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(DemoGatewayMiddleware).forRoutes('*');
  }
}
