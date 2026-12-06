import { z } from 'zod';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { Request, Response } from 'express';
// IDENTITY_URL and PRODUCT_ID come as a pair: a product with accounts supplies
// both; a product without accounts supplies neither and runs without the shared
// identity service.
export function readProductEnvironment(env: NodeJS.ProcessEnv = process.env) {
  return z
    .object({
      DATABASE_URL: z.url(),
      IDENTITY_URL: z.url().optional(),
      PRODUCT_ID: z
        .string()
        .regex(/^[a-z][a-z0-9-]*$/)
        .optional(),
      WEB_ORIGIN: z.url(),
      PORT: z.coerce.number().int().min(1).max(65535),
      SMTP_URL: z.url().optional(),
      MAIL_FROM: z.string().optional(),
    })
    .refine(
      (v) => (v.IDENTITY_URL === undefined) === (v.PRODUCT_ID === undefined),
      'Supply both IDENTITY_URL and PRODUCT_ID or neither',
    )
    .parse(env);
}
const sessionSchema = z.object({
  user: z.object({
    id: z.string().min(1),
    email: z.email(),
    name: z.string(),
    emailVerified: z.literal(true),
  }),
});
export type VerifiedProductIdentity = z.infer<typeof sessionSchema>;
// Upstream 401 (no verified session) and 403 (no product grant) stay distinct.
// Unavailable or malformed identity responses throw so callers fail closed.
// Without identity configuration every caller is unauthenticated and no request
// is made.
export type ProductAccessResult =
  | { status: 'granted'; identity: VerifiedProductIdentity }
  | { status: 'unauthenticated' }
  | { status: 'denied' };
export type ProductIdentity = ReturnType<typeof createIdentityConsumer>;
export function createIdentityConsumer(
  env: ReturnType<typeof readProductEnvironment>,
) {
  async function getAccess({
    headers,
  }: {
    headers: Headers;
  }): Promise<ProductAccessResult> {
    if (!env.IDENTITY_URL || !env.PRODUCT_ID) return { status: 'unauthenticated' };
    const response = await fetch(
      new URL(
        `/access/${encodeURIComponent(env.PRODUCT_ID)}`,
        env.IDENTITY_URL,
      ),
      {
        headers: { cookie: headers.get('cookie') ?? '' },
        signal: AbortSignal.timeout(5000),
        redirect: 'error',
      },
    );
    if (response.status === 401) return { status: 'unauthenticated' };
    if (response.status === 403) return { status: 'denied' };
    if (!response.ok) throw new Error('Identity service unavailable');
    return {
      status: 'granted',
      identity: sessionSchema.parse(await response.json()),
    };
  }
  return {
    api: {
      getAccess,
      async getSession({
        headers,
      }: {
        headers: Headers;
      }): Promise<VerifiedProductIdentity | null> {
        const result = await getAccess({ headers });
        return result.status === 'granted' ? result.identity : null;
      },
    },
  };
}
// Same-origin transport relay preserves the provider's native protocol and cookies.
// Destination is server configuration, never user input; no account/session state is stored here.
// Without identity configuration the account routes answer 404.
export function identityHandler(
  env: ReturnType<typeof readProductEnvironment>,
) {
  return (req: Request, res: Response) => {
    if (!req.originalUrl.startsWith('/api/auth/')) {
      res.sendStatus(404);
      return;
    }
    const identityUrl = env.IDENTITY_URL;
    if (!identityUrl) {
      res
        .status(404)
        .json({ message: 'Accounts are not configured for this application.' });
      return;
    }
    if (
      req.method !== 'GET' &&
      req.method !== 'HEAD' &&
      req.headers.origin !== env.WEB_ORIGIN
    ) {
      res.sendStatus(403);
      return;
    }
    const target = new URL(req.originalUrl, identityUrl);
    const headers: Record<string, string | string[] | undefined> = {
      ...req.headers,
      host: target.host,
    };
    delete headers['connection'];
    delete headers['forwarded'];
    delete headers['x-forwarded-host'];
    delete headers['x-forwarded-proto'];
    const upstream = (
      target.protocol === 'https:' ? httpsRequest : httpRequest
    )(target, { method: req.method, headers, timeout: 5000 }, (response) => {
      res.status(response.statusCode ?? 502);
      for (const [key, value] of Object.entries(response.headers)) {
        if (
          value !== undefined &&
          !['connection', 'transfer-encoding'].includes(key)
        )
          res.setHeader(key, value);
      }
      response.pipe(res);
    });
    upstream.on('timeout', () =>
      upstream.destroy(new Error('Identity timeout')),
    );
    upstream.on('error', () => {
      if (!res.headersSent) res.sendStatus(502);
      else res.destroy();
    });
    req.pipe(upstream);
  };
}
