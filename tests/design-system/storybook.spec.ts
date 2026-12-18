import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';

const index = JSON.parse(readFileSync('packages/ui/storybook-static/index.json', 'utf8')) as {
  entries: Record<string, { id: string; type: string }>;
};
const stories = Object.values(index.entries).filter((entry) => entry.type === 'story');

for (const story of stories) {
  test(story.id, async ({ page }) => {
    await page.goto(`/iframe.html?id=${story.id}&viewMode=story`);
    await expect
      .poll(() => page.locator('#storybook-root').evaluate((root) => root.childElementCount))
      .toBeGreaterThan(0);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      results.violations.filter(
        (violation) => violation.impact === 'serious' || violation.impact === 'critical'
      )
    ).toEqual([]);
  });
}

if (process.env.ODA_VISUAL_CONTAINER === '1') {
  for (const id of [
    'oda-products--timeline',
    'oda-products--money-values',
    'layouts--service-rail',
    'layouts--dashboard',
  ]) {
    test(`visual ${id}`, async ({ page }) => {
      await page.goto(`/iframe.html?id=${id}&viewMode=story`);
      await expect
        .poll(() => page.locator('#storybook-root').evaluate((root) => root.childElementCount))
        .toBeGreaterThan(0);
      await expect(page.locator('#storybook-root')).toHaveScreenshot(`${id}.png`, {
        animations: 'disabled',
      });
    });
  }
}
