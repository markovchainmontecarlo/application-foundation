import { it, expect } from 'vitest';
import { readEnvironment } from './index';
it('refuses missing secrets and partially configured Google authentication', () => {
  expect(() => readEnvironment({})).toThrow();
  expect(() =>
    readEnvironment({
      DATABASE_URL: 'postgres://localhost/db',
      BETTER_AUTH_SECRET: 'a'.repeat(32),
      BETTER_AUTH_URL: 'http://localhost',
      WEB_ORIGIN: 'http://localhost',
      SMTP_URL: 'smtp://localhost',
      MAIL_FROM: 'a@b.test',
      GOOGLE_CLIENT_ID: 'alone',
    }),
  ).toThrow();
});
