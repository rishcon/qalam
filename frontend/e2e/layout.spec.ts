import { expect, test } from '@playwright/test';

const sizes = [
  [390, 844],
  [768, 1024],
  [1440, 900],
  [1920, 1080],
] as const;

for (const [width, height] of sizes) {
  for (const theme of ['light', 'dark'] as const) {
    test(`library and editor render at ${width}x${height} (${theme})`, async ({ page }, info) => {
      test.skip(info.project.name !== 'desktop', 'viewport set explicitly');
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme: theme });
      await page.goto('/');
      await page.getByRole('button', { name: 'Открыть пример книги' }).click();
      await page.getByRole('button', { name: /Открыть книгу/ }).first().click();
      await expect(page.locator('.q-prosemirror')).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `test-results/shots/${width}x${height}-${theme}.png` });
    });
  }
}
