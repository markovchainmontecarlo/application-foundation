import { test, expect, type APIRequestContext } from '@playwright/test';
import { grant } from './identity-fixture';

const WEB = 'http://127.0.0.1:4400';
const PASSWORD = 'Foundation-password-123!';

type Playwright = Parameters<Parameters<typeof test>[2]>[0]['playwright'];

/** Registers through the product's auth proxy, verifies by Mailpit link and signs in again. */
async function account(playwright: Playwright, request: APIRequestContext, name: string, access: boolean) {
  const ctx = await playwright.request.newContext({ baseURL: WEB, extraHTTPHeaders: { Origin: WEB } });
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const email = `identity-${stamp}@example.test`;
  const username = `identity${stamp}`;
  const signUp = await ctx.post('/api/auth/sign-up/email', {
    data: { name, username, email, password: PASSWORD, callbackURL: WEB },
  });
  expect(signUp.ok()).toBeTruthy();
  let url = '';
  await expect
    .poll(async () => {
      const { messages } = await (await request.get('http://127.0.0.1:8040/api/v1/messages')).json();
      const message = messages.find((m: { To: { Address: string }[] }) => m.To.some((t) => t.Address === email));
      if (!message) return false;
      url = (await (await request.get(`http://127.0.0.1:8040/api/v1/message/${message.ID}`)).json()).Text.trim();
      return url.startsWith('http');
    })
    .toBe(true);
  if (access) await grant(email, 'app');
  await ctx.get(url);
  await ctx.post('/api/auth/sign-out');
  const signIn = await ctx.post('/api/auth/sign-in/username', { data: { username, password: PASSWORD } });
  expect(signIn.ok()).toBeTruthy();
  return { ctx, email };
}

test('product access requires a grant for this product and ends on revocation, origin refusal and sign-out', async ({ playwright, request }) => {
  const { ctx, email } = await account(playwright, request, 'Ungranted User', false);
  try {
    expect((await ctx.get('/api/profile')).status()).toBe(401);
    // A grant for another product identifier does not open this product.
    await grant(email, 'another-product');
    expect((await ctx.get('/api/profile')).status()).toBe(401);
    await grant(email, 'app');
    const profile = await ctx.get('/api/profile');
    expect(profile.status()).toBe(200);
    expect(await profile.json()).toEqual({ name: 'Ungranted User' });
    // Revocation applies to the existing session.
    await grant(email, 'app', false);
    expect((await ctx.get('/api/profile')).status()).toBe(401);
    await grant(email, 'app');
    expect((await ctx.get('/api/profile')).status()).toBe(200);
    const untrusted = await ctx.post('/api/auth/sign-out', { headers: { Origin: 'https://untrusted.example' } });
    expect(untrusted.status()).toBe(403);
    expect((await ctx.get('/api/profile')).status()).toBe(200);
    expect((await ctx.post('/api/auth/sign-out')).ok()).toBeTruthy();
    expect((await ctx.get('/api/profile')).status()).toBe(401);
  } finally {
    await ctx.dispose();
  }
});

test('two signed-in accounts each receive only their own profile', async ({ playwright, request }) => {
  const a = await account(playwright, request, 'Account A', true);
  const b = await account(playwright, request, 'Account B', true);
  try {
    expect(await (await a.ctx.get('/api/profile')).json()).toEqual({ name: 'Account A' });
    expect(await (await b.ctx.get('/api/profile')).json()).toEqual({ name: 'Account B' });
  } finally {
    await a.ctx.dispose();
    await b.ctx.dispose();
  }
});
