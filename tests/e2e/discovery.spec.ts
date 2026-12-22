import { test, expect, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';

async function focus(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  for (let i = 0; i < 200; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('Control is not reachable by keyboard');
}
async function activate(page: Page, target: Locator) {
  await focus(page, target);
  await page.keyboard.press('Enter');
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
}
test.afterAll(() => {
  if (existsSync('test-results/identity-otp.log')) unlinkSync('test-results/identity-otp.log');
});

test('patient filters providers and opens a profile with the keyboard at 360px', async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 360, height: 800 });
  await login(page, 'patient@demo.oda.test');
  await expect(page.getByRole('heading', { name: 'Patient', exact: true })).toBeVisible();
  await activate(page, page.locator('summary[aria-label="Navigation"]'));
  await activate(page, page.getByRole('link', { name: 'Find a provider' }).last());
  await expect(page.getByRole('heading', { name: 'Find a provider' })).toBeVisible();
  await focus(page, page.getByLabel('Search providers'));
  await page.keyboard.type('cardiology');
  await focus(page, page.getByRole('checkbox', { name: 'Online now' }));
  await page.keyboard.press('Space');
  await activate(page, page.getByRole('button', { name: 'Apply filters' }));
  const link = page.getByRole('link', { name: /View profile/ }).first();
  await expect(link).toBeVisible();
  await focus(page, link);
  await page.screenshot({ path: 'docs/screenshots/discovery-search-360.png', fullPage: true });
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
    ).violations
  ).toEqual([]);
  await page.context().setOffline(true);
  await expect(page.getByText(/Showing information last loaded at/)).toBeVisible();
  await expect(link).toBeVisible();
  await page.context().setOffline(false);
  await activate(page, link);
  await expect(page).toHaveURL(/\/workspace\/patient\/discovery\/[0-9a-f-]+/);
  await expect(page.getByText('Cardiology', { exact: true })).toBeVisible();
  await expect(page.getByText('Verified', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'docs/screenshots/discovery-profile-360.png', fullPage: true });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('link', { name: 'Back to search' }).click();
  await expect(page.getByLabel('Search providers')).toHaveValue('cardiology');
  const online = page.getByRole('checkbox', { name: 'Online now' });
  await expect(online).toBeChecked();
  await online.click();
  const response = page.waitForResponse(
    (r) => r.url().includes('/discovery/providers?') && r.request().method() === 'GET'
  );
  await page.getByRole('button', { name: 'Apply filters' }).click();
  expect((await response).status()).toBe(200);
});

test('provider edits their own public profile at 360px', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 360, height: 800 });
  await login(page, 'doctor_allied_health@demo.oda.test');
  const switcher = page.getByRole('combobox', { name: 'Switch account context' });
  await focus(page, switcher);
  await page.keyboard.press('Space');
  const option = page.getByRole('option', { name: 'Doctor and allied health' });
  await expect(option).toBeVisible();
  await page.keyboard.press('End');
  await expect(option).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Doctor and allied health' })).toBeVisible();
  await activate(page, page.locator('summary[aria-label="Navigation"]'));
  await activate(page, page.getByRole('link', { name: 'Profile', exact: true }).last());
  await expect(page.getByLabel('Public display name')).toBeVisible();
  await page.screenshot({ path: 'docs/screenshots/discovery-editor-360.png', fullPage: true });
  const name = page.getByLabel('Public display name');
  const originalName = await name.inputValue();
  await name.fill(originalName + ' draft');
  await page.context().setOffline(true);
  await expect(name).toHaveValue(originalName + ' draft');
  await expect(page.getByRole('button', { name: 'Save profile' })).toBeDisabled();
  await page.context().setOffline(false);
  await name.fill(originalName);
  await activate(page, page.getByRole('button', { name: 'Save profile' }));
  await expect(page.getByText('Profile saved.')).toBeVisible();
});
