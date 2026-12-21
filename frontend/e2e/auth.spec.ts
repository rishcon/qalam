import { expect, test } from '@playwright/test';
import { E2E_PASSWORD, E2E_USERNAME } from './credentials';

test('login screen guards the app, rejects a wrong password and signs out', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Qalam' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Библиотека' })).toHaveCount(0);

  await page.getByLabel('Логин').fill(E2E_USERNAME);
  await page.getByLabel('Пароль').fill('definitely wrong');
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByRole('alert')).toHaveText('Неверный логин или пароль.');

  await page.getByLabel('Пароль').fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByRole('heading', { name: 'Библиотека' })).toBeVisible();

  // The session survives a reload.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Библиотека' })).toBeVisible();

  await page.getByRole('button', { name: 'Настройки приложения' }).click();
  await expect(page.getByText(E2E_USERNAME, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Активные сессии' }).click();
  await expect(page.getByText('Это устройство')).toBeVisible();
  await page.getByRole('button', { name: 'Выйти' }).click();
  await expect(page.getByRole('heading', { name: 'Qalam' })).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Логин')).toBeVisible();
});
