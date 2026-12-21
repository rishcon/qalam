import { expect, test, type Page } from '@playwright/test';

async function createBook(page: Page, title: string) {
  await page.goto('/');
  await page.getByRole('button', { name: /Создать книгу|Новая книга/ }).first().click();
  await page.getByLabel('Название книги').fill(title);
  await page.getByRole('button', { name: 'Создать книгу' }).last().click();
  await expect(page.locator('.q-prosemirror')).toBeVisible();
}

const editor = (page: Page) => page.locator('.q-prosemirror');

test('text survives an immediate reload', async ({ page }) => {
  await createBook(page, 'Проверка сохранения');
  await editor(page).click();
  await page.keyboard.type('Первая строка рукописи.');
  // Reload right away: the pagehide flush must persist the last keystrokes.
  await page.reload();
  await expect(editor(page)).toContainText('Первая строка рукописи.');
});

test('switching chapters keeps each chapter text separate', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Chapter list on mobile lives in a bottom sheet; covered on desktop');
  await createBook(page, 'Две главы');
  await editor(page).click();
  await page.keyboard.type('Текст первой главы');

  await page.getByRole('button', { name: 'Новая глава' }).click();
  await expect(page.getByLabel('Название главы')).toHaveValue('Глава 2');
  await editor(page).click();
  await page.keyboard.type('Текст второй главы');

  await page.getByRole('button', { name: 'Глава 1', exact: true }).click();
  await expect(editor(page)).toHaveText('Текст первой главы');
  // Undo right after switching must not bring back the other chapter.
  await editor(page).click();
  await page.keyboard.press('Control+z');
  await expect(editor(page)).not.toContainText('второй');

  await page.reload();
  // The last opened chapter is restored after reload.
  await expect(page.getByLabel('Название главы')).toHaveValue('Глава 1');
  await page.getByRole('button', { name: 'Глава 2', exact: true }).click();
  await expect(editor(page)).toHaveText('Текст второй главы');
});

test('find and replace changes only text', async ({ page }) => {
  await createBook(page, 'Поиск');
  await editor(page).click();
  await page.keyboard.type('strong маяк и ещё маяк');
  await page.getByRole('button', { name: 'Поиск по главе' }).click();
  await page.getByLabel('Найти в главе').fill('маяк');
  await expect(page.getByText('1 из 2')).toBeVisible();
  await page.getByLabel('Заменить на').fill('берег');
  await page.getByRole('button', { name: 'Заменить все' }).click();
  await expect(editor(page)).toHaveText('strong берег и ещё берег');
  await page.reload();
  await expect(editor(page)).toHaveText('strong берег и ещё берег');
});

test('library starts empty and offers a sample', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Здесь будут ваши книги')).toBeVisible();
  await page.getByRole('button', { name: 'Открыть пример книги' }).click();
  await expect(page.getByRole('button', { name: /Открыть книгу «За гранью тишины»/ })).toBeVisible();
});
