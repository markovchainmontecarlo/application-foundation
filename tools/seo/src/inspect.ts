import { createHash } from 'node:crypto';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import robotsParser from 'robots-parser';
import { indexingDirectives, primaryText } from './checks';
import type { Finding, Report, SeoConfig } from './configuration';

export function localOrigin(value: string): string {
  const u = new URL(value);
  if (
    u.protocol !== 'http:' ||
    !['127.0.0.1', '[::1]'].includes(u.hostname) ||
    u.username ||
    u.password ||
    u.pathname !== '/' ||
    u.search ||
    u.hash
  ) {
    throw new Error(
      'baseUrl must be an HTTP loopback IP origin (127.0.0.1 or [::1])',
    );
  }
  return u.origin;
}

export async function artifactRoutes(
  directory: string,
  prefix = '',
): Promise<string[]> {
  const paths: string[] = [];
  for (const entry of await readdir(join(directory, prefix), {
    withFileTypes: true,
  })) {
    const path = prefix + entry.name;
    if (entry.isDirectory())
      paths.push(...(await artifactRoutes(directory, path + '/')));
    else if (
      entry.isFile() &&
      path.endsWith('.html') &&
      !['404.html', '500.html'].includes(path)
    ) {
      paths.push(
        '/' + (path.endsWith('index.html') ? path.slice(0, -10) : path),
      );
    }
  }
  return paths;
}

// Every network request stays at this loopback origin, including redirects.
export function localReader(
  baseUrl: string,
  publicOrigin: string,
  evidenceDir: string,
) {
  const origin = localOrigin(baseUrl);
  const cache = new Map<
    string,
    Promise<{
      status: number;
      body: string;
      headers: Headers;
      evidence: string;
    }>
  >();
  return function read(input: string) {
    const u = new URL(input, publicOrigin);
    if (![new URL(publicOrigin).origin, origin].includes(u.origin))
      throw new Error(`External request refused: ${u.origin}`);
    const path = u.pathname + u.search;
    if (!cache.has(path)) {
      cache.set(
        path,
        (async () => {
          if (cache.size >= 500)
            throw new Error(
              'Inspection exceeded 500 resources; coverage incomplete',
            );
          const response = await fetch(origin + path, {
            redirect: 'manual',
            signal: AbortSignal.timeout(5000),
          });
          // Bound the body while reading; do not buffer arbitrarily large responses.
          let body = '';
          let bytes = 0;
          const decoder = new TextDecoder();
          if (response.body) {
            const reader = response.body.getReader();
            try {
              while (true) {
                const next = await reader.read();
                if (next.done) break;
                bytes += next.value.byteLength;
                if (bytes > 4_000_000)
                  throw new Error('Response exceeds 4 MB; coverage incomplete');
                body += decoder.decode(next.value, { stream: true });
              }
              body += decoder.decode();
            } finally {
              await reader.cancel();
            }
          }
          const evidence =
            createHash('sha256').update(path).digest('hex').slice(0, 16) +
            '.json';
          await mkdir(evidenceDir, { recursive: true });
          await writeFile(
            join(evidenceDir, evidence),
            JSON.stringify(
              {
                path,
                status: response.status,
                headers: Object.fromEntries(response.headers),
                body,
              },
              null,
              2,
            ),
          );
          return {
            status: response.status,
            headers: response.headers,
            body,
            evidence: 'evidence/' + evidence,
          };
        })(),
      );
    }
    return cache.get(path)!;
  };
}

