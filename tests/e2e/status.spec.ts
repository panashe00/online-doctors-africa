import { expect, test } from '@playwright/test';

test('status page connects through the generated client to API, Postgres, and Redis', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Platform status' })).toBeVisible();
  await expect(page.getByText('Postgres', { exact: true })).toBeVisible();
  await expect(page.getByText('Redis', { exact: true })).toBeVisible();
  await expect(page.getByText('Connected', { exact: true })).toHaveCount(3);
});
