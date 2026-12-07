import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { POOL } from '@application-foundation/feature-api/app';
import { readProductEnvironment as readEnvironment, identityHandler } from '@application-foundation/shared-identity/consumer';
import { AppModule } from './app/app.module';
async function bootstrap() {
  const env = readEnvironment();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  app.enableCors({ origin: env.WEB_ORIGIN, credentials: true });
  app
    .getHttpAdapter()
    .getInstance()
    .all('/api/auth/*splat', identityHandler(env));
  app.useBodyParser('json');
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  SwaggerModule.setup(
    'api/docs',
    app,
    SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Product API')
        .setVersion('1')
        .addCookieAuth()
        .build(),
    ),
  );
  await app.listen(env.PORT, '0.0.0.0');
  const stop = async () => {
    await app.close();
    await app.get(POOL).end();
  };
  process.once('SIGTERM', () => void stop());
  process.once('SIGINT', () => void stop());
}
bootstrap().catch((error) => {
  Logger.error(error);
  process.exitCode = 1;
});
