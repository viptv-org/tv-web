import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Rollup } from 'vite';
import { collectTvDistribution } from '../../scripts/remote-boundary';
import { AVATAR_CATALOG_VERSION, AVATAR_WORLDS } from '../../src/tv-solid/remote/setup/avatar-catalog.generated';

const repo = join(__dirname, '../..');
const catalog = JSON.parse(
  readFileSync(join(repo, 'design-contract/assets/roku/roku/data/avatar-catalog.json'), 'utf8'),
) as { version: number; worlds: { id?: string; style?: string; avatars?: unknown[] }[] };
const images = AVATAR_WORLDS.flatMap(world => world.images);
const isPublicFile = (path: string) => {
  const file = join(repo, 'public', path);
  return existsSync(file) && statSync(file).isFile();
};

describe('avatar catalog', () => {
  it('is generated from the pinned design catalog', () => {
    expect(AVATAR_CATALOG_VERSION).toBe(catalog.version);
    expect(AVATAR_WORLDS).toHaveLength(16);
    expect(images).toHaveLength(624);
    expect(() => execFileSync('node', ['scripts/build-avatar-catalog.mjs', 'check'], { cwd: repo })).not.toThrow();
  });

  it('names a public image for every avatar', () => {
    expect(images.filter(path => !isPublicFile(path))).toEqual([]);
  });

  it('bundles every catalog image in the Roku package matching public', () => {
    const mismatched = images.filter((path) => {
      const rokuFile = join(repo, 'roku/pkg', path);
      return !existsSync(rokuFile) || !readFileSync(join(repo, 'public', path)).equals(readFileSync(rokuFile));
    });
    expect(mismatched).toEqual([]);
  });

  it('ships every catalog image in the TV package', () => {
    const source = readFileSync(join(repo, 'src/tv-solid/remote/setup/avatar-catalog.generated.ts'), 'utf8');
    const tv = '/repo/src/tv-solid/main.ts';
    const bundle = {
      'main.js': {
        type: 'chunk',
        fileName: 'main.js',
        code: source,
        imports: [],
        dynamicImports: [],
        modules: { [tv]: { renderedLength: source.length } },
        viteMetadata: { importedAssets: new Set(), importedCss: new Set() },
      },
    } as unknown as Rollup.OutputBundle;
    const { files } = collectTvDistribution(bundle, '/repo', { base: '/tv/', html: ['solid.html'], isPublicFile });
    expect(images.filter(path => !files.includes(path))).toEqual([]);
  });
});
