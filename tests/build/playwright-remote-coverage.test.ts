// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const pullRequestConfigs = ['playback', 'auth-recovery', 'episode-cards', 'visual-refinement', 'polish'];

function specsIn(config: string): string[] {
  const source = readFileSync(resolve(`playwright.${config}.config.ts`), 'utf8');
  return [...source.matchAll(/["']([\w-]+\.spec\.ts)["']/g)].map(match => match[1]!);
}

const remoteSpecs = readdirSync(resolve('tests/remote')).filter(name => name.endsWith('.spec.ts')).sort();
const pullRequestSpecs = new Set(pullRequestConfigs.flatMap(specsIn));
const completeSpecs = new Set(specsIn('complete'));
const allConfigured = new Set([...pullRequestSpecs, ...completeSpecs]);

it('every remote browser spec belongs to a PR check or the complete remote suite', () => {
  expect(remoteSpecs.filter(spec => !allConfigured.has(spec))).toEqual([]);
});

it('the complete remote suite lists every remote browser spec', () => {
  expect(remoteSpecs.filter(spec => !completeSpecs.has(spec))).toEqual([]);
});

it('browser configs do not name specs that do not exist', () => {
  expect([...allConfigured].filter(spec => !remoteSpecs.includes(spec))).toEqual([]);
});
