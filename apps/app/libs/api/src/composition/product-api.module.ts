import { Module } from '@nestjs/common';
import type { Pool } from 'pg';
import {
  createIdentityConsumer,
  readProductEnvironment as readEnvironment,
} from '@application-foundation/shared-identity/consumer';
import { createDatabase, createPool } from '../infrastructure/database';
import { HealthController } from '../transport/health.controller';
import { ProfileController } from '../transport/profile.controller';
import { AUTH } from '../transport/tokens';

export const POOL = Symbol('app-pool');
/** Drizzle database bound for infrastructure adapters that implement application ports. */
export const DATABASE = Symbol('app-database');

@Module({
  controllers: [ProfileController, HealthController],
  providers: [
    { provide: POOL, useFactory: () => createPool(readEnvironment().DATABASE_URL) },
    { provide: DATABASE, inject: [POOL], useFactory: (pool: Pool) => createDatabase(pool) },
    { provide: AUTH, useFactory: () => createIdentityConsumer(readEnvironment()) },
  ],
  exports: [AUTH, POOL, DATABASE],
})
export class ProductApiModule {}
