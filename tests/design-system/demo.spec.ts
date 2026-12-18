import { test, expect } from '@playwright/test';

test('patient and doctor dashboards share the shell and widgets', async ({ page }) => {
  await page.goto('http://127.0.0.1:3100/dev/design-system');
  await expect(page.getByRole('heading', { name: 'Patient dashboard' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Upcoming visits' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Switch context' }).click();
  await page.getByRole('option', { name: 'Doctor' }).click();
  await expect(page.getByRole('heading', { name: 'Doctor dashboard' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Balance' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Upcoming visits' })).toBeVisible();
});

test('emergency help remains reachable on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('http://127.0.0.1:3100/dev/design-system');
  await page.getByRole('button', { name: 'Emergency help' }).click();
  await expect(page.getByRole('dialog', { name: 'Emergency help' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('summary[aria-label="Navigation"]').click();
  await expect(page.getByRole('navigation', { name: 'Navigation' })).toBeVisible();
});
