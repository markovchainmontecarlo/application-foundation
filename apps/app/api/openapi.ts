import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { mkdirSync, writeFileSync } from 'node:fs';
import { config } from 'dotenv';
import { ProductApiModule } from '@application-foundation/feature-api/app';
async function main() {
  config({ path: process.env.DOTENV_CONFIG_PATH ?? 'apps/app/api/.env.example', quiet: true });
  const module = await Test.createTestingModule({ imports: [ProductApiModule] }).compile();
  const app = module.createNestApplication();
  app.setGlobalPrefix('api');
  const doc = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('App').setVersion('1').build());
  mkdirSync('apps/app/libs/frontend/api-client/generated', { recursive: true });
  writeFileSync('apps/app/libs/frontend/api-client/generated/openapi.json', JSON.stringify(doc, null, 2) + '\n');
  await app.close();
}
main();
