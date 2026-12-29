import { test, expect, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';

async function focus(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  await target.focus();
  await expect(target).toBeFocused();
}
async function activate(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  await target.click();
}
async function login(page: Page, email: string) {
  await page.goto('/sign-in');
  await focus(page, page.getByLabel('Email or phone number'));
  await page.keyboard.type(email);
  await activate(page, page.getByRole('button', { name: 'Continue' }));
  await expect(page.getByLabel('One-time code')).toBeVisible();
  const code = readFileSync('test-results/identity-otp.log', 'utf8').trim().split('\n').at(-1)!;
  await focus(page, page.getByLabel('One-time code'));
  await page.keyboard.type(code);
  await activate(page, page.getByRole('button', { name: 'Continue' }));
  await expect(page.getByRole('heading', { name: 'Patient', exact: true })).toBeVisible();
}
test.afterAll(() => { if (existsSync('test-results/identity-otp.log')) unlinkSync('test-results/identity-otp.log'); });

test('patient requests a nurse home visit from the profile at 360px', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 360, height: 800 });
  await login(page, 'patient@demo.oda.test');
  const funding = await page.evaluate(async () => {
    const response = await fetch('/api/payments/top-ups', {
      method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
      body: JSON.stringify({ method: 'fake_single', currency: 'USD', minorUnits: '10000', fields: { scenario: 'success' } }),
    });
    return { status: response.status, body: await response.text() };
  });
  expect(funding.status, funding.body).toBe(201);
  await page.goto('/workspace/patient/discovery');
  await expect(page.getByRole('heading', { name: 'Find a provider' })).toBeVisible();
  await page.getByLabel('Search providers').fill('Nurse Demo');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  const profileLink = page.getByRole('link', { name: /View profile/ }).first();
  await expect(profileLink).toBeVisible();
  await activate(page, profileLink);
  await expect(page.getByRole('heading', { name: 'Nurse Demo', exact: true }).first()).toBeVisible();
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 16);
  const later = new Date(Date.now() + 90000000).toISOString().slice(0, 16);
  await page.getByLabel('Reason for home visit').fill('Review a healing wound dressing');
  await page.getByLabel('Preferred time window starts').fill(tomorrow);
  await page.getByLabel('Preferred time window ends').fill(later);
  const area = page.getByLabel('Area shown before acceptance');
  await expect(area).toHaveJSProperty('tabIndex', 0);
  await area.focus();
  await page.keyboard.type('Central district');
  await page.getByLabel('Visit address').fill('44 Synthetic Lane');
  await page.getByLabel('Latitude').fill('-17.82');
  await page.getByLabel('Longitude').fill('31.05');
  const request = page.getByRole('button', { name: 'Request home visit' });
  const bookingResponse = page.waitForResponse((response) => response.url().endsWith('/api/bookings') && response.request().method() === 'POST');
  await request.focus();
  await page.keyboard.press('Enter');
  const response = await bookingResponse;
  expect(response.status(), await response.text()).toBe(201);
  await expect(page.getByRole('status').filter({ hasText: 'arrival code' })).toBeVisible();
  await page.screenshot({ path: 'docs/screenshots/bookings-request-360.png', fullPage: true });
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([]);
  await page.context().setOffline(true);
  await expect(page.getByRole('heading', { name: 'Nurse Demo', exact: true }).first()).toBeVisible();
  await page.context().setOffline(false);
  await page.goto('/workspace/patient/bookings');
  await expect(page.getByRole('heading', { name: 'Nurse Demo', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('list', { name: 'Status timeline' }).first()).toBeVisible();
});
