import { expect, type Page } from '@playwright/test';

/** Up lands on the button under the timeline thumb, and Play precedes `data-tv-player-tools`. */
export async function focusPlayerTool(page: Page, id: string) {
  const state = page.locator('html');
  await page.keyboard.press('ArrowUp');
  await expect(state).toHaveAttribute('data-tv-player-timeline-focus', 'false');
  const tools = (await state.getAttribute('data-tv-player-tools'))!.split(',');
  expect(tools, `Player tools contain ${id}`).toContain(id);
  const live = (await state.getAttribute('data-tv-player-live')) === 'true';
  const target = tools.indexOf(id) + (live ? 0 : 1);
  const current = Number(await state.getAttribute('data-tv-source-choice'));
  const key = target > current ? 'ArrowRight' : 'ArrowLeft';
  for (let step = 0; step < Math.abs(target - current); step++) await page.keyboard.press(key);
  await expect(state).toHaveAttribute('data-tv-source-choice', String(target));
}

export async function enterGridFromCollection(page: Page, index = 0) {
  const state = page.locator('html');
  await expect(state).toHaveAttribute('data-tv-focus', /^collection:0:/);
  await page.keyboard.press('ArrowDown');
  await expect(state).toHaveAttribute('data-tv-focus', /^collection:0:/);
  await page.keyboard.press('ArrowDown');
  await expect(state).toHaveAttribute('data-tv-focus', new RegExp(`^content:${index}:`));
}

export async function focusSettingsRow(page: Page, row: number) {
  const state = page.locator('html');
  const focus = await state.getAttribute('data-tv-focus');
  expect(focus).toMatch(/^settings-content:\d+:/);
  const current = Number(focus!.split(':')[1]);
  const key = row > current ? 'ArrowDown' : 'ArrowUp';
  for (let step = 0; step < Math.abs(row - current); step++) await page.keyboard.press(key);
  await expect(state).toHaveAttribute('data-tv-focus', new RegExp(`^settings-content:${row}:`));
}

export async function focusNavigation(page: Page, id: string): Promise<number> {
  const state = page.locator('html');
  const ids = (await state.getAttribute('data-tv-navigation'))?.split(',') ?? [];
  const index = ids.indexOf(id);
  expect(index, `Available navigation contains ${id}`).toBeGreaterThanOrEqual(0);
  if (!(await state.getAttribute('data-tv-focus'))?.startsWith('nav:'))
    await page.keyboard.press('Escape');
  await expect(state).toHaveAttribute('data-tv-focus', /^nav:/);
  for (let i = 0; i < ids.length; i++) await page.keyboard.press('ArrowLeft');
  for (let i = 0; i < index; i++) await page.keyboard.press('ArrowRight');
  return index;
}

export async function openNavigation(page: Page, id: string): Promise<number> {
  const index = await focusNavigation(page, id);
  await page.keyboard.press('Enter');
  return index;
}
