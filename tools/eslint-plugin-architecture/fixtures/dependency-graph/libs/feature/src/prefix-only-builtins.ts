// Rejected: prefix-only Node built-ins are absent from module.builtinModules.
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

export const database = DatabaseSync;
export const runTest = test;
export async function reporters() {
  return import('node:test/reporters');
}
