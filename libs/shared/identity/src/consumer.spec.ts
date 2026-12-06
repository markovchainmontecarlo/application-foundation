import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Request, Response } from 'express';
import {
  createIdentityConsumer,
  identityHandler,
  readProductEnvironment,
} from './consumer';
const env = {
  DATABASE_URL: 'postgresql://product:password@localhost/product',
  IDENTITY_URL: 'http://localhost:4441',
  PRODUCT_ID: 'test',
  WEB_ORIGIN: 'http://localhost:4400',
  PORT: 4401,
};
const { IDENTITY_URL, PRODUCT_ID, ...withoutIdentity } = env;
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
  it('accepts product identity configuration as a pair without account-store credentials', () => {
    expect(readProductEnvironment({ ...env, PORT: '4401' })).toEqual(env);
    expect(() =>
      readProductEnvironment({ ...env, PORT: '4401', PRODUCT_ID: '' }),
    ).toThrow();
  });
  it('accepts neither identity setting and refuses only one of them', () => {
    expect(readProductEnvironment({ ...withoutIdentity, PORT: '4401' })).toEqual(withoutIdentity);
    expect(() =>
      readProductEnvironment({ ...withoutIdentity, PORT: '4401', IDENTITY_URL }),
    ).toThrow('Supply both IDENTITY_URL and PRODUCT_ID or neither');
    expect(() =>
      readProductEnvironment({ ...withoutIdentity, PORT: '4401', PRODUCT_ID }),
    ).toThrow('Supply both IDENTITY_URL and PRODUCT_ID or neither');
  });
  it('treats every caller as unauthenticated without identity, making no request', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const client = createIdentityConsumer(withoutIdentity);
    const headers = new Headers({ cookie: 'session=x' });
    expect(await client.api.getAccess({ headers })).toEqual({
      status: 'unauthenticated',
    });
    expect(await client.api.getSession({ headers })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('answers account routes as not there without identity', () => {
    const res = { status: vi.fn(), json: vi.fn(), sendStatus: vi.fn() };
    res.status.mockReturnValue(res);
    identityHandler(withoutIdentity)(
      { originalUrl: '/api/auth/get-session', method: 'GET', headers: {} } as Request,
      res as unknown as Response,
    );
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({
      message: 'Accounts are not configured for this application.',
    });
  });
});
