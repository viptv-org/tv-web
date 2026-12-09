import { expect, it } from 'vitest';
import { resolveTvPlatform } from '../../src/tv-solid/platform/tv-platform';

const samsung = 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 5.5) AppleWebKit/537.36 Chrome/69.0.3497.106 TV Safari/537.36';
const lg = 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 Chrome/87.0.4280.144 Safari/537.36 WebAppManager';
const vizio = 'Mozilla/5.0 (X11; Linux armv7l) AppleWebKit/537.36 Chrome/85.0.4183.121 Safari/537.36 Model/V655-G9 FW/2.600.596.0-10 Conjure/MTKB-7.600.259.0-prod';
const smartcast = 'Mozilla/5.0 (X11; Linux armv7l) AppleWebKit/537.36 Chrome/85.0.4183.121 Safari/537.36 VIZIO/1.0 SmartCast';

it('selects real TV user agents when a direct hosted URL has no platform hint', () => {
  expect(resolveTvPlatform('', samsung)).toBe('tizen');
  expect(resolveTvPlatform('', lg)).toBe('webos');
  expect(resolveTvPlatform('', lg.replace('Web0S', 'webOS'))).toBe('webos');
  expect(resolveTvPlatform('', vizio)).toBe('vizio');
  expect(resolveTvPlatform('', smartcast)).toBe('vizio');
});

it('retains explicit platform fixtures and a web override on TV browsers', () => {
  for (const platform of ['web', 'webos', 'tizen', 'vizio']) {
    expect(resolveTvPlatform(`?platform=${platform}`, samsung)).toBe(platform);
    expect(resolveTvPlatform(`?platform=${platform}`, lg)).toBe(platform);
    expect(resolveTvPlatform(`?platform=${platform}`, vizio)).toBe(platform);
  }
  expect(resolveTvPlatform('?platform=invalid', samsung)).toBe('tizen');
  expect(resolveTvPlatform('?platform=invalid', vizio)).toBe('vizio');
});

it('keeps desktop, PS4 and mobile Tizen browsers on the shared web path', () => {
  for (const agent of ['', 'Mozilla/5.0 (PlayStation 4 11.00)', 'Mozilla/5.0 (Linux; Android 14)', 'Mozilla/5.0 (Linux; Tizen 3.0; Mobile)']) {
    expect(resolveTvPlatform('', agent)).toBe('web');
  }
});
