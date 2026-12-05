import { z } from 'zod';

const audience = z.enum([
  'public-search',
  'preview',
  'authenticated-app',
  'public-unlisted',
]);
const routePath = z.string().refine((s) => {
  try {
    const u = new URL(s, 'https://product.test');
    return (
      s.startsWith('/') &&
      u.origin === 'https://product.test' &&
      u.pathname === s &&
      !u.search &&
      !u.hash
    );
  } catch {
    return false;
  }
}, 'Expected a normalized absolute path, without query or fragment');
export const configSchema = z
  .object({
    name: z.string().regex(/^[a-z0-9-]+$/),
    publicOrigin: z.url().optional(),
    defaultAudience: audience,
    // A native route export can generate this input for server-rendered applications.
    routes: z
      .array(
        z
          .object({
            path: routePath,
            audience: audience.optional(),
            contentSelector: z.string().default('main'),
            structuredDataTypes: z.array(z.string().min(1)).default([]),
          })
          .strict(),
      )
      .default([]),
    artifactDir: z.string().optional(),
    viteConfig: z.string().optional(),
    baseUrl: z.url().optional(),
  })
  .strict()
  .superRefine((c, ctx) => {
    const issue = (message: string) =>
      ctx.addIssue({ code: 'custom', message });
    if (Boolean(c.viteConfig) === Boolean(c.baseUrl))
      issue('Supply exactly one of viteConfig or baseUrl');
    if (!c.artifactDir && !c.routes.length)
      issue('Supply artifactDir or a complete route inventory');
    if (new Set(c.routes.map((r) => r.path)).size !== c.routes.length)
      issue('Duplicate route path');
    if (
      c.defaultAudience === 'public-search' ||
      c.routes.some((r) => r.audience === 'public-search')
    ) {
      if (!c.publicOrigin) issue('Indexable pages require publicOrigin');
    }
    if (c.publicOrigin) {
      const u = new URL(c.publicOrigin);
      if (
        !['http:', 'https:'].includes(u.protocol) ||
        u.pathname !== '/' ||
        u.search ||
        u.hash ||
        u.username ||
        u.password
      )
        issue('publicOrigin must be an HTTP(S) origin');
    }
  });
export type SeoConfig = z.infer<typeof configSchema>;
export type Finding = {
  route: string;
  check: string;
  result: 'pass' | 'fail' | 'not-verified' | 'not-applicable';
  expected: string;
  observed: string;
  evidence?: string;
};
export type Report = {
  name: string;
  policyHash: string;
  status: 'pass' | 'fail';
  scope: 'local-production-http';
  routes: string[];
  findings: Finding[];
  limitations: string[];
};
