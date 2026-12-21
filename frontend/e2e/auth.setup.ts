import { expect, test as setup } from '@playwright/test';
import { E2E_PASSWORD, E2E_USERNAME } from './credentials';

setup('sign in as owner', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Логин').fill(E2E_USERNAME);
  await page.getByLabel('Пароль').fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByRole('heading', { name: 'Библиотека' })).toBeVisible();
  await page.context().storageState({ path: 'e2e/.auth/owner.json' });
});
