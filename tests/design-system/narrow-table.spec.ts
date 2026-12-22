import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for (const state of ['ready', 'empty', 'loading', 'error', 'offline']) {
  test(`narrow table ${state} is accessible at 360px`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`/iframe.html?id=layouts--narrow-table-${state}&viewMode=story`);
    await expect(page.locator('#storybook-root')).not.toBeEmpty();
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(result.violations).toEqual([]);
    if (state === 'ready') {
      await expect(page.getByRole('list', { name: 'Transactions' })).toBeVisible();
      await expect(page.getByRole('list', { name: 'Transactions' }).getByText(/USD.*100.00/)).toBeVisible();
      const sort = page.getByRole('button', { name: 'Sort by Type' });
      await sort.focus();
      await page.keyboard.press('Enter');
      await expect(sort).toHaveAttribute('aria-pressed', 'true');
    }
  });
}
