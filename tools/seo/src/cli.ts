import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { preview, type PreviewServer } from 'vite';
import { configSchema, type Report } from './configuration';
import { inspect, localOrigin } from './inspect';
import { writeReport } from './report';

async function main() {
  const { values } = parseArgs({
    options: { config: { type: 'string' }, output: { type: 'string' } },
  });
  const output = resolve(values.output ?? 'artifacts/seo/run');
  let server: PreviewServer | undefined;
  let report: Report;
  try {
    if (!values.config)
      throw new Error(
        'Usage: tsx tools/seo/src/cli.ts --config <json> --output <directory>',
      );
    const config = configSchema.parse(
      JSON.parse(await readFile(values.config, 'utf8')),
    );
    let baseUrl = config.baseUrl;
    if (config.viteConfig) {
      server = await preview({
        configFile: resolve(config.viteConfig),
        preview: { host: '127.0.0.1', port: 0, strictPort: true, open: false },
        logLevel: 'error',
      });
      const address = server.httpServer.address();
      if (!address || typeof address === 'string')
        throw new Error('Preview did not bind TCP');
      baseUrl = `http://127.0.0.1:${address.port}`;
    }
    report = await inspect(config, localOrigin(baseUrl!), output);
  } catch (error) {
    report = {
      name: 'setup',
      policyHash: '',
      status: 'fail',
      scope: 'local-production-http',
      routes: [],
      findings: [
        {
          route: '*',
          check: 'setup',
          result: 'not-verified',
          expected: 'Valid configuration and available production server',
          observed: String(error),
        },
      ],
      limitations: ['Inspection did not complete.'],
    };
  } finally {
    if (server)
      await new Promise<void>((resolve, reject) => {
        server!.httpServer.close((e) => (e ? reject(e) : resolve()));
        if ('closeAllConnections' in server!.httpServer)
          server!.httpServer.closeAllConnections();
      });
  }
  await writeReport(report, output);
  console.log(
    `${report.name}: ${report.status}; ${report.routes.length} routes; reports: ${output}`,
  );
  process.exitCode = report.status === 'pass' ? 0 : 1;
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
