import { cp, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { verifyTvPackage } from './tv-package-check.mjs';
import { stageTvLauncher } from './tv-launcher.mjs';
import { stageTizenApplication, stageWebosApplication, tizenSigningInstructions } from './tv-application.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const unsignedFlag = args.includes('--unsigned') || process.env.VIPTV_TIZEN_UNSIGNED === '1';
const rawTarget = args.find(arg => !arg.startsWith('--')) ?? 'hosting';
if (!['hosting', 'webos', 'tizen', 'tizen-unsigned', 'tizen-hosted'].includes(rawTarget)) {
  throw Error('Use hosting, webos, tizen, tizen-unsigned, or tizen-hosted');
}
const unsignedTizen = rawTarget === 'tizen-unsigned' || (rawTarget === 'tizen' && unsignedFlag && !process.env.TIZEN_PROFILE);
const target = rawTarget;
const version = JSON.parse(await readFile(join(root, 'package.json'))).version;
const revision = run('git', ['rev-parse', 'HEAD']).trim();
const shortSha = revision.slice(0, 8);
const output = join(root, 'artifacts', target);
const stage = await mkdtemp(join(tmpdir(), 'viptv-package-'));
let bundleStage;
await mkdir(output, { recursive: true });
for (const existing of await readdir(output)) {
  if (/\.(zip|ipk|wgt)$/.test(existing) || existing === 'SHA256SUMS' || existing === 'build.json') {
    await rm(join(output, existing), { force: true });
  }
}

try {
  let hosted = false;
  let signed;
  let serverConfigurable;

  if (target === 'hosting') {
    // The hosting ZIP carries the TV entry's reachable set only (`tv-assets.json`).
    const manifest = JSON.parse(await readFile(join(root, 'artifacts', 'tv-assets.json'), 'utf8'));
    for (const file of manifest.files) {
      const destination = join(stage, file);
      await mkdir(dirname(destination), { recursive: true });
      await cp(join(root, 'dist', file), destination);
    }
    const report = await verifyTvPackage(stage, manifest);
    if (report.problems.length) throw Error(`TV package is incomplete:\n${report.problems.join('\n')}`);
    const bytes = (await Promise.all(report.files.map(async file => (await stat(join(stage, file))).size))).reduce((total, size) => total + size, 0);
    console.log(`TV package: ${report.files.length} files, ${(bytes / 1024 / 1024).toFixed(2)} MiB; ${report.allowed.length} references resolve only into declared non-TV branches.`);
    await writeFile(join(stage, 'HOSTING.txt'), `VIPTV ${revision}\nServe at the existing HTTPS API origin under /tv/.\nHosted TV launchers require this matching bundle. Local Samsung packages contain their own TV closure.\nPreserve Host/Origin rewrites on watch.syek.tech.\n`);
    const archive = join(output, `viptv-tv-hosting-${version}-${shortSha}.zip`);
    await rm(archive, { force: true });
    run('zip', ['-q', '-r', archive, '.'], stage);
  } else if (target === 'webos') {
    const hostedUrl = process.env.VIPTV_WEBOS_HOSTED_URL;
    if (hostedUrl) {
      hosted = true;
      serverConfigurable = false;
      await stageTvLauncher({ root, stage, target: 'webos', version, hostedUrl });
    } else {
      const apiOrigin = process.env.VIPTV_WEBOS_API_ORIGIN || undefined;
      hosted = false;
      serverConfigurable = !apiOrigin;
      const manifest = JSON.parse(await readFile(join(root, 'artifacts', 'tv-assets.json'), 'utf8'));
      const report = await stageWebosApplication({ root, dist: join(root, 'dist'), manifest, stage, version, apiOrigin });
      console.log(`webOS standalone package: ${report.files.length} files${apiOrigin ? ` (${apiOrigin})` : ' (server-configurable)'}.`);
    }
    run('ares-package', [stage, '--outdir', output, '--no-minify']);
  } else if (unsignedTizen) {
    const apiOrigin = process.env.VIPTV_TIZEN_API_ORIGIN || undefined;
    hosted = false;
    signed = false;
    serverConfigurable = !apiOrigin;
    const manifest = JSON.parse(await readFile(join(root, 'artifacts', 'tv-assets.json'), 'utf8'));
    const report = await stageTizenApplication({ root, dist: join(root, 'dist'), manifest, stage, version, apiOrigin });
    console.log(`Tizen unsigned package: ${report.files.length} files${apiOrigin ? ` (${apiOrigin})` : ' (server-configurable)'}.`);
    const wgtPath = join(output, `viptv-tizen-unsigned-${version}-${shortSha}.wgt`);
    await rm(wgtPath, { force: true });
    run('zip', ['-q', '-r', wgtPath, '.'], stage);
    const entries = run('unzip', ['-Z1', wgtPath]).split(/\r?\n/).filter(Boolean);
    for (const required of ['config.xml', 'index.html', 'icon.png']) {
      if (!entries.includes(required)) throw Error(`Unsigned Tizen WGT is missing ${required}`);
    }
    bundleStage = await mkdtemp(join(tmpdir(), 'viptv-tizen-bundle-'));
    await cp(stage, bundleStage, { recursive: true });
    await writeFile(join(bundleStage, 'SIGNING.txt'), tizenSigningInstructions({ version, revision }));
    const bundlePath = join(output, `viptv-tizen-bundle-${version}-${shortSha}.zip`);
    await rm(bundlePath, { force: true });
    run('zip', ['-q', '-r', bundlePath, '.'], bundleStage);
  } else {
    if (!process.env.TIZEN_PROFILE) throw Error('TIZEN_PROFILE is required for signed Tizen packages; use tizen-unsigned or --unsigned for an unsigned package');
    signed = true;
    if (target === 'tizen') {
      const apiOrigin = process.env.VIPTV_TIZEN_API_ORIGIN || undefined;
      hosted = false;
      serverConfigurable = !apiOrigin;
      const manifest = JSON.parse(await readFile(join(root, 'artifacts', 'tv-assets.json'), 'utf8'));
      await stageTizenApplication({ root, dist: join(root, 'dist'), manifest, stage, version, apiOrigin });
    } else {
      hosted = true;
      serverConfigurable = false;
      await stageTvLauncher({ root, stage, target: 'tizen', version, hostedUrl: process.env.VIPTV_TIZEN_HOSTED_URL });
    }
    run('tizen', ['package', '-t', 'wgt', '-s', process.env.TIZEN_PROFILE, '--', stage]);
    const packageName = (await readdir(stage)).find(name => name.endsWith('.wgt'));
    if (!packageName) throw Error('Tizen SDK did not produce a signed WGT');
    const entries = run('unzip', ['-Z1', join(stage, packageName)]);
    if (!entries.includes('author-signature.xml') || !entries.includes('signature1.xml')) throw Error('Tizen package is missing signatures');
    await cp(join(stage, packageName), join(output, `viptv-${target}-${version}-${shortSha}.wgt`));
  }

  const files = (await readdir(output)).filter(name => /\.(zip|ipk|wgt)$/.test(name)).sort();
  if (!files.length) throw Error('No package produced');
  const checksums = await Promise.all(files.map(async name => `${createHash('sha256').update(await readFile(join(output, name))).digest('hex')}  ${name}`));
  await writeFile(join(output, 'SHA256SUMS'), checksums.join('\n') + '\n');
  await writeFile(
    join(output, 'build.json'),
    JSON.stringify({
      target,
      version,
      revision,
      files,
      hosted,
      signed,
      serverConfigurable,
      minimumWebos: target === 'webos' ? '22' : undefined,
      minimumTizen: target.startsWith('tizen') ? '5.5' : undefined,
    }, null, 2) + '\n',
  );
  console.log(`Built ${target}: ${output}`);
} finally {
  await rm(stage, { recursive: true, force: true });
  if (bundleStage) await rm(bundleStage, { recursive: true, force: true });
}

function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8' });
  if (result.error || result.status !== 0) throw Error(`${command} failed: ${result.error?.message ?? result.stderr ?? result.stdout}`);
  return result.stdout;
}
