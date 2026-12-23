// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { failedTestEntries, failedTestLines, firstErrorLine } from '../../scripts/ci/run-browser-configs.mjs';

const report = {
  suites: [
    {
      file: 'source-preparation.spec.ts',
      specs: [
        {
          title: 'source preparation prefers failed clearlogo (Canvas, normal motion)',
          tests: [
            {
              results: [
                {
                  status: 'failed',
                  errors: [
                    {
                      message:
                        'Error: expect(received).toHaveLength(expected)\n\n\u001b[31mExpected length: 2\u001b[39m\nReceived length: 1\n    at /work/tests/remote/source-preparation.spec.ts:120:26',
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          title: 'passing test',
          tests: [{ results: [{ status: 'passed', errors: [] }] }],
        },
      ],
      suites: [
        {
          file: 'nested.spec.ts',
          specs: [
            {
              title: 'nested timeout',
              tests: [{ results: [{ status: 'timedOut', errors: [{ message: 'Test timeout of 90000ms exceeded.' }] }] }],
            },
            {
              title: 'duplicate failure',
              tests: [
                { results: [{ status: 'failed', errors: [{ message: 'first' }] }] },
                { results: [{ status: 'failed', errors: [{ message: 'second' }] }] },
              ],
            },
          ],
        },
      ],
    },
  ],
};

describe('browser config failure log', () => {
  it('extracts the first meaningful error line without ANSI escapes', () => {
    expect(firstErrorLine('\u001b[31mError: expect(received).toBe(expected)\u001b[39m\n\nExpected length: 2\n')).toBe('Expected length: 2');
    expect(firstErrorLine('boom')).toBe('boom');
    expect(firstErrorLine('Error: only framing')).toBe('');
    expect(firstErrorLine('')).toBe('');
  });

  it('lists every failed test with its file, title and first error line', () => {
    expect(failedTestEntries(report)).toEqual([
      {
        file: 'source-preparation.spec.ts',
        title: 'source preparation prefers failed clearlogo (Canvas, normal motion)',
        message: 'Expected length: 2',
      },
      { file: 'nested.spec.ts', title: 'nested timeout', message: 'Test timeout of 90000ms exceeded.' },
      { file: 'nested.spec.ts', title: 'duplicate failure', message: 'first' },
    ]);
    expect(failedTestLines(report)).toEqual([
      'source-preparation.spec.ts :: source preparation prefers failed clearlogo (Canvas, normal motion) — Expected length: 2',
      'nested.spec.ts :: nested timeout — Test timeout of 90000ms exceeded.',
      'nested.spec.ts :: duplicate failure — first',
    ]);
  });

  it('handles reports without suites, files or error messages', () => {
    expect(failedTestEntries({})).toEqual([]);
    expect(failedTestLines({ suites: [{ specs: [{ title: 'unknown file', tests: [{ results: [{ status: 'interrupted' }] }] }] }] })).toEqual([
      'unknown :: unknown file',
    ]);
  });
});
