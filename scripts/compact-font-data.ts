import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import type { Plugin } from 'vite';

type Pair = { first: number; second: number; amount: number };

// Kerning index zero is reserved for missing pairs.
export function compactAtlas(source: string): string {
  const data = JSON.parse(source);
  const pairs: Pair[] = data.kernings;
  if (!pairs?.length) return JSON.stringify(data);
  const columns = new Map<number, number>();
  const rows = new Map<number, number[]>();
  const amounts = new Map<number, number>();
  let previous: Pair | undefined;
  for (const pair of pairs) {
    const { first, second, amount } = pair;
    if (!Number.isInteger(first) || !Number.isInteger(second) || !Number.isFinite(amount) ||
        (previous && (first < previous.first || (first === previous.first && second <= previous.second)))) {
      return JSON.stringify(data);
    }
    previous = pair;
    if (!columns.has(first)) columns.set(first, columns.size);
    if (!rows.has(second)) rows.set(second, []);
    if (!amounts.has(amount)) amounts.set(amount, amounts.size + 1);
    rows.get(second)![columns.get(first)!] = amounts.get(amount)!;
  }
  // The renderer stores each row as Uint16. Skip packing sparse or oversized tables.
  if (amounts.size > 65535 || columns.size * rows.size > 8 * pairs.length) return JSON.stringify(data);
  delete data.kernings;
  data.tvKerning = {
    columns: [...columns.keys()],
    amounts: [0, ...amounts.keys()],
    rows: [...rows].sort(([a], [b]) => a - b).map(([id, row]) =>
      [id, Array.from({ length: columns.size }, (_, i) => row[i] ?? 0)]),
  };
  return JSON.stringify(data);
}

export function compactFontData(): Plugin {
  return {
    name: 'compact-tv-font-data',
    apply: 'build',
    enforce: 'pre',
    load(id) {
      if (!id.endsWith('.ssdf.json?url')) return;
      const path = id.slice(0, -4);
      this.addWatchFile(path);
      const ref = this.emitFile({ type: 'asset', name: basename(path), source: compactAtlas(readFileSync(path, 'utf8')) });
      return 'export default import.meta.ROLLUP_FILE_URL_' + ref + ';';
    },
  };
}
