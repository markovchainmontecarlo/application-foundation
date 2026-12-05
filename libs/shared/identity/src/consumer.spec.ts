import { describe, it, expect, vi, afterEach } from 'vitest';
import { createIdentityConsumer, readProductEnvironment } from './consumer';
const env = {
  DATABASE_URL: 'postgresql://product:password@localhost/product',
  IDENTITY_URL: 'http://localhost:4441',
  PRODUCT_ID: 'test',
  WEB_ORIGIN: 'http://localhost:4400',
  PORT: 4401,
};
afterEach(() => vi.unstubAllGlobals());
describe('product identity boundary', () => {
  it('fails closed when identity is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await expect(
      createIdentityConsumer(env).api.getSession({ headers: new Headers() }),
    ).rejects.toThrow('offline');
  });
  it('refuses missing grants and rejects malformed upstream identity', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 403 }))
      .mockResolvedValueOnce(Response.json({ user: { id: 'spoof' } }));
    vi.stubGlobal('fetch', fetch);
    const client = createIdentityConsumer(env);
    expect(await client.api.getSession({ headers: new Headers() })).toBeNull();
    await expect(
      client.api.getSession({ headers: new Headers() }),
    ).rejects.toThrow();
  });
  it('requires explicit product identity configuration without account-store credentials', () => {
    expect(readProductEnvironment({ ...env, PORT: '4401' })).toEqual(env);
    expect(() =>
      readProductEnvironment({ ...env, PORT: '4401', PRODUCT_ID: '' }),
    ).toThrow();
  });
});
