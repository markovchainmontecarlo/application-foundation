import {
  Controller,
  Get,
  Inject,
  Module,
  Param,
  Req,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import type { Request } from 'express';
import { fromNodeHeaders } from 'better-auth/node';
import { Pool } from 'pg';
import { createIdentity, readEnvironment, type Identity } from './index';
export const PLATFORM_POOL = Symbol('platform-pool'),
  PLATFORM_AUTH = Symbol('platform-auth');
@Controller()
class IdentityAccessController {
  constructor(
    @Inject(PLATFORM_POOL) private pool: Pool,
    @Inject(PLATFORM_AUTH) private auth: Identity,
  ) {}
  @Get('health') health() {
    return { status: 'ok' };
  }
  @Get('access/:product') async access(
    @Req() req: Request,
    @Param('product') product: string,
  ) {
    const session = await this.auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });
    if (!session?.user.emailVerified) throw new UnauthorizedException();
    const grant = await this.pool.query(
      'SELECT 1 FROM product_access WHERE user_id=$1 AND product_id=$2',
      [session.user.id, product],
    );
    if (!grant.rowCount)
      throw new ForbiddenException('Product access required');
    return {
      user: {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
        emailVerified: true,
      },
    };
  }
}
@Module({
  controllers: [IdentityAccessController],
  providers: [
    {
      provide: PLATFORM_POOL,
      useFactory: () =>
        new Pool({ connectionString: readEnvironment().DATABASE_URL, max: 5 }),
    },
    {
      provide: PLATFORM_AUTH,
      inject: [PLATFORM_POOL],
      useFactory: (pool: Pool) => createIdentity(readEnvironment(), pool),
    },
  ],
})
export class PlatformIdentityModule {}
