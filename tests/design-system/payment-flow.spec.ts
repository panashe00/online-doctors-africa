import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for (const state of [
  'choose',
  'details',
  'review',
  'processing',
  'confirm',
  'pending',
  'success',
  'failure',
  'loading',
  'empty',
  'error',
  'offline',
]) {
  test(`payment flow ${state} is accessible at 360px`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`/iframe.html?id=payment-flow--${state}&viewMode=story`);
    await expect(page.locator('#storybook-root')).not.toBeEmpty();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    if (state === 'choose') {
      const method = page.getByRole('radio', { name: 'Two steps' });
      await method.focus();
      await page.keyboard.press('Space');
      await expect(method).toBeChecked();
    }
  });
}
