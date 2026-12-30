// @vitest-environment node
import { deepStrictEqual } from 'node:assert';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { expect, it } from 'vitest';
import { compactAtlas, compactFontData } from '../../scripts/compact-font-data';
import { collectTvDistribution } from '../../scripts/remote-boundary';
import * as source from '../../node_modules/@solidtv/renderer/src/core/text/sdfFont';
import * as shipped from '../../node_modules/@solidtv/renderer/dist/src/core/text/sdfFont';

const dir = join(process.cwd(), 'src/tv-solid/sdf');

it('round-trips all TV glyphs and spacing, including absent pairs and both renderer builds', async () => {
  let bytes = 0, compactBytes = 0;
  for (const name of (await readdir(dir)).filter(file => file.endsWith('.ssdf.json'))) {
    const raw = await readFile(join(dir, name), 'utf8');
    const packed = compactAtlas(raw);
    bytes += Buffer.byteLength(raw);
    compactBytes += Buffer.byteLength(packed);
    const expected = source.parseSdfFont(name, JSON.parse(raw), undefined);
    for (const renderer of [source, shipped]) {
      const actual = renderer.parseSdfFont(name, JSON.parse(packed), undefined);
      deepStrictEqual(actual.metrics, expected.metrics);
      deepStrictEqual(actual.glyphs, expected.glyphs);
      // Compare the actual typed lookups used by line layout, before asking
      // for either of the lazily reconstructed inspection tables.
      for (const { id } of expected.data.chars) {
        const record = actual.pages[id >> 8][id & 255]!;
        const original = expected.pages[id >> 8][id & 255]!;
        expect(record.kernColumn).toBe(original.kernColumn);
        const row = record.kern;
        if (!row || !original.kern) expect(row).toBe(original.kern);
        else deepStrictEqual(Array.from(row, n => actual.kernAmounts[n]),
          Array.from(original.kern, n => expected.kernAmounts[n]));
      }
      if (renderer === shipped) deepStrictEqual(actual.kernings, expected.kernings);
      deepStrictEqual(actual.data, expected.data);
      deepStrictEqual(actual.kernings, expected.kernings);
    }
  }
  expect(bytes).toBeGreaterThan(0);
  expect(compactBytes).toBeLessThan(bytes / 3);
});

it('keeps repeated and unsorted pair semantics on the raw path', () => {
  for (const second of [8, 9]) {
    const data = { kernings: [{ first: 3, second: 9, amount: 3 }, { first: 3, second, amount: 2 }] };
    expect(JSON.parse(compactAtlas(JSON.stringify(data)))).toEqual(data);
  }
});

it('ships the hashed atlas referenced by the TV entry even with a relative base', async () => {
  const root = await mkdtemp(join(tmpdir(), 'tv-font-'));
  try {
    const entry = join(root, 'src/tv-solid/main.ts');
    await mkdir(join(root, 'src/tv-solid'), { recursive: true });
    await writeFile(entry, 'import url from "./font.ssdf.json?url"; window.atlas = url;');
    await writeFile(join(root, 'src/tv-solid/font.ssdf.json'), '{ "kernings": [] }');
    const result = await build({
      root, base: './', configFile: false, logLevel: 'silent',
      plugins: [compactFontData()],
      build: { write: false, rollupOptions: { input: entry } },
    });
    if (Array.isArray(result) || !('output' in result)) throw new Error('Expected one build');
    const files = Object.fromEntries(result.output.map(f => [f.fileName, f]));
    const distribution = collectTvDistribution(files, root, { html: [], base: './' });
    const asset = result.output.find(f => f.type === 'asset' && f.fileName.endsWith('.json'));
    if (asset?.type !== 'asset') throw new Error('Font metadata missing');
    expect(asset.source).toBe('{"kernings":[]}');
    expect(distribution.files).toContain(asset.fileName);
    const entryChunk = result.output.find(f => f.type === 'chunk' && f.isEntry);
    if (entryChunk?.type !== 'chunk') throw new Error('TV entry missing');
    expect(entryChunk.code).toContain(asset.fileName.split('/').pop());
    expect(entryChunk.code).toContain('import.meta.url');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
