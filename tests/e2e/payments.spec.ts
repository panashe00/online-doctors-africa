import { test, expect, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';

async function focus(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  for (let i = 0; i < 150; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('Control is not reachable by keyboard');
}
async function activate(page: Page, target: Locator) {
  await focus(page, target);
  await page.keyboard.press('Enter');
}
test.afterAll(() => {
  if (existsSync('test-results/identity-otp.log')) unlinkSync('test-results/identity-otp.log');
});

test('wallet top-up and confirmation use the payment sheet at 360px', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/sign-in');
  await focus(page, page.getByLabel('Email or phone number'));
  await page.keyboard.type('patient@demo.oda.test');
  await activate(page, page.getByRole('button', { name: 'Continue' }));
  await expect(page.getByLabel('One-time code')).toBeVisible();
  const code = readFileSync('test-results/identity-otp.log', 'utf8').trim().split('\n').at(-1)!;
  await focus(page, page.getByLabel('One-time code'));
  await page.keyboard.type(code);
  await activate(page, page.getByRole('button', { name: 'Continue' }));
  await expect(page.getByRole('heading', { name: 'Patient', exact: true })).toBeVisible();
  await activate(page, page.locator('summary[aria-label="Navigation"]'));
  await activate(page, page.getByRole('link', { name: 'Wallet', exact: true }).last());
  await activate(page, page.getByRole('button', { name: 'Top up wallet' }));
  const dialog = page.getByRole('dialog', { name: 'Wallet top-up' });
  await expect(dialog.getByRole('radio', { name: 'Simulated single-step payment' })).toBeVisible();
  await focus(page, dialog.getByLabel('Amount in minor units'));
  await page.keyboard.type('1250');
  await page.screenshot({ path: 'docs/screenshots/payment-top-up-360.png' });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await focus(page, dialog.getByRole('radio', { name: 'Simulated single-step payment' }));
  await page.keyboard.press('ArrowDown');
  await expect(dialog.getByRole('radio', { name: 'Simulated two-step payment' })).toBeChecked();
  await activate(page, dialog.getByRole('button', { name: 'Continue' }));
  await activate(page, dialog.getByRole('button', { name: 'Continue' }));
  await expect(dialog.getByText(/12.50/)).toBeVisible();
  await page.screenshot({ path: 'docs/screenshots/payment-review-360.png' });
  await activate(page, dialog.getByRole('button', { name: 'Pay now' }));
  await expect(dialog.getByText('Confirmation required')).toBeVisible();
  await activate(page, dialog.getByRole('button', { name: 'Confirm payment' }));
  await expect(dialog.getByText('Payment successful')).toBeVisible();
  await page.screenshot({ path: 'docs/screenshots/payment-success-360.png' });
  await activate(page, dialog.getByRole('button', { name: 'Done' }));
  await expect(dialog).toHaveCount(0);
});
