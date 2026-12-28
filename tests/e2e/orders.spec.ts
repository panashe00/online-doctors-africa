import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';

test('patient marketplace and orders are usable at 360px', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/sign-in');
  await page.getByLabel('Email or phone number').fill('patient@demo.oda.test');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByLabel('One-time code')).toBeVisible();
  const code = readFileSync('test-results/identity-otp.log', 'utf8').trim().split('\n').at(-1)!;
  await page.getByLabel('One-time code').fill(code);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Patient', exact: true })).toBeVisible();
  await page.goto('/workspace/patient/orders');
  await expect(page.getByRole('heading', { name: 'Marketplace and orders' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cart' })).toBeVisible();
  const addToCart = page.getByRole('button', { name: 'Add to cart' }).first();
  await expect(addToCart).toBeVisible();
  await page.screenshot({ path: 'docs/screenshots/orders-marketplace-360.png', fullPage: false });
  {
    for (let index = 0; index < 180; index++) {
      if (await addToCart.evaluate((element) => element === document.activeElement)) break;
      await page.keyboard.press('Tab');
    }
    await expect(addToCart).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Total', { exact: true })).toBeVisible();
    await page.getByRole('heading', { name: 'Cart' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'docs/screenshots/orders-cart-360.png', fullPage: false });
  }
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
    ).violations
  ).toEqual([]);
  await page.context().setOffline(true);
  await expect(page.getByRole('heading', { name: 'Marketplace and orders' })).toBeVisible();
  await page.context().setOffline(false);
});
