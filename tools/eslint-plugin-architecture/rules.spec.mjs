import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import eslint from 'eslint';
import tsParser from '@typescript-eslint/parser';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import { describe, expect, it } from 'vitest';
import plugin from './index.mjs';

const linter = new eslint.Linter({ configType: 'flat' });

/**
 * Runs one architecture rule through the real ESLint linter.
 * @param {string} rule
 * @param {string} code
 * @param {string} filename
 */
function lint(rule, code, filename) {
  const messages = linter.verify(
    code,
    [
      {
        files: ['**/*.ts', '**/*.tsx'],
        languageOptions: {
          parser: tsParser,
          parserOptions: { ecmaFeatures: { jsx: filename.endsWith('.tsx') } },
        },
        plugins: { architecture: plugin },
        rules: { [`architecture/${rule}`]: 'error' },
      },
    ],
    { filename },
  );
  expect(messages.filter((message) => message.fatal)).toEqual([]);
  return messages;
}

const VIEW = 'libs/demo/feature/src/job-list.tsx';
const RENDER = '\nexport const JobList = () => <ul><li>Job</li></ul>;\n';

describe('architecture/no-transport-in-presentation', () => {
  const refused = [
    ['static generated client import', "import { client } from '@application-foundation/demo-api-client';"],
    ['type-only generated schema import', "import type { paths } from '../../api-client/src/schema.d';"],
    ['generated OpenAPI document', "import spec from '../../api-client/generated/openapi.json';"],
    ['re-export of generated client', "export * from '@application-foundation/demo-api-client';"],
    ['named re-export of HTTP client', "export { default as createClient } from 'openapi-fetch';"],
    ['literal dynamic ORM import', "const orm = import('drizzle-orm');"],
    ['template-literal dynamic Nest import', 'const nest = import(`@nestjs/common`);'],
    ['literal require of database driver', "const pg = require('pg');"],
    ['import-equals require of HTTP client', "import axios = require('axios');"],
    ['type-level import of generated client', "type Client = typeof import('@application-foundation/demo-api-client');"],
    ['backend DTO validation', "import { IsString } from 'class-validator';"],
  ];
  it.each(refused)('refuses %s in a JSX module', (_case, statement) => {
    const messages = lint('no-transport-in-presentation', statement + RENDER, VIEW);
    expect(messages).toHaveLength(1);
    expect(messages[0].ruleId).toBe('architecture/no-transport-in-presentation');
    expect(messages[0].messageId).toBe('refused');
    expect(messages[0].message).toContain('data-access');
  });

  it('reports a non-literal dynamic specifier as unchecked instead of accepting it', () => {
    const messages = lint(
      'no-transport-in-presentation',
      'const load = (name: string) => import(name);' + RENDER,
      VIEW,
    );
    expect(messages.map((message) => message.messageId)).toEqual(['unsupported']);
  });

  it('reports every refused import in one module', () => {
    const messages = lint(
      'no-transport-in-presentation',
      "import createClient from 'openapi-fetch';\nimport { db } from 'drizzle-orm';" + RENDER,
      VIEW,
    );
    expect(messages.map((message) => message.line)).toEqual([1, 2]);
  });

  it('allows data-access models and hooks, shared UI, account, form and query libraries', () => {
    const messages = lint(
      'no-transport-in-presentation',
      [
        "import { useJobs, type JobSummary } from '@application-foundation/demo-data-access';",
        "import { Button } from '@application-foundation/shared-ui';",
        "import { AccountGate } from '@application-foundation/shared-account';",
        "import { createAuthClient } from 'better-auth/react';",
        "import { useQuery } from '@tanstack/react-query';",
        "import { useForm } from 'react-hook-form';",
        "import { z } from 'zod';",
        "import { jobFormSchema } from './schema';",
        "import { Link } from 'react-router-dom';",
        "const Lazy = import('./job-detail');",
      ].join('\n') + RENDER,
      VIEW,
    );
    expect(messages).toEqual([]);
  });

  it('does not treat a module without JSX as presentation', () => {
    const messages = lint(
      'no-transport-in-presentation',
      "import { client } from '@application-foundation/demo-api-client';\nexport const load = () => client.GET('/api/jobs');\n",
      'libs/demo/feature/src/adapter.tsx',
    );
    expect(messages).toEqual([]);
  });
});

