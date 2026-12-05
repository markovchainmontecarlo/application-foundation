import { test, expect } from '@playwright/test';

test('the anonymous landing page is Hello world without a shell or login', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hello world', level: 1 })).toBeVisible();
  await expect(page.getByRole('banner')).toHaveCount(0);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByRole('complementary')).toHaveCount(0);
  await expect(page.getByLabel('Password')).toHaveCount(0);
  await expect(page.getByRole('button')).toHaveCount(0);
  expect((await request.get('/api/profile')).status()).toBe(401);
});
