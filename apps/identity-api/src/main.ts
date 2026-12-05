import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { toNodeHandler } from 'better-auth/node';
import {
  PlatformIdentityModule,
  PLATFORM_AUTH,
  PLATFORM_POOL,
} from '@application-foundation/shared-identity/platform';
import { readEnvironment, type Identity } from '@application-foundation/shared-identity';
async function main() {
  const env = readEnvironment();
  const app = await NestFactory.create<NestExpressApplication>(
    PlatformIdentityModule,
    { bodyParser: false },
  );
  app
    .getHttpAdapter()
    .getInstance()
    .all('/api/auth/*splat', toNodeHandler(app.get<Identity>(PLATFORM_AUTH)));
  await app.listen(env.PORT, '0.0.0.0');
  const stop = async () => {
    await app.close();
    await app.get(PLATFORM_POOL).end();
  };
  process.once('SIGTERM', () => void stop());
  process.once('SIGINT', () => void stop());
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
