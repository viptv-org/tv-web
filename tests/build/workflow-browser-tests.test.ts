// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const workflowDir = resolve('.github/workflows');
const workflows = readdirSync(workflowDir)
  .filter(name => /\.ya?ml$/.test(name))
  .map(name => ({ name, source: readFileSync(resolve(workflowDir, name), 'utf8') }));

function stepsOf(source: string): string[] {
  const lines = source.split('\n');
  const steps: string[] = [];
  let stepsIndent: number | null = null;
  let itemIndent: number | null = null;
  let current: string[] | null = null;
  const flush = () => {
    if (current) steps.push(current.join('\n'));
    current = null;
  };
  for (const line of lines) {
    const blank = line.trim() === '';
    if (!blank) {
      const indent = /^\s*/.exec(line)![0].length;
      const stepsKey = /^(\s*)steps:\s*$/.exec(line);
      if (stepsKey && (stepsIndent === null || indent <= stepsIndent)) {
        flush();
        stepsIndent = stepsKey[1].length;
        itemIndent = null;
        continue;
      }
      if (stepsIndent !== null) {
        if (indent <= stepsIndent) {
          flush();
          stepsIndent = null;
          itemIndent = null;
          continue;
        }
        if (itemIndent === null) {
          const item = /^(\s*)- /.exec(line);
          if (!item) continue;
          itemIndent = item[1].length;
          current = [line];
          continue;
        }
        if (indent === itemIndent && line.trimStart().startsWith('- ')) {
          flush();
          current = [line];
        } else if (current) {
          current.push(line);
        }
      }
      continue;
    }
    if (current) current.push(line);
  }
  flush();
  return steps;
}

const stepHas = (step: string, pattern: RegExp) => pattern.test(step);
const timeoutOf = (step: string) => {
  const match = /^\s*timeout-minutes:\s*(\d+)\s*$/m.exec(step);
  return match ? Number(match[1]) : null;
};
const browserWorkflows = workflows
  .map(workflow => ({ ...workflow, steps: stepsOf(workflow.source) }))
  .filter(workflow => workflow.steps.some(step => stepHas(step, /playwright test|run-browser-configs\.mjs/)));

describe('browser workflow steps', () => {
  it('runs every browser suite through the fixture-aware runner', () => {
    expect(browserWorkflows.length).toBeGreaterThan(0);
    for (const workflow of browserWorkflows) {
      for (const step of workflow.steps) {
        if (stepHas(step, /playwright test/)) {
          expect(step, `${workflow.name} invokes playwright directly`).toContain('run-browser-configs.mjs');
        }
      }
      for (const step of workflow.steps.filter(candidate => stepHas(candidate, /run-browser-configs\.mjs/))) {
        expect(timeoutOf(step), `${workflow.name} browser test step has its own limit`).not.toBeNull();
      }
    }
  });

  it('gives the focused pull-request browser step its own 15-minute limit separate from the install', () => {
    const focused = browserWorkflows
      .flatMap(workflow => workflow.steps)
      .find(step => /run-browser-configs\.mjs.*playback auth-recovery episode-cards visual-refinement polish/.test(step));
    expect(focused).toBeDefined();
    expect(timeoutOf(focused!)).toBe(15);
  });

  it('installs the browser in a separate step with its own limit before the tests', () => {
    for (const workflow of browserWorkflows) {
      const installIndexes = workflow.steps
        .map((step, index) => ({ step, index }))
        .filter(({ step }) => stepHas(step, /uses:\s*\.\/\.github\/actions\/install-browser/));
      expect(installIndexes.length, `${workflow.name} installs the browser through the shared action`).toBeGreaterThan(0);
      for (const { step } of installIndexes) {
        expect(timeoutOf(step), `${workflow.name} browser install step has its own limit`).not.toBeNull();
      }
      const testIndex = workflow.steps.findIndex(step => stepHas(step, /run-browser-configs\.mjs/));
      const firstInstall = installIndexes[0]!.index;
      expect(firstInstall, `${workflow.name} installs the browser before the first test step`).toBeLessThan(testIndex);
      for (const step of workflow.steps) {
        expect(step, `${workflow.name} does not install Playwright browsers inside another step`).not.toMatch(
          /playwright install/,
        );
      }
    }
  });

  it('never installs Playwright browsers inside a workflow step', () => {
    for (const workflow of workflows) {
      for (const step of stepsOf(workflow.source)) {
        expect(step, `${workflow.name} installs browsers only through the shared action`).not.toMatch(/playwright install/);
      }
    }
  });

  it('caches the browser on the pinned Playwright version and retries the install', () => {
    const action = readFileSync(resolve('.github/actions/install-browser/action.yml'), 'utf8');
    const install = readFileSync(resolve('.github/actions/install-browser/install.sh'), 'utf8');
    expect(action).toContain('actions/cache');
    expect(action).toContain('~/.cache/ms-playwright');
    expect(action).toContain("packages['node_modules/playwright-core'].version");
    expect(action).toMatch(/key:.*steps\.playwright\.outputs\.version/);
    expect(action).toMatch(/run: bash \"\$\{\{ github\.action_path \}\}\/install\.sh\"/);
    expect(install).toContain('playwright install --with-deps');
    expect(install).toContain('Playwright $browser install attempt 1 failed');
    expect(install).toContain('Playwright $browser install attempt 2 failed');
    expect(install).toContain('kill -TERM -- \"-$pgid\"');
    expect(install).toContain('kill -KILL -- \"-$pgid\"');
    expect(install).toContain('dpkg --configure -a');
    expect(install).toContain('DPkg::Lock::Timeout');
  });

  it('reports a dead fixture server instead of connection failures', () => {
    const runner = readFileSync(resolve('scripts/ci/run-browser-configs.mjs'), 'utf8');
    expect(runner).toContain('Fixture server exited before it became ready');
    expect(runner).toContain('Fixture server did not become ready');
    expect(runner).toContain('Fixture server exited');
    expect(runner).toContain('stopped the browser tests instead of reporting connection failures');
  });
});
