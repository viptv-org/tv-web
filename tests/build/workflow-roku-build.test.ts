// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function jobSection(workflow: string, job: string): string {
  const lines = workflow.split('\n');
  const start = lines.findIndex(line => new RegExp(`^  ${job}:\\s*$`).test(line));
  expect(start, `${job} job exists`).toBeGreaterThanOrEqual(0);
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^  [A-Za-z0-9_-]+:\s*$/.test(lines[index])) {
      end = index;
      break;
    }
  }
  return lines.slice(start, end).join('\n');
}

const buildWorkflow = readFileSync(resolve('.github/workflows/build.yml'), 'utf8');
const artifactWorkflow = readFileSync(resolve('.github/workflows/roku-artifact.yml'), 'utf8');
const checks = jobSection(buildWorkflow, 'checks');
const releaseBuild = /pnpm exec rk build --local --release --no-source-map --out-dir dist-roku/;

describe('Roku release build check', () => {
  it('builds the Roku package on pull requests with the release command and a step limit', () => {
    expect(checks).toMatch(releaseBuild);
    const step = checks.slice(checks.indexOf('Build Roku release package'));
    expect(step).toMatch(/working-directory:\s*roku/);
    expect(step).toMatch(/timeout-minutes:\s*10/);
    expect(step).toMatch(/NODE_OPTIONS:\s*--max-old-space-size=3072/);
  });

  it('matches the manual Roku artifact workflow command', () => {
    expect(artifactWorkflow).toMatch(releaseBuild);
  });

  it('restores the Roku pnpm store before installing the frozen lockfile', () => {
    const cacheIndex = checks.indexOf('Cache Roku pnpm store');
    const installIndex = checks.indexOf('pnpm install --frozen-lockfile');
    expect(cacheIndex).toBeGreaterThanOrEqual(0);
    expect(installIndex).toBeGreaterThan(cacheIndex);
    const cache = checks.slice(cacheIndex, installIndex);
    expect(cache).toMatch(/uses:\s*actions\/cache@v4/);
    expect(cache).toMatch(/path:\s*~\/\.local\/share\/pnpm\/store/);
    expect(cache).toMatch(/roku\/pnpm-lock\.yaml/);
  });
});
