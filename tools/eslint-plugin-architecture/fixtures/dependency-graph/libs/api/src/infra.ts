// Permitted: backend Node and server-only package use.
import { createHash } from 'node:crypto';
import pg from 'pg';
import { betterAuth } from 'better-auth';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import * as reporters from 'node:test/reporters';
import * as server from '_http_server';

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const pool = new pg.Pool();
export const auth = betterAuth;
export const nodeRuntime = { DatabaseSync, test, reporters, server };
