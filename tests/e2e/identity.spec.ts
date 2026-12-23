import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { addDemoRoleForEmail } from '../../apps/api/prisma/seed-helpers';

test.afterAll(() => {
  const codes = 'test-results/identity-otp.log';
  if (existsSync(codes)) unlinkSync(codes);
});

test('patient signs up and switches to a seeded nurse context', async ({ page }) => {
  const email = `${randomUUID()}@example.test`;
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/sign-in');
  await page.screenshot({ path: 'test-results/identity-sign-in-360.png', fullPage: true });
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Email or phone number').fill(email);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByLabel('One-time code')).toBeVisible();
  const code = readFileSync('test-results/identity-otp.log', 'utf8').trim().split('\n').at(-1)!;
  await page.getByLabel('One-time code').fill(code);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Patient' })).toBeVisible();
  await addDemoRoleForEmail(email, 'nurse');
  await page.reload();
  const switcher = page.getByRole('combobox', { name: 'Switch account context' });
  await expect(switcher).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(switcher).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByRole('option', { name: 'Nurse' })).toBeVisible();
  await page.keyboard.press('End');
  await expect(page.getByRole('option', { name: 'Nurse' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Nurse' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Navigation' }).last()).toBeHidden();
  await page.screenshot({ path: 'test-results/identity-dashboard-360.png', fullPage: true });
  await page.reload();
  await expect(switcher).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Navigation').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('link', { name: 'Bookings' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Records' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Discovery' })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/identity-nurse-360.png', fullPage: true });
  await page.goto('/workspace/platform_admin');
  await expect(page.getByText('Access restricted')).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  ).toEqual([]);
});
