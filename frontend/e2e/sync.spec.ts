import { expect, test, type Page } from './fixtures';

test.use({ syncEnabled: true });

const editor = (page: Page) => page.locator('.q-prosemirror');

async function createBook(page: Page, title: string) {
  await page.goto('/');
  await page.getByRole('button', { name: /Создать книгу|Новая книга/ }).first().click();
  await page.getByLabel('Название книги').fill(title);
  await page.getByRole('button', { name: 'Создать книгу' }).last().click();
  await expect(editor(page)).toBeVisible();
}

/** What the app does when it is brought back to the foreground. */
const bringToForeground = (page: Page) =>
  page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

test('a book written on one device opens on another, and edits come back', async ({ page, browser }, testInfo) => {
  const title = `Синхронизация ${testInfo.project.name} ${Date.now()}`;
  await createBook(page, title);
  await editor(page).click();
  await page.keyboard.type('Абзац, написанный на компьютере.');

  // A second device: separate browser storage, same account.
  const phoneContext = await browser.newContext({
    storageState: 'e2e/.auth/owner.json',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    serviceWorkers: 'block',
  });
  const phone = await phoneContext.newPage();
  await phone.goto('/');
  const openBook = phone.getByRole('button', { name: `Открыть книгу «${title}»` });
  await expect(async () => {
    await bringToForeground(phone);
    await expect(openBook).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 25_000 });
  await openBook.click();
  await expect(editor(phone)).toContainText('Абзац, написанный на компьютере.', { timeout: 15_000 });

  // Edit on the phone; the computer picks it up when it comes back to the foreground.
  await editor(phone).click();
  await phone.keyboard.press('End');
  await phone.keyboard.type(' Дописано на телефоне.');
  await expect(async () => {
    await bringToForeground(page);
    await expect(editor(page)).toContainText('Дописано на телефоне.', { timeout: 2_000 });
  }).toPass({ timeout: 25_000 });

  // And the text survives a reload on the computer.
  await page.reload();
  await expect(editor(page)).toContainText('Абзац, написанный на компьютере. Дописано на телефоне.');
  await phoneContext.close();
});