describe('architecture/pure-domain', () => {
  const DOMAIN = 'libs/demo/domain/src/job.ts';
  const refused = [
    ["import { useState } from 'react';", 'UI framework'],
    ["import { Injectable } from '@nestjs/common';", 'backend framework'],
    ["import { eq } from 'drizzle-orm';", 'persistence'],
    ["import { request } from 'node:http';", 'HTTP client'],
    ["import createClient from 'openapi-fetch';", 'HTTP client'],
    ["import Stripe from 'stripe';", 'provider integration'],
    ["import { betterAuth } from 'better-auth';", 'provider integration'],
    ["export * from '@application-foundation/demo-api-client';", 'generated API transport'],
    ["const pg = require('pg');", 'persistence'],
    ["const query = import('@tanstack/query-core');", 'UI framework'],
  ];
  it.each(refused)('refuses %s', (statement, category) => {
    const messages = lint('pure-domain', `${statement}\nexport const ok = true;\n`, DOMAIN);
    expect(messages).toHaveLength(1);
    expect(messages[0].messageId).toBe('refused');
    expect(messages[0].message).toContain(category);
  });

  it('allows relative domain modules, platform-neutral built-ins and validation-free utilities', () => {
    const messages = lint(
      'pure-domain',
      [
        "import { normalizeEmail } from './email';",
        "import type { JobStatus } from './status';",
        "import { randomUUID } from 'node:crypto';",
        "import { z } from 'zod';",
        "export * from './transitions';",
        'export const id = randomUUID();',
      ].join('\n'),
      DOMAIN,
    );
    expect(messages).toEqual([]);
  });

  it('reports a non-literal require as unchecked', () => {
    const messages = lint('pure-domain', 'const name = "pg";\nconst m = require(name);\n', DOMAIN);
    expect(messages.map((message) => message.messageId)).toEqual(['unsupported']);
  });
});

describe('architecture/policy-integrity', () => {
  it('fails the file with the supplied reason', () => {
    const messages = linter.verify(
      'export const x = 1;\n',
      [
        {
          files: ['**/*.ts'],
          languageOptions: { parser: tsParser },
          plugins: { architecture: plugin },
          rules: { 'architecture/policy-integrity': ['error', { reason: 'no project graph' }] },
        },
      ],
      { filename: 'libs/demo/feature/src/x.ts' },
    );
    expect(messages).toHaveLength(1);
    expect(messages[0].severity).toBe(2);
    expect(messages[0].message).toBe('Architecture policy cannot be enforced: no project graph');
  });
});

describe('diagnostic documentation', () => {
  it.each(Object.entries(plugin.rules))('describes %s', (_name, rule) => {
    expect(rule.meta.docs.description).toEqual(expect.any(String));
  });
});

/**
 * Runs one rule through the real linter, optionally with extra rules, returning messages.
 * @param {Record<string, unknown>} rules
 * @param {string} code
 * @param {string} filename
 */
function lintWith(rules, code, filename) {
  const messages = linter.verify(
    code,
    [
      {
        files: ['**/*.ts', '**/*.tsx'],
        languageOptions: {
          parser: tsParser,
          parserOptions: { ecmaFeatures: { jsx: filename.endsWith('.tsx') } },
        },
        plugins: { architecture: plugin, '@typescript-eslint': tsPlugin },
        rules,
      },
    ],
    { filename },
  );
  expect(messages.filter((message) => message.fatal)).toEqual([]);
  return messages;
}

const source = (path) => readFileSync(join(process.cwd(), path), 'utf8');

describe('architecture/no-transport-in-presentation network calls', () => {
  it.each([
    ['global fetch', "const load = () => fetch('/api/notes');"],
    ['window.fetch', "const load = () => window.fetch('/api/notes');"],
    ['computed global fetch', "const load = () => globalThis['fetch']('/api/notes');"],
    ['computed XMLHttpRequest', "const request = new window['XMLHttpRequest']();"],
    ['globalThis.fetch', "const load = () => globalThis.fetch('/api/notes');"],
    ['XMLHttpRequest', 'const request = new XMLHttpRequest();'],
  ])('refuses %s in a JSX module', (_case, statement) => {
    const messages = lint('no-transport-in-presentation', statement + RENDER, VIEW);
    expect(messages.map((message) => message.messageId)).toEqual(['network']);
    expect(messages[0].message).toContain('data-access');
  });

  it('allows a locally bound fetch and modules without JSX', () => {
    expect(lint('no-transport-in-presentation', "const load = () => globalThis['console'].log('x');" + RENDER, VIEW)).toEqual([]);
    expect(lint('no-transport-in-presentation', "const run = (globalThis: { fetch: () => void }) => globalThis['fetch']();" + RENDER, VIEW)).toEqual([]);
    expect(
      lint('no-transport-in-presentation', 'const run = (fetch: () => void) => fetch();' + RENDER, VIEW),
    ).toEqual([]);
    expect(
      lint('no-transport-in-presentation', "export const load = () => fetch('/x');\n", 'libs/demo/feature/src/x.tsx'),
    ).toEqual([]);
  });
});

