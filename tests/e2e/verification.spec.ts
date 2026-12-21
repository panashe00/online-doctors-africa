import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';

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
  await provider.getByRole('link', { name: 'Provider verification' }).click();
  await provider.getByRole('button', { name: 'Start verification' }).click();
  const type = provider.getByRole('combobox', { name: 'Provider type' });
  await type.focus();
  await provider.keyboard.press('Space');
  await provider.getByRole('option', { name: 'Physiotherapist' }).click();
  await provider.getByRole('button', { name: 'Continue' }).click();
  await provider.getByLabel('License number').fill('TEST-123');
  await provider.getByLabel('Years of experience').fill('3');
  await provider.getByLabel('Qualifications').fill('Training');
  await provider.getByLabel('Biography').fill('Practice biography');
  await provider.getByRole('checkbox', { name: 'Chat' }).click();
  await provider.screenshot({
    path: 'docs/screenshots/verification-wizard-360.png',
    fullPage: true,
  });
  await provider.getByRole('button', { name: 'Save and continue' }).click();
  for (const label of ['License or certification', 'Identity document']) {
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
  await provider.getByRole('button', { name: 'Submit for review' }).click();
  const submissionId = ((await (await submittedResponse).json()) as { id: string }).id;
  await expect(provider.getByText('Submitted', { exact: true }).first()).toBeVisible();

  const adminContext = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const admin = await adminContext.newPage();
  await signIn(admin, 'platform_admin@demo.oda.test');
  await admin.getByRole('combobox', { name: 'Switch account context' }).click();
  await admin.getByRole('option', { name: 'Platform administrator' }).click();
  await expect(
    admin.getByRole('heading', { name: 'Platform administrator', exact: true })
  ).toBeVisible();
  await admin.goto('/workspace/platform_admin/administration');
  await admin
    .getByRole('button', { name: new RegExp(submissionId.slice(0, 8)) })
    .first()
    .click();
  await expect(admin.getByRole('heading', { name: 'Review details' })).toBeVisible();
  await admin.getByRole('button', { name: 'View credentials' }).click();
  await admin.getByRole('button', { name: 'Reveal License number' }).click();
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
    await admin.getByRole('button', { name }).click();
    await response;
  }
  await admin.getByRole('radio', { name: 'Approve' }).focus();
  await admin.keyboard.press('Space');
  await admin.getByRole('button', { name: 'Submit decision' }).focus();
  await admin.keyboard.press('Enter');
  await expect(admin.getByRole('dialog', { name: 'Confirm review decision' })).toBeVisible();
  await admin.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(admin.getByText('Approved', { exact: true }).first()).toBeVisible();
  await provider.reload();
  await provider.getByRole('button', { name: 'Verification status' }).click();
  await expect(provider.getByText('Approved', { exact: true }).first()).toBeVisible();
  await provider.screenshot({
    path: 'docs/screenshots/verification-approved-360.png',
    fullPage: true,
  });
  await providerContext.close();
  await adminContext.close();
});
