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
async function enter(page: Page, target: Locator, value: string) {
  await focus(page, target);
  await page.keyboard.type(value);
}
async function signIn(page: Page, email: string) {
  await page.goto('/sign-in');
  await enter(page, page.getByLabel('Email or phone number'), email);
  await activate(page, page.getByRole('button', { name: 'Continue' }));
  await expect(page.getByLabel('One-time code')).toBeVisible();
  const code = readFileSync('test-results/identity-otp.log', 'utf8').trim().split('\n').at(-1)!;
  await enter(page, page.getByLabel('One-time code'), code);
  await activate(page, page.getByRole('button', { name: 'Continue' }));
  await expect(page.getByRole('heading', { name: 'Patient', exact: true })).toBeVisible();
}
async function navigate(page: Page, label: string) {
  await activate(page, page.locator('summary[aria-label="Navigation"]'));
  await activate(page, page.getByRole('link', { name: label, exact: true }).last());
}
async function switchRole(page: Page, label: string) {
  await focus(page, page.getByRole('combobox', { name: 'Switch account context' }));
  await page.keyboard.press('Space');
  await page.keyboard.type(label);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: label, exact: true })).toBeVisible();
}
test.afterAll(() => {
  if (existsSync('test-results/identity-otp.log')) unlinkSync('test-results/identity-otp.log');
});

test('wallet, earnings and audited adjustment work by keyboard at 360px', async ({ browser }) => {
  test.setTimeout(120000);
  const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const patient = await context.newPage();
  await signIn(patient, 'patient@demo.oda.test');
  const session = await patient.request.get('http://127.0.0.1:3000/api/auth/session');
  const { userId } = (await session.json()) as { userId: string };
  await navigate(patient, 'Wallet');
  await expect(patient.getByRole('heading', { name: 'Patient wallet' })).toBeVisible();
  await expect(patient.getByText('Transaction history').first()).toBeVisible();
  await expect(patient.getByText(/withdrawals are not available/i)).toBeVisible();
  await patient.screenshot({ path: 'docs/screenshots/ledger-wallet-360.png', fullPage: true });
  expect((await new AxeBuilder({ page: patient }).analyze()).violations).toEqual([]);
  await context.setOffline(true);
  await expect(patient.getByRole('main').getByText('You are offline')).toBeVisible();
  await expect(patient.getByText(/last updated/i)).toBeVisible();
  await expect(patient.getByText('Transaction history').first()).toBeVisible();
  await context.setOffline(false);

  const providerContext = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const provider = await providerContext.newPage();
  await signIn(provider, 'doctor_allied_health@demo.oda.test');
  await switchRole(provider, 'Doctor and allied health');
  await navigate(provider, 'Earnings');
  await expect(provider.getByRole('heading', { name: 'Provider earnings' })).toBeVisible();
  await expect(provider.getByText('Pending', { exact: true }).first()).toBeVisible();
  await provider.screenshot({ path: 'docs/screenshots/ledger-earnings-360.png', fullPage: true });

  const adminContext = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const admin = await adminContext.newPage();
  await signIn(admin, 'platform_admin@demo.oda.test');
  await switchRole(admin, 'Platform administrator');
  await navigate(admin, 'Ledger explorer');
  await expect(admin.getByRole('heading', { name: 'Ledger explorer' })).toBeVisible();
  await enter(admin, admin.getByLabel('Patient account ID'), userId);
  await enter(admin, admin.getByLabel('Amount in minor units'), '100');
  await enter(admin, admin.getByLabel('Reason'), 'Demo correction');
  await activate(admin, admin.getByRole('button', { name: 'Review adjustment' }));
  await expect(admin.getByRole('dialog')).toBeVisible();
  await activate(admin, admin.getByRole('button', { name: 'Reveal Patient account ID' }));
  await expect(admin.getByRole('dialog').getByText(new RegExp(userId))).toBeVisible();
  await expect(admin.getByRole('dialog').getByText(/credit patient account/i)).toBeVisible();
  expect((await new AxeBuilder({ page: admin }).analyze()).violations).toEqual([]);
  await admin.screenshot({ path: 'docs/screenshots/ledger-adjustment-360.png' });
  const response = admin.waitForResponse(
    (r) => r.url().endsWith('/ledger/adjustments') && r.status() === 201
  );
  await activate(admin, admin.getByRole('button', { name: 'Confirm adjustment' }));
  await response;
  await expect(admin.getByText('Adjustment recorded.')).toBeVisible();
  await activate(admin, admin.getByRole('button', { name: /^Inspect / }).first());
  await expect(admin.getByRole('heading', { name: 'Journal details' })).toBeVisible();
  await activate(admin, admin.getByRole('button', { name: 'Back to history' }));
  await expect(admin.getByRole('heading', { name: 'Transaction history' })).toBeVisible();
  await Promise.all([context.close(), providerContext.close(), adminContext.close()]);
});

test('entity administrators see their active entity earnings', async ({ browser }) => {
  test.setTimeout(120000);
  const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const page = await context.newPage();
  await signIn(page, 'entity_admin@demo.oda.test');
  await switchRole(page, 'Entity administrator');
  await navigate(page, 'Earnings');
  await expect(page.getByRole('heading', { name: 'Entity earnings' })).toBeVisible();
  await expect(page.getByText('Pending', { exact: true }).first()).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: 'docs/screenshots/ledger-entity-earnings-360.png',
    fullPage: true,
  });
  await context.close();
});
