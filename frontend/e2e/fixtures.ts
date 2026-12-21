import { test as base, expect } from '@playwright/test';

/**
 * All e2e tests share one backend. Sync is blocked by default so that books created by
 * one test do not show up in another; sync.spec.ts turns it on explicitly.
 */
export const test = base.extend<{ syncEnabled: boolean }>({
  syncEnabled: [false, { option: true }],
  page: async ({ page, syncEnabled }, provide) => {
    if (!syncEnabled) await page.route('**/api/sync/**', (route) => route.abort());
    await provide(page);
  },
});

export { expect };
export type { Page } from '@playwright/test';
