// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const configs = ['playback', 'auth-recovery', 'episode-cards', 'visual-refinement', 'polish'];

const specs = configs.flatMap(config => {
  const source = readFileSync(resolve(`playwright.${config}.config.ts`), 'utf8');
  return [...source.matchAll(/["']([\w-]+\.spec\.ts)["']/g)].map(match => match[1]!);
});

it('every pull-request browser spec waits for startup through the diagnostic helper', () => {
  expect(specs.length).toBeGreaterThanOrEqual(11);
  for (const spec of specs) {
    const source = readFileSync(resolve('tests/remote', spec), 'utf8');
    expect(source, `${spec} waits for startup through expectTvReady`).toContain('expectTvReady(page)');
    expect(source, `${spec} waits without a bare data-tv-ready assertion`).not.toMatch(
      /toHaveAttribute\(\s*["']data-tv-ready["']/,
    );
  }
});
