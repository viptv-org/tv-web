import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { verifyTvPackage } from './tv-package-check.mjs';

export function tvApiOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash)
    throw Error('A packaged TV application requires an HTTPS API origin.');
  return url.origin;
}

export function tizenSigningInstructions({ version, revision }) {
  return [
    `VIPTV for Samsung Tizen (${version}, ${revision.slice(0, 8)}) — Unsigned Package`,
    '',
    'This package is standalone and contains no hardcoded server URL.',
    'Samsung TVs require every .wgt to be signed with a certificate bound to your TV DUID before installation.',
    '',
    'How to sign and install:',
    '1. Enable Developer Mode on your Samsung TV (Apps -> 12345 -> Developer Mode ON -> set Host PC IP -> reboot TV).',
    '2. Connect and read your TV DUID:',
    '     sdb connect <TV_IP>',
    '     sdb shell 0 getduid',
    '   (Or on the TV: Settings -> Support -> About This TV / Contact Samsung -> Unique Device ID.)',
    '3. Create a Samsung certificate profile for your DUID in Tizen Studio Certificate Manager (Samsung TV extension),',
    '   or use TizenBrew / a Samsung DUID certificate tool.',
    '4. Sign this extracted directory into an installable .wgt:',
    '     tizen package -t wgt -s <PROFILE_NAME> -- .',
    '   (Or open/re-sign the accompanying viptv-tizen-unsigned-*.wgt in Tizen Studio.)',
    '5. Install onto the TV:',
    '     tizen install -n VIPTV.wgt -t <TV_TARGET>',
    '   Or with sdb:',
    '     sdb push VIPTV.wgt /home/owner/share/tmp/sdk_tools/VIPTV.wgt',
    '     sdb shell 0 vd_appinstall VPTV000001.VIPTV /home/owner/share/tmp/sdk_tools/VIPTV.wgt',
    '6. Launch VIPTV on the TV and enter your HTTPS VIPTV server address when prompted.',
    '',
  ].join('\n');
}

export async function stagePackagedTvApplication({ root, dist, manifest, stage, version, platform = 'tizen', apiOrigin }) {
  if (platform !== 'tizen' && platform !== 'webos') {
    throw Error('Packaged TV platform must be webos or tizen.');
  }
  const normalizedOrigin = apiOrigin !== undefined && apiOrigin !== null && apiOrigin !== ''
    ? tvApiOrigin(apiOrigin)
    : undefined;
  if (manifest.base !== './') throw Error('Packaged TV assets require a relative-base build (--base=./).');
  await mkdir(stage, { recursive: true });
  if ((await readdir(stage)).length) throw Error(`Choose an empty ${platform} staging directory.`);
  for (const file of manifest.files) {
    const destination = join(stage, file);
    await mkdir(dirname(destination), { recursive: true });
    await cp(join(dist, file), destination);
  }
  const hostConfig = normalizedOrigin ? { platform, apiOrigin: normalizedOrigin } : { platform };
  const configuration = JSON.stringify(hostConfig).replaceAll('<', '\\u003c');
  for (const file of manifest.files.filter(file => file.endsWith('.html'))) {
    const path = join(stage, file);
    const html = await readFile(path, 'utf8');
    await writeFile(path, html.replace('<head>', `<head><script id="viptv-packaged-host" type="application/json">${configuration}</script>`));
  }
  await cp(join(root, 'public/assets/viptv-mark.png'), join(stage, 'icon.png'));
  if (platform === 'webos') {
    await writeFile(
      join(stage, 'appinfo.json'),
      JSON.stringify({
        id: 'tech.syek.viptv',
        version,
        vendor: 'VIPTV',
        type: 'web',
        main: 'index.html',
        title: 'VIPTV',
        icon: 'icon.png',
        resolution: '1920x1080',
        disableBackHistoryAPI: true,
      }, null, 2) + '\n',
    );
  } else {
    let config = await readFile(join(root, 'platform/tizen/config.xml'), 'utf8');
    config = config.replace('launcher.html', 'index.html').replace('assets/viptv-mark.png', 'icon.png').replace(/version="0\.1\.0"/, `version="${version}"`);
    config = config.replace('</widget>', `  <access origin="*" subdomains="true" />\n  <tizen:content-security-policy>default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; font-src 'self' data:; connect-src https: file:; media-src https: blob:; worker-src 'self' blob:; object-src 'self'</tizen:content-security-policy>\n</widget>`);
    await writeFile(join(stage, 'config.xml'), config);
  }
  const report = await verifyTvPackage(stage, manifest);
  if (report.problems.length) throw Error(`Packaged TV assets are incomplete:\n${report.problems.join('\n')}`);
  return report;
}

export async function stageTizenApplication(options) {
  return stagePackagedTvApplication({ ...options, platform: 'tizen' });
}

export async function stageWebosApplication(options) {
  return stagePackagedTvApplication({ ...options, platform: 'webos' });
}
