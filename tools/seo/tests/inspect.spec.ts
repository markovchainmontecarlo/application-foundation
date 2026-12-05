import { createServer, type Server } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { configSchema } from '../src/configuration';
import {
  artifactRoutes,
  inspect,
  localOrigin,
  localReader,
} from '../src/inspect';
import { writeReport } from '../src/report';

const origin = 'https://fictional.test';
const html = (path = '/') =>
  `<!doctype html><html><head><title>${path} — Field Notes</title><meta name="description" content="Helpful field notes"><link rel="canonical" href="${origin}${path}"></head><body><main><h1>Field notes</h1><p>Plan a clear work day.</p><a href="${origin}/services">Services</a></main></body></html>`;
const base = () => ({
  '/': { body: html() },
  '/services': { body: html('/services') },
  '/robots.txt': { body: 'User-agent: *\nAllow: /', type: 'text/plain' },
  '/sitemap.xml': {
    body: `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${origin}/</loc></url><url><loc>${origin}/services</loc></url></urlset>`,
    type: 'application/xml',
  },
});
type Pages = Record<
  string,
  {
    body?: string;
    type?: string;
    status?: number;
    headers?: Record<string, string>;
  }
>;
const servers: Server[] = [];
const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (s) =>
        new Promise<void>((resolve) => {
          s.close(() => resolve());
          s.closeAllConnections();
        }),
    ),
  );
  await Promise.all(
    dirs.splice(0).map((d) => rm(d, { recursive: true, force: true })),
  );
});
async function run(pages: Pages, preview = false) {
  const server = createServer((req, res) => {
    const page = pages[req.url ?? '/'];
    res.writeHead(page?.status ?? (page ? 200 : 404), {
      'content-type': page?.type ?? 'text/html',
      ...page?.headers,
    });
    res.end(page?.body ?? 'Not found');
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('port');
  const directory = await mkdtemp(join(tmpdir(), 'seo-test-'));
  dirs.push(directory);
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const config = configSchema.parse({
    name: 'fixture',
    publicOrigin: origin,
    defaultAudience: preview ? 'preview' : 'public-search',
    routes: [{ path: '/' }, { path: '/services' }],
    baseUrl,
  });
  return { report: await inspect(config, baseUrl, directory), directory };
}
const failed = (
  report: Awaited<ReturnType<typeof run>>['report'],
  check: string,
) => report.findings.some((f) => f.check === check && f.result === 'fail');
describe('local SEO conformance', () => {
  it('derives static inventory without inventing URLs from missing files', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'seo-inventory-'));
    dirs.push(directory);
    await mkdir(join(directory, 'guide'));
    for (const file of [
      'index.html',
      '404.html',
      '500.html',
      'guide/index.html',
      'guide/detail.html',
    ])
      await writeFile(join(directory, file), '<!doctype html>');
    expect((await artifactRoutes(directory)).sort()).toEqual([
      '/',
      '/guide/',
      '/guide/detail.html',
    ]);
    await expect(artifactRoutes(join(directory, 'absent'))).rejects.toThrow();
  });
  it('marks oversized responses as incomplete', async () => {
    const { report } = await run({ '/': { body: 'x'.repeat(4_000_001) } });
    expect(report.status).toBe('fail');
    expect(
      report.findings.some(
        (f) => f.result === 'not-verified' && f.observed.includes('4 MB'),
      ),
    ).toBe(true);
  });
  it('follows a local redirect to a successful linked resource', async () => {
    const pages: Pages = base();
    pages['/'].body = html().replace('/services">', '/old">');
    pages['/old'] = { status: 301, headers: { location: '/services' } };
    expect((await run(pages)).report.status).toBe('pass');
  });

  it('passes real HTTP inspection using an unreachable public origin and writes matching reports/evidence', async () => {
    const { report, directory } = await run(base());
    expect(report.status).toBe('pass');
    await writeReport(report, directory);
    expect(
      JSON.parse(await readFile(join(directory, 'report.json'), 'utf8')),
    ).toEqual(report);
    expect(await readFile(join(directory, 'report.md'), 'utf8')).toContain(
      'PASS',
    );
    const evidence = report.findings.find((f) => f.evidence)!.evidence!;
    expect(
      JSON.parse(await readFile(join(directory, evidence), 'utf8')),
    ).toHaveProperty('status', 200);
  });
  it.each([
    ['canonical', 'missing canonical', (s: string) => s.replace(/<link[^>]+>/, '')],
    [
      'canonical',
      'duplicate canonical',
      (s: string) =>
        s.replace('</head>', `<link rel="canonical" href="${origin}/"></head>`),
    ],
    [
      'indexing',
      'unexpected noindex',
      (s: string) =>
        s.replace('</head>', '<meta name="robots" content="noindex"></head>'),
    ],
    [
      'initial-content',
      'client-only shell',
      (s: string) => s.replace(/<main>.*<\/main>/, '<div id="root"></div>'),
    ],
    [
      'structured-data-json',
      'malformed JSON-LD',
      (s: string) =>
        s.replace(
          '</head>',
          '<script type="application/ld+json">{broken}</script></head>',
        ),
    ],
    [
      'internal-link',
      'broken internal link',
      (s: string) => s.replace('/services">', '/missing">'),
    ],
  ])('rejects %s defects: %s', async (check, _defect, change) => {
    const pages = base();
    pages['/'].body = change(pages['/'].body);
    expect(failed((await run(pages)).report, check)).toBe(true);
  });
  it('accepts excluded pages with header or meta noindex and no sitemap', async () => {
    const pages: Pages = {
      '/': {
        body: '<meta name="robots" content="noindex"><div id="root"></div>',
      },
      '/services': {
        body: '<div id="root"></div>',
        headers: { 'x-robots-tag': 'noindex' },
      },
    };
    expect((await run(pages, true)).report.status).toBe('pass');
    pages['/'].body = '<div id="root"></div>';
    expect(failed((await run(pages, true)).report, 'indexing')).toBe(true);
  });
  it('rejects robots blocking and sitemap omissions', async () => {
    const pages = base();
    pages['/robots.txt'].body = 'User-agent: *\nDisallow: /';
    pages['/sitemap.xml'].body = '<urlset />';
    const { report } = await run(pages);
    expect(failed(report, 'robots-allowed')).toBe(true);
    expect(failed(report, 'sitemap-coverage')).toBe(true);
  });
  it('rejects soft 404s', async () => {
    const pages: Pages = base();
    pages['/__foundation_seo_missing_8e831c__'] = { body: html() };
    expect(failed((await run(pages)).report, 'not-found')).toBe(true);
  });
  it('does not follow external redirects', async () => {
    const pages: Pages = base();
    pages['/services'] = {
      status: 302,
      headers: { location: 'https://example.com/' },
    };
    expect(failed((await run(pages)).report, 'internal-link')).toBe(true);
  });
  it('reports invalid XML as incomplete, not passed', async () => {
    const pages = base();
    pages['/sitemap.xml'].body = '<urlset>';
    const { report } = await run(pages);
    expect(report.status).toBe('fail');
    expect(report.findings.some((f) => f.result === 'not-verified')).toBe(true);
  });
  it('refuses remote base URLs, credentials, unknown settings, duplicate routes, and external resource reads', () => {
    expect(() => localOrigin('https://example.com')).toThrow();
    expect(() => localOrigin('http://user:pass@127.0.0.1')).toThrow();
    expect(() =>
      localReader('http://127.0.0.1:1', origin, '/tmp')('https://example.com'),
    ).toThrow();
    expect(() =>
      configSchema.parse({
        name: 'x',
        defaultAudience: 'public-search',
        baseUrl: 'http://127.0.0.1:1',
        routes: [{ path: '/' }],
      }),
    ).toThrow();
    expect(() =>
      configSchema.parse({
        name: 'x',
        defaultAudience: 'preview',
        baseUrl: 'http://127.0.0.1:1',
        routes: [{ path: '/' }, { path: '/' }],
      }),
    ).toThrow();
  });
});