describe('architecture/thin-app', () => {
  const APP_VIEW = 'apps/demo-web/src/app/app.tsx';
  const APP_API = 'apps/demo-api/src/app/app.module.ts';
  it.each([
    ['named useQuery import', "import { useQuery } from '@tanstack/react-query';\nexport const x = useQuery;", APP_VIEW, 'hook'],
    ['named useMutation import', "import { useMutation as m } from '@tanstack/react-query';\nexport const x = m;", APP_VIEW, 'hook'],
    ['generated client', "import { api } from '@application-foundation/demo-api-client';\nexport const x = api;", APP_VIEW, 'refused'],
    ['database driver', "import { Pool } from 'pg';\nexport const x = Pool;", APP_API, 'refused'],
    ['ORM', "export const db = import('drizzle-orm/node-postgres');", APP_API, 'refused'],
    ['HTTP client', "import createClient from 'openapi-fetch';\nexport const x = createClient;", APP_VIEW, 'refused'],
    ['Nest controller', "import { Controller, Get } from '@nestjs/common';\n@Controller('x') export class X { @Get() get() { return 1; } }", APP_API, 'declaration'],
    ['Nest injectable', "import { Injectable } from '@nestjs/common';\n@Injectable() export class Service {}", APP_API, 'declaration'],
  ])('refuses %s in application source', (_case, code, filename, messageId) => {
    const messages = lint('thin-app', code, filename);
    expect(messages.map((message) => message.messageId)).toEqual([messageId]);
    expect(messages[0].message).toMatch(/library|feature|data-access|infrastructure/);
  });

  it.each([
    'apps/app-web/src/main.tsx',
    'apps/app-api/src/main.ts',
    'apps/app-api/src/app/app.module.ts',
    'apps/identity-api/src/main.ts',
  ])('permits the actual composition in %s', (path) => {
    expect(lint('thin-app', source(path), path)).toEqual([]);
  });

  it('permits query clients, routes, module wiring and lazy screens', () => {
    const code = [
      "import { QueryClient, QueryClientProvider } from '@tanstack/react-query';",
      "import { Module } from '@nestjs/common';",
      "import { toNodeHandler } from 'better-auth/node';",
      "import { Route } from 'react-router-dom';",
      "const Lazy = import('./screen');",
      'const client = new QueryClient();',
      '@Module({ imports: [] }) export class AppModule {}',
      'export const App = () => <QueryClientProvider client={client}><Route path="/" /></QueryClientProvider>;',
      'export { toNodeHandler, Lazy };',
    ].join('\n');
    expect(lint('thin-app', code, APP_VIEW)).toEqual([]);
  });
});

describe('architecture/backend-layers', () => {
  const at = (layer) => `libs/demo/api/src/${layer}/notes.ts`;
  it.each([
    ['transport', "import { Pool } from 'pg';", 'infrastructure'],
    ['transport', "import { eq } from 'drizzle-orm';", 'infrastructure'],
    ['transport', "import nodemailer from 'nodemailer';", 'infrastructure'],
    ['transport', "import Stripe from 'stripe';", 'infrastructure'],
    ['application', "import { Injectable } from '@nestjs/common';", 'transport'],
    ['application', "import type { Request } from 'express';", 'transport'],
    ['application', "import { Pool } from 'pg';", 'port'],
    ['application', "import nodemailer from 'nodemailer';", 'port'],
    ['domain', "import { Injectable } from '@nestjs/common';", 'framework'],
    ['domain', "const pg = require('pg');", 'framework'],
  ])('refuses %s importing %s', (layer, statement, remedy) => {
    const messages = lint('backend-layers', `${statement}\nexport const x = 1;\n`, at(layer));
    expect(messages.map((message) => message.messageId)).toEqual(['refused']);
    expect(messages[0].message).toContain(remedy);
  });

  it('permits authentication HTTP header adaptation', () => {
    expect(lint('backend-layers', "import { fromNodeHeaders } from 'better-auth/node'; export const adapt = fromNodeHeaders;", at('transport'))).toEqual([]);
  });

  it('refuses controllers outside transport and unlayered backend source', () => {
    const controller = "import { Controller } from '@nestjs/common';\n@Controller('notes') export class Notes {}\n";
    expect(lint('backend-layers', controller, at('application')).map((m) => m.messageId)).toContain('controller');
    expect(lint('backend-layers', controller, at('infrastructure')).map((m) => m.messageId)).toEqual(['controller']);
    expect(lint('backend-layers', 'export const x = 1;\n', 'libs/demo/api/src/schema.ts').map((m) => m.messageId)).toEqual([
      'unlayered',
    ]);
  });

  it('permits infrastructure, composition, framework-neutral ports and the public entry', () => {
    expect(
      lint('backend-layers', "import { Pool } from 'pg';\nimport nodemailer from 'nodemailer';\nexport const x = [Pool, nodemailer];\n", at('infrastructure')),
    ).toEqual([]);
    expect(
      lint('backend-layers', "import { Module } from '@nestjs/common';\nimport { Pool } from 'pg';\n@Module({}) export class M {}\nexport const p = Pool;\n", at('composition')),
    ).toEqual([]);
    expect(
      lint(
        'backend-layers',
        "import { randomUUID } from 'node:crypto';\nimport type { Note } from '../domain/note';\nexport type NoteStore = { list(owner: string): Promise<Note[]> };\nexport const id = randomUUID();\n",
        at('application'),
      ),
    ).toEqual([]);
    expect(
      lint('backend-layers', "import { Controller } from '@nestjs/common';\n@Controller('notes') export class Notes {}\n", at('transport')),
    ).toEqual([]);
    expect(lint('backend-layers', "export * from './composition/module';\n", 'libs/demo/api/src/index.ts')).toEqual([]);
  });
});

