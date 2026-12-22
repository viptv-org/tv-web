import { expect, type Page } from '@playwright/test';

interface StartupDiagnostics {
  failures: string[];
}

const browsers = new WeakMap<Page, StartupDiagnostics>();

export function watchStartup(page: Page): void {
  if (browsers.has(page)) return;
  const diagnostics: StartupDiagnostics = { failures: [] };
  browsers.set(page, diagnostics);
  const record = (failure: string) => {
    if (diagnostics.failures.length < 32) diagnostics.failures.push(failure);
  };
  page.on('requestfailed', request =>
    record(`${request.method()} ${request.url()} ${request.failure()?.errorText ?? 'failed'}`),
  );
  page.on('response', response => {
    if (response.status() >= 400)
      record(`${response.status()} ${response.request().method()} ${response.url()}`);
  });
  page.on('pageerror', error => record(`pageerror ${error.message}`));
}

export async function expectTvReady(page: Page): Promise<void> {
  try {
    await expect(page.locator('html')).toHaveAttribute('data-tv-ready', 'true');
  } catch (error) {
    const startup = await page
      .evaluate(() => ({
        state: document.documentElement.dataset.tvStartup ?? 'unset',
        reason: document.documentElement.dataset.tvStartupReason ?? '',
      }))
      .catch(() => ({ state: 'unreadable', reason: '' }));
    const failures = [...new Set(browsers.get(page)?.failures ?? [])];
    throw new Error(
      [
        `TV startup ${startup.state}${startup.reason ? `: ${startup.reason}` : ''}`,
        failures.length ? `Failed requests:\n${failures.join('\n')}` : 'No failed requests recorded',
        (error as Error).message,
      ].join('\n'),
    );
  }
}