export async function inspect(
  config: SeoConfig,
  baseUrl: string,
  outputDir: string,
): Promise<Report> {
  const findings: Finding[] = [];
  const publicOrigin = new URL(config.publicOrigin ?? baseUrl).origin;
  const read = localReader(baseUrl, publicOrigin, join(outputDir, 'evidence'));
  const add = (
    route: string,
    check: string,
    ok: boolean,
    expected: string,
    observed: string,
    evidence?: string,
  ) =>
    findings.push({
      route,
      check,
      result: ok ? 'pass' : 'fail',
      expected,
      observed,
      evidence,
    });
  const gap = (route: string, check: string, error: unknown) =>
    findings.push({
      route,
      check,
      result: 'not-verified',
      expected: 'Complete local observation',
      observed: String(error),
    });
  const paths = new Set(config.routes.map((r) => r.path));
  if (config.artifactDir) {
    try {
      for (const path of await artifactRoutes(config.artifactDir))
        paths.add(path);
    } catch (e) {
      gap('*', 'route-inventory', e);
    }
  }
  add(
    '*',
    'route-inventory',
    paths.size > 0 && paths.size <= 200,
    '1–200 inventory routes; no silent truncation',
    `${paths.size} routes`,
  );
  const policy = (path: string) => config.routes.find((r) => r.path === path);
  const isPublic = (path: string) =>
    (policy(path)?.audience ?? config.defaultAudience) === 'public-search';
  const hasPublic = [...paths].some(isPublic);
  const titles = new Map<string, string>();
  let robots: ReturnType<typeof robotsParser> | undefined;
  try {
    const r = await read('/robots.txt');
    add(
      '/robots.txt',
      'robots-response',
      r.status === 404 ||
        (r.status === 200 &&
          !r.headers.get('content-type')?.includes('text/html')),
      'robots text or 404 (no restrictions)',
      String(r.status),
      r.evidence,
    );
    robots = robotsParser(
      publicOrigin + '/robots.txt',
      r.status === 200 ? r.body : '',
    );
  } catch (e) {
    gap('/robots.txt', 'robots-response', e);
  }

  const sitemap = new Set<string>();
  const pending = ['/sitemap.xml'];
  const seenMaps = new Set<string>();
  while (pending.length) {
    const path = pending.shift()!;
    if (seenMaps.has(path)) continue;
    seenMaps.add(path);
    if (seenMaps.size > 20) {
      gap(path, 'sitemap', 'Sitemap index exceeds 20 files');
      break;
    }
    try {
      const r = await read(path);
      if (r.status === 404 && path === '/sitemap.xml' && !hasPublic) {
        findings.push({
          route: path,
          check: 'sitemap',
          result: 'not-applicable',
          expected: 'No indexable routes',
          observed: 'No sitemap',
          evidence: r.evidence,
        });
        continue;
      }
      add(
        path,
        'sitemap-response',
        r.status === 200,
        '200 XML sitemap',
        String(r.status),
        r.evidence,
      );
      if (r.status !== 200) continue;
      const dom = new JSDOM(r.body, { contentType: 'text/xml' });
      try {
        const root = dom.window.document.documentElement;
        if (!['sitemapindex', 'urlset'].includes(root.localName))
          throw new Error('Expected sitemapindex or urlset');
        for (const loc of root.querySelectorAll('loc')) {
          const u = new URL(loc.textContent?.trim() ?? '');
          const correct = u.origin === publicOrigin && !u.search && !u.hash;
          add(
            path,
            'sitemap-origin',
            correct,
            `Absolute URL at ${publicOrigin}, no query/fragment`,
            u.href,
            r.evidence,
          );
          if (!correct) continue;
          if (root.localName === 'sitemapindex') pending.push(u.pathname);
          else {
            add(
              u.pathname,
              'sitemap-membership',
              paths.has(u.pathname) && isPublic(u.pathname),
              'Inventory route intended for indexing',
              u.href,
              r.evidence,
            );
            add(
              u.pathname,
              'sitemap-duplicate',
              !sitemap.has(u.pathname),
              'One sitemap entry per route',
              u.href,
              r.evidence,
            );
            sitemap.add(u.pathname);
          }
        }
      } finally {
        dom.window.close();
      }
    } catch (e) {
      gap(path, 'sitemap', e);
    }
  }

  for (const path of [...paths].sort().slice(0, 200)) {
    try {
      const r = await read(path);
      add(
        path,
        'html-response',
        r.status === 200 &&
          Boolean(r.headers.get('content-type')?.includes('text/html')),
        '200 text/html without redirect',
        `${r.status} ${r.headers.get('content-type')}`,
        r.evidence,
      );
      if (r.status !== 200) continue;
      const dom = new JSDOM(r.body, { url: publicOrigin + path }); // Scripts/resources deliberately disabled.
      try {
        const document = dom.window.document;
        const metaRobots = [...document.querySelectorAll('meta[name]')]
          .filter((el) =>
            ['robots', 'googlebot'].includes(
              el.getAttribute('name')!.toLowerCase(),
            ),
          )
          .map((el) => el.getAttribute('content') ?? '');
        const directives = [...metaRobots, r.headers.get('x-robots-tag') ?? '']
          .join(',')
          .toLowerCase();
        const noindex = indexingDirectives(
          document,
          r.headers.get('x-robots-tag') ?? '',
        );
        add(
          path,
          'indexing',
          isPublic(path) ? !noindex.google : noindex.global,
          isPublic(path)
            ? 'No noindex directive'
            : 'Initial HTML/header noindex',
          directives || 'No directives',
          r.evidence,
        );
        if (isPublic(path)) {
          add(
            path,
            'robots-allowed',
            Boolean(robots) &&
              robots!.isAllowed(publicOrigin + path, 'Googlebot') !== false,
            'Googlebot permitted to crawl',
            robots
              ? String(robots.isAllowed(publicOrigin + path, 'Googlebot'))
              : 'Unknown',
            r.evidence,
          );
          const title =
            document.querySelector('title')?.textContent?.trim() ?? '';
          add(
            path,
            'title',
            document.querySelectorAll('title').length === 1 && Boolean(title),
            'One nonempty title',
            title,
            r.evidence,
          );
          add(
            path,
            'title-unique',
            !titles.has(title),
            'Distinct title within inventory',
            titles.has(title) ? `Also used by ${titles.get(title)}` : title,
            r.evidence,
          );
          titles.set(title, path);
          const descriptions = [
            ...document.querySelectorAll('meta[name]'),
          ].filter(
            (el) => el.getAttribute('name')?.toLowerCase() === 'description',
          );
          add(
            path,
            'description',
            descriptions.length === 1 &&
              Boolean(descriptions[0]?.getAttribute('content')?.trim()),
            'One nonempty description',
            descriptions.map((el) => el.getAttribute('content')).join(';'),
            r.evidence,
          );
          const canonicals = [...document.querySelectorAll('link[rel]')].filter(
            (el) =>
              el
                .getAttribute('rel')
                ?.toLowerCase()
                .split(/\s+/)
                .includes('canonical'),
          );
          const expected = publicOrigin + path;
          add(
            path,
            'canonical',
            canonicals.length === 1 &&
              canonicals[0]?.getAttribute('href') === expected,
            `One absolute canonical: ${expected}`,
            canonicals.map((el) => el.getAttribute('href')).join(';') ||
              'Missing',
            r.evidence,
          );
          const content = primaryText(
            document,
            policy(path)?.contentSelector ?? 'main',
          );
          add(
            path,
            'initial-content',
            Boolean(content),
            'Primary text in initial HTML content selector',
            content.slice(0, 200) || 'Missing',
            r.evidence,
          );
          add(
            path,
            'sitemap-coverage',
            sitemap.has(path),
            'Indexable route in sitemap',
            sitemap.has(path) ? 'Present' : 'Missing',
            r.evidence,
          );
          for (const img of document.querySelectorAll('img'))
            add(
              path,
              'image-alt',
              img.hasAttribute('alt'),
              'Image alt attribute (empty allowed for decoration)',
              img.getAttribute('src') ?? '',
              r.evidence,
            );
        }
        const types = new Set<string>();
        const collect = (value: unknown) => {
          if (Array.isArray(value)) value.forEach(collect);
          else if (value && typeof value === 'object') {
            const obj = value as Record<string, unknown>;
            for (const t of [obj['@type']].flat())
              if (typeof t === 'string') types.add(t);
            Object.values(obj).forEach(collect);
          }
        };
        for (const script of document.querySelectorAll(
          'script[type="application/ld+json"]',
        )) {
          try {
            collect(JSON.parse(script.textContent ?? ''));
            add(
              path,
              'structured-data-json',
              true,
              'Valid JSON',
              'Parsed',
              r.evidence,
            );
          } catch (e) {
            add(
              path,
              'structured-data-json',
              false,
              'Valid JSON',
              String(e),
              r.evidence,
            );
          }
        }
        for (const type of policy(path)?.structuredDataTypes ?? [])
          add(
            path,
            'structured-data-type',
            types.has(type),
            `Declared type ${type}`,
            [...types].join(',') || 'Missing',
            r.evidence,
          );
        for (const anchor of document.querySelectorAll('a[href]')) {
          const u = new URL((anchor as HTMLAnchorElement).href);
          if (u.origin !== publicOrigin) continue; // External links are not crawled.
          let target = u.href;
          const visited = new Set<string>();
          let valid = false;
          for (let hop = 0; hop < 6; hop++) {
            if (visited.has(target)) break;
            visited.add(target);
            const linked = await read(target);
            if ([301, 302, 303, 307, 308].includes(linked.status)) {
              target = new URL(linked.headers.get('location') ?? '', target)
                .href;
              if (new URL(target).origin !== publicOrigin) break;
            } else {
              valid = linked.status >= 200 && linked.status < 300;
              break;
            }
          }
          add(
            path,
            'internal-link',
            valid,
            'Local destination resolves within 5 redirects',
            u.href,
            r.evidence,
          );
        }
      } finally {
        dom.window.close();
      }
    } catch (e) {
      gap(path, 'page-inspection', e);
    }
  }
  if (hasPublic) {
    try {
      const r = await read('/__foundation_seo_missing_8e831c__');
      add(
        '*',
        'not-found',
        [404, 410].includes(r.status),
        'Missing public route returns 404/410',
        String(r.status),
        r.evidence,
      );
    } catch (e) {
      gap('*', 'not-found', e);
    }
  }
  return {
    name: config.name,
    policyHash: createHash('sha256')
      .update(JSON.stringify(config))
      .digest('hex'),
    status: findings.some((f) => ['fail', 'not-verified'].includes(f.result))
      ? 'fail'
      : 'pass',
    scope: 'local-production-http',
    routes: [...paths].sort(),
    findings,
    limitations: [
      'No external URLs fetched; no deployed infrastructure, indexing or ranking verified.',
      'Inventory covers supplied routes and static HTML files; SSR owners must supply complete native route exports.',
      'Content presence and JSON syntax do not prove content quality, schema semantics, authentication, visual usability or performance. Use applicable browser/security checks and review.',
    ],
  };
}