describe('architecture/no-raw-color', () => {
  const view = (jsx) => `import { cn } from 'cn';\nimport { cva } from 'class-variance-authority';\nexport const V = ({ x, user }: { x: string; user: { color: string } }) => ${jsx};\n`;
  it.each([
    ['arbitrary hex utility', '<div className="p-4 bg-[#234223]" />'],
    ['palette utility', '<div className="text-red-500" />'],
    ['variant palette utility', '<div className="hover:bg-white" />'],
    ['color inside arbitrary shadow', '<div className="shadow-[0_0_0_1px_rgb(0_0_0)]" />'],
    ['arbitrary property', '<div className="[color:tomato]" />'],
    ['inline hex style', "<div style={{ color: '#234223' }} />"],
    ['inline functional style', "<div style={{ background: 'rgb(1 2 3)' }} />"],
    ['inline named style', "<div style={{ borderColor: 'red' }} />"],
    ['custom property primitive in JSX', "<div style={{ ['--primary' as string]: 'oklch(0.5 0.1 20)' }} />"],
    ['cn argument', "<div className={cn('bg-blue-600', x)} />"],
    ['cva variant', "<div className={cva('p-2', { variants: { v: { a: 'border-emerald-300' } } })({})} />"],
    ['template literal', '<div className={`text-slate-700 ${x}`} />'],
    ['conditional class', "<div className={x ? 'bg-black' : 'bg-primary'} />"],
  ])('refuses %s', (_case, jsx) => {
    const messages = lint('no-raw-color', view(jsx), VIEW);
    expect(messages.map((message) => message.messageId)).toEqual(['raw']);
    expect(messages[0].message).toContain('semantic');
  });

  it('permits semantic utilities, keywords, token functions, dynamic user data and non-style strings', () => {
    const jsx = [
      '<div',
      ' className="bg-transparent border-current text-primary ring-ring/50 font-black bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] [&_h2]:text-[1.75rem] max-[700px]:grid-cols-1 bg-(--card)"',
      " style={{ color: user.color, gridTemplateColumns: '1fr 2fr', background: 'var(--primary)' }}",
      ' aria-label="red"',
      '><a href="#add">red</a></div>',
    ].join('');
    expect(lint('no-raw-color', view(jsx) + "const label = 'red';\nexport { label };\n", VIEW)).toEqual([]);
  });

  it.each(['libs/shared/ui/src/components/button.tsx', 'libs/shared/ui/src/components/input.tsx'])(
    'permits the shared control %s',
    (path) => {
      expect(lint('no-raw-color', source(path), path)).toEqual([]);
    },
  );
});

