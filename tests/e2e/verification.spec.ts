import { test, expect, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';

async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  for (let count = 0; count < 80; count++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('Control was not reachable using Tab');
}

async function activate(page: Page, target: Locator) {
  await tabTo(page, target);
  await page.keyboard.press('Enter');
}

async function enterText(page: Page, target: Locator, value: string) {
  await tabTo(page, target);
  await page.keyboard.type(value);
}

async function signIn(page: Page, email: string, signup = false) {
  await page.goto('/sign-in');
  if (signup) await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Email or phone number').fill(email);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByLabel('One-time code')).toBeVisible();
  const code = readFileSync('test-results/identity-otp.log', 'utf8').trim().split('\n').at(-1)!;
  await page.getByLabel('One-time code').fill(code);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Patient', exact: true })).toBeVisible();
}

test.afterAll(() => {
  if (existsSync('test-results/identity-otp.log')) unlinkSync('test-results/identity-otp.log');
});

test('provider submits credentials, admin approves, and provider sees approval', async ({
  browser,
}) => {
  const providerContext = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const provider = await providerContext.newPage();
  await signIn(provider, randomUUID() + '@example.test', true);
  await provider.goto('/workspace/patient/profile');
  await expect(provider.getByRole('button', { name: 'Start verification' })).toHaveCount(0);
  await activate(provider, provider.getByRole('link', { name: 'Provider verification' }).last());
  await activate(provider, provider.getByRole('button', { name: 'Start verification' }));
  const type = provider.getByRole('combobox', { name: 'Provider type' });
  await tabTo(provider, type);
  await provider.keyboard.press('Space');
  const options = provider.getByRole('option');
  const labels = await options.allTextContents();
  const index = labels.findIndex((label) => label.trim() === 'Physiotherapist');
  expect(index).toBeGreaterThanOrEqual(0);
  await provider.keyboard.press('Home');
  await expect(options.nth(0)).toBeFocused();
  for (let i = 1; i <= index; i++) {
    await provider.keyboard.press('ArrowDown');
    await expect(options.nth(i)).toBeFocused();
  }
  await provider.keyboard.press('Enter');
  await expect(type).toHaveText('Physiotherapist');
  await activate(provider, provider.getByRole('button', { name: 'Continue' }));
  await enterText(provider, provider.getByLabel('License number'), 'TEST-123');
  await enterText(provider, provider.getByLabel('Years of experience'), '3');
  await enterText(provider, provider.getByLabel('Qualifications'), 'Training');
  await enterText(provider, provider.getByLabel('Biography'), 'Practice biography');
  await tabTo(provider, provider.getByRole('checkbox', { name: 'Chat' }));
  await provider.keyboard.press('Space');
  await provider.screenshot({
    path: 'docs/screenshots/verification-wizard-360.png',
    fullPage: true,
  });
  await activate(provider, provider.getByRole('button', { name: 'Save and continue' }));
  for (const label of ['License or certification', 'Identity document']) {
    await tabTo(provider, provider.getByLabel(label, { exact: true }));
    await provider.getByLabel(label, { exact: true }).setInputFiles({
      name: 'credential.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 test credential'),
    });
    await expect(provider.getByText('Uploaded', { exact: true })).toHaveCount(
      label === 'Identity document' ? 2 : 1
    );
  }
  const submittedResponse = provider.waitForResponse(
    (r) => r.url().endsWith('/submit') && r.status() === 201
  );
  await activate(provider, provider.getByRole('button', { name: 'Submit for review' }));
  const submissionId = ((await (await submittedResponse).json()) as { id: string }).id;
  await expect(provider.getByText('Submitted', { exact: true }).first()).toBeVisible();

  const adminContext = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const admin = await adminContext.newPage();
  await signIn(admin, 'platform_admin@demo.oda.test');
  await tabTo(admin, admin.getByRole('combobox', { name: 'Switch account context' }));
  await admin.keyboard.press('Space');
  await admin.keyboard.type('Platform administrator');
  await admin.keyboard.press('Enter');
  await expect(
    admin.getByRole('heading', { name: 'Platform administrator', exact: true })
  ).toBeVisible();
  await admin.goto('/workspace/platform_admin/administration');
  await activate(
    admin,
    admin.getByRole('button', { name: new RegExp(submissionId.slice(0, 8)) }).first()
  );
  await expect(admin.getByRole('heading', { name: 'Review details' })).toBeVisible();
  await activate(admin, admin.getByRole('button', { name: 'View credentials' }));
  await activate(admin, admin.getByRole('button', { name: 'Reveal License number' }));
  await expect(admin.getByText('TEST-123', { exact: true })).toBeVisible();
  await admin.screenshot({ path: 'docs/screenshots/verification-review-360.png', fullPage: true });
  const scan = await new AxeBuilder({ page: admin })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(scan.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual(
    []
  );
  for (const name of [
    'Open document · License or certification',
    'Open document · Identity document',
  ]) {
    const response = admin.waitForResponse(
      (r) => r.url().includes('/documents/') && r.request().method() === 'GET' && r.status() === 200
    );
    await activate(admin, admin.getByRole('button', { name }));
    await response;
  }
  await tabTo(admin, admin.getByRole('radio', { name: 'Approve' }));
  await admin.keyboard.press('Space');
  await tabTo(admin, admin.getByRole('button', { name: 'Submit decision' }));
  await admin.keyboard.press('Enter');
  await expect(admin.getByRole('dialog', { name: 'Confirm review decision' })).toBeVisible();
  await activate(admin, admin.getByRole('dialog').getByRole('button', { name: 'Approve' }));
  await expect(admin.getByText('Approved', { exact: true }).first()).toBeVisible();
  await provider.reload();
  await activate(provider, provider.getByRole('button', { name: 'Verification status' }));
  await expect(provider.getByText('Approved', { exact: true }).first()).toBeVisible();
  await provider.screenshot({
    path: 'docs/screenshots/verification-approved-360.png',
    fullPage: true,
  });
  await providerContext.close();
  await adminContext.close();
});
