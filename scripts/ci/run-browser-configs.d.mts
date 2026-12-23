export interface FailedTestEntry {
  readonly file: string;
  readonly title: string;
  readonly message: string;
}

export function firstErrorLine(message: string): string;
export function failedTestEntries(report: unknown): FailedTestEntry[];
export function failedTestLines(report: unknown): string[];