describe('architecture/ui-owned-contracts', () => {
  const DATA_ACCESS = 'libs/demo/data-access/src/index.ts';
  const contracts = (code) =>
    lintWith(
      {
        'architecture/ui-owned-contracts': 'error',
        '@typescript-eslint/explicit-module-boundary-types': 'error',
      },
      "import { useQuery, type UseQueryResult } from '@tanstack/react-query';\nimport { api, type components, type paths } from '@application-foundation/demo-api-client';\n" +
        code,
      DATA_ACCESS,
    );
  it.each([
    ['separate export', 'export type { components };'],
    ['aliased export', 'export type { components as Model };'],
    ['public constructor field', "export class Note { constructor(public dto: components['schemas']['NoteDto']) {} }"],
    ['anonymous default class field', "export default class { dto!: components['schemas']['NoteDto']; }"],
    ['public class field', "export class Note { title!: components['schemas']['NoteDto']['title']; }"],
    ['class method result', "export class Note { get(): components['schemas']['NoteDto'] { throw Error(); } }"],
    ['generated interface inheritance', "export interface Note extends components {}"],
    ['local generated alias inheritance', "type Dto = components['schemas']['NoteDto']; export interface Note extends Dto {}"],
    ['generated alias as view model', "export type NoteView = components['schemas']['NoteDto'];"],
    ['generated field annotation', "export interface Note { title: components['schemas']['NoteDto']['title'] }"],
    ['generated hook result', "export function useNotes(): UseQueryResult<components['schemas']['NoteDto'][]> { return useQuery({ queryKey: ['n'], queryFn: async () => [] as components['schemas']['NoteDto'][] }); }"],
    ['generated path result', "export const load = async (): Promise<paths['/api/notes']['get']> => { throw Error('x'); };"],
    ['client-derived result', 'export type Result = ReturnType<typeof api.GET>;'],
    ['re-exported generated types', "export type { components } from '@application-foundation/demo-api-client';"],
    ['re-exported generated module', "export * from '@application-foundation/demo-api-client';"],
    ['locally aliased then exported', "type Dto = components['schemas']['NoteDto'];\ninterface View { dto: Dto }\nexport type { View };"],
  ])('refuses %s', (_case, code) => {
    const messages = contracts(code);
    expect(messages.map((message) => message.ruleId)).toContain('architecture/ui-owned-contracts');
    expect(messages.find((m) => m.ruleId === 'architecture/ui-owned-contracts').message).toContain('UI-owned');
  });

  it('refuses inferred hook results that leak generated DTOs', () => {
    const inferred = [
      'export function useProjectMembers(projectId: string) {',
      "  const members = useQuery({ queryKey: ['m', projectId], queryFn: async () => (await api.GET('/api/projects/{projectId}/members', { params: { path: { projectId } } })).data! });",
      '  return { members };',
      '}',
    ].join('\n');
    const messages = contracts(inferred);
    expect(messages.map((message) => message.ruleId)).toEqual(['@typescript-eslint/explicit-module-boundary-types']);
  });

  it('permits mapper DTO inputs, private aliases and UI-owned hook contracts', () => {
    const code = [
      "type NoteDto = components['schemas']['NoteDto'];",
      'interface Identity { id: string }',
      'export interface Note extends Identity { heading: string; createdAt: Date }',
      "export function toNote(dto: components['schemas']['NoteDto']): Note { return { id: dto.id, heading: dto.title, createdAt: new Date(dto.createdAt) }; }",
      'export const fromDto = (dto: NoteDto): Note => toNote(dto);',
      "export function useNotes(): UseQueryResult<Note[]> { return useQuery({ queryKey: ['n'], queryFn: async () => ((await api.GET('/api/notes')).data ?? []).map(toNote) }); }",
    ].join('\n');
    expect(contracts(code)).toEqual([]);
  });
});

// Execute the literal portable README example, including its plugin registration.
describe('documented portable configuration', () => {
  it('accepts UI-owned contracts and refuses generated contracts', async () => {
    const text = source('tools/eslint-plugin-architecture/README.md');
    const snippet = text.split('```js')[2].split('```')[0];
    const config = await import(`data:text/javascript,${encodeURIComponent(snippet.replace("'typescript-eslint'", JSON.stringify(import.meta.resolve('typescript-eslint'))).replace("'@application-foundation/eslint-plugin-architecture'", JSON.stringify(new URL('./index.mjs', import.meta.url).href)))}`);
    expect(linter.verify('export interface Note { title: string }', config.default, { filename: 'src/data/notes.ts' })).toEqual([]);
    expect(linter.verify("import type { components } from '@application-foundation/demo-api-client'; export type { components };", config.default, { filename: 'src/data/notes.ts' }).map(m => m.ruleId)).toContain('architecture/ui-owned-contracts');
  });
});

it('permits UI-owned class fields and private generated helpers', () => {
  const code = "import type { components } from '@application-foundation/demo-api-client'; export class Note { title!: string; private dto!: components['schemas']['NoteDto']; #other!: components['schemas']['NoteDto']; constructor(private hidden: components['schemas']['NoteDto']) {} }";
  expect(lint('ui-owned-contracts', code, 'libs/demo/data-access/src/index.ts')).toEqual([]);
});
