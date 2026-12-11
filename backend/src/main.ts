import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { isDemoRuntime } from './infrastructure/demo/demo.config';
import { applyHttpLimits } from './http-limits';
import { frenchValidationException, SessionExceptionFilter } from './api/french-errors';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  applyHttpLimits(app);
  if (isDemoRuntime()) app.set('trust proxy', 1);

  app.enableCors({
    origin: '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
  });
  
  app.useGlobalFilters(new SessionExceptionFilter());
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    transform: true,
    exceptionFactory: frenchValidationException,
  }));
  
  const port = process.env.PORT || 3001;
  await app.listen(port);
  console.log(`Fricly API running on http://localhost:${port}`);
}
bootstrap();