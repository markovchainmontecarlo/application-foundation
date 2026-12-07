import { UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { fromNodeHeaders } from 'better-auth/node';
import type { ProductIdentity as Identity } from '@application-foundation/shared-identity/consumer';

/** The verified account with a current app grant, or 401. */
export async function sessionUser(auth: Identity, req: Request) {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!session?.user.emailVerified) throw new UnauthorizedException();
  return session.user;
}
