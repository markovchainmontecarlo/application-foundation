import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Report } from './configuration';

export async function writeReport(report: Report, directory: string) {
  await mkdir(directory, { recursive: true });
  const escape = (value: string) =>
    value
      .replace(/\|/g, '\\|')
      .replace(/[\r\n]+/g, ' ')
      .replace(/</g, '&lt;');
  const markdown = [
    `# ${report.name}: ${report.status.toUpperCase()}`,
    `Scope: ${report.scope}`,
    `Policy SHA-256: ${report.policyHash}`,
    `Inventory routes: ${report.routes.length}`,
    '',
    '| Route | Check | Result | Expected | Observed | Evidence |',
    '|---|---|---|---|---|---|',
    ...report.findings.map(
      (f) =>
        `| ${[f.route, f.check, f.result, f.expected, f.observed, f.evidence ?? '—'].map(escape).join(' | ')} |`,
    ),
    '',
    '## Limits',
    ...report.limitations.map((l) => '- ' + l),
    '',
  ]
    .join('\n\n')
    .replace(/\|\n\n\|/g, '|\n|');
  await writeFile(
    join(directory, 'report.json'),
    JSON.stringify(report, null, 2) + '\n',
  );
  await writeFile(join(directory, 'report.md'), markdown);
}
