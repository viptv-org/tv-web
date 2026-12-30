import { describe, expect, it } from 'vitest';
import { detailBodyLayout, detailBodyOffset, detailDescriptionLines, detailHasMetadata, detailLogoBox, heroArtworkImages, heroArtworkLayout, heroBackdropDecode, homeLogoBox, logoScale, shouldRetainRetiringHeroFrame } from '../../src/tv-solid/remote/hero-layout';
import { imageSource } from '../../src/tv-solid/remote/image-source';

describe('branding clearance throughout shared motion', () => {
  it('movie synopsis never crosses the prepared logo while entering or leaving recommendations', () => {
    const expanded = detailLogoBox(false, false), compact = detailLogoBox(false, true);
    for (const progress of [0, .1, .25, .5, .75, 1]) {
      const from = expanded.y + expanded.height, to = compact.y + compact.height;
      const logoBottom = from + (to - from) * progress;
      const metadataTop = 432 + detailBodyOffset(false, true) * progress;
      expect(metadataTop - logoBottom).toBeGreaterThanOrEqual(22);
    }
  });
  it('compact fitting uses the actual prepared logo size rather than its empty raster padding', () => {
    const box = detailLogoBox(true, true);
    for (const pixels of [{ width: 451, height: 134 }, { width: 640, height: 80 }]) {
      const scale = logoScale(box, pixels.width, pixels.height);
      expect(pixels.width * scale).toBeLessThanOrEqual(box.width);
      expect(pixels.height * scale).toBeLessThanOrEqual(box.height);
      expect(Math.max(pixels.width * scale / box.width, pixels.height * scale / box.height)).toBeCloseTo(1, 8);
    }
  });
  it('Continue and portrait summaries keep the same clearance as their shared logo parent', () => {
    const from = homeLogoBox(690.4), to = homeLogoBox(545.2);
    for (const progress of [0, .25, .5, .75, 1]) {
      const top = from.y + (to.y - from.y) * progress;
      const metadataTop = from.y + 144 + (to.y - from.y) * progress;
      expect(metadataTop - (top + 120)).toBeCloseTo(24, 8);
    }
  });
  it('the ambient band runs past the carousel line and only the poster row is blurred', () => {
    // The band is the sharp design reference, except behind a poster row
    // (popular series), where the wash is proxy-blurred.
    for (const [mode, height, blur] of [['hero', 901, 0], ['landscape', 738, 0], ['portrait', 622, 60]] as const) {
      const layout = heroArtworkLayout(mode);
      expect(layout.viewport).toEqual({ x: 0, y: 0, width: 1920, height });
      const image = mode === 'hero' ? { x: 390, y: 26, width: 1760, height: 990 } : layout.viewport;
      expect(layout.image).toEqual(image);
      expect(layout.clipped).toBe(false);
      expect(layout.blur).toBe(blur);
      expect(layout.scrim).toBe(true);
      expect(layout.decodeWidth).toBe(image.width);
      expect(layout.decodeHeight).toBe(image.height);
      expect(layout.decodeWidth * layout.decodeHeight).toBeLessThanOrEqual(1760 * 990);
    }
    const detail = heroArtworkLayout('detail');
    expect(detail.blur).toBeUndefined();
    expect(detail.scrim).toBe(false);
    expect(detail.viewport).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
  });
  it('asks the proxy for the poster-row blur only and keeps the trusted source', () => {
    const raw = 'https://wsrv.nl/?url=image.tmdb.org/t/p/original/xJHokMbljvjADYdit5fK5VQsXEG.jpg&w=1280&h=720&fit=cover&blur=60&output=webp&q=75';
    const portrait = heroArtworkLayout('portrait');
    const image = new URL(imageSource(raw, portrait.decodeWidth, portrait.decodeHeight, 'cover', portrait.blur));
    expect(image.searchParams.get('url')).toBe('image.tmdb.org/t/p/original/xJHokMbljvjADYdit5fK5VQsXEG.jpg');
    expect(image.searchParams.get('blur')).toBe('60');
    expect(image.searchParams.get('w')).toBe('1920'); expect(image.searchParams.get('h')).toBe('622');
    expect(image.searchParams.get('q')).toBe('75'); expect(image.searchParams.get('output')).toBe('webp');
    const detail = heroArtworkLayout('detail'), hero = heroArtworkLayout('hero'), landscape = heroArtworkLayout('landscape');
    const plain = 'https://wsrv.nl/?url=image.tmdb.org/t/p/original/xJHokMbljvjADYdit5fK5VQsXEG.jpg&w=1280&h=720&fit=cover&output=webp&q=75';
    expect(new URL(imageSource(plain, detail.decodeWidth, detail.decodeHeight, 'cover', detail.blur)).searchParams.has('blur')).toBe(false);
    expect(new URL(imageSource(plain, hero.decodeWidth, hero.decodeHeight, 'cover', hero.blur)).searchParams.has('blur')).toBe(false);
    expect(new URL(imageSource(plain, landscape.decodeWidth, landscape.decodeHeight, 'cover', landscape.blur)).searchParams.has('blur')).toBe(false);
  });
  it('never retains a retiring frame across different band heights so no strip can appear', () => {
    expect(shouldRetainRetiringHeroFrame(undefined, { kind: 'hero', carouselTop: 824 })).toBe(false);
    expect(shouldRetainRetiringHeroFrame({ kind: 'hero', carouselTop: 824 }, { kind: 'hero', carouselTop: 824 })).toBe(true);
    expect(shouldRetainRetiringHeroFrame({ kind: 'landscape', carouselTop: 690.4 }, { kind: 'landscape', carouselTop: 690.4 })).toBe(true);
    expect(shouldRetainRetiringHeroFrame({ kind: 'portrait', carouselTop: 545.2 }, { kind: 'portrait', carouselTop: 545.2 })).toBe(true);
    expect(shouldRetainRetiringHeroFrame({ kind: 'detail', carouselTop: 824 }, { kind: 'detail', carouselTop: 824 })).toBe(true);
    // Cross-height transitions must drop the retiring frame immediately.
    expect(shouldRetainRetiringHeroFrame({ kind: 'hero', carouselTop: 824 }, { kind: 'landscape', carouselTop: 690.4 })).toBe(false);
    expect(shouldRetainRetiringHeroFrame({ kind: 'landscape', carouselTop: 690.4 }, { kind: 'hero', carouselTop: 824 })).toBe(false);
    expect(shouldRetainRetiringHeroFrame({ kind: 'portrait', carouselTop: 545.2 }, { kind: 'landscape', carouselTop: 690.4 })).toBe(false);
    expect(shouldRetainRetiringHeroFrame({ kind: 'portrait', carouselTop: 545.2 }, { kind: 'hero', carouselTop: 824 })).toBe(false);
    expect(shouldRetainRetiringHeroFrame({ kind: 'hero', carouselTop: 824 }, { kind: 'detail', carouselTop: 824 })).toBe(false);
  });
  it('bounds browser TV backdrop decode dimensions while preserving native dimensions', () => {
    expect(heroBackdropDecode(1920, 901, 0, false)).toEqual({ width: 1280, height: 601, blur: 0 });
    expect(heroBackdropDecode(1920, 622, 60, false)).toEqual({ width: 480, height: 156, blur: 15 });
    expect(heroBackdropDecode(1280, 601, 0, false)).toEqual({ width: 1280, height: 601, blur: 0 });
    expect(heroBackdropDecode(1920, 901, 0, true)).toEqual({ width: 1920, height: 901, blur: 0 });
  });
});


describe('detail sparse metadata reflow and artwork fallbacks', () => {
  const base = {
    identity: { kind: 'movie', id: 'iptv:10:movie:1', ids: [] },
    provider_id: 'iptv:10',
    title: 'Sparse title',
    badges: [],
  };
  it('reflows Play directly under the logo when metadata and description are absent', () => {
    const sparse = detailBodyLayout({ hasEpisodes: false, hasMetadata: false, description: null });
    expect(sparse).toMatchObject({ descriptionLines: 0, actionY: 432, progressY: 512 });
    expect(sparse.metadataY).toBeUndefined();
    expect(sparse.descriptionY).toBeUndefined();
    expect(sparse.actionY - (220 + 190)).toBeLessThan(40);
    expect(668 - sparse.actionY).toBeGreaterThan(190);
  });
  it('places each present field in order and only leaves a compact gap before Play', () => {
    const metadataOnly = detailBodyLayout({ hasEpisodes: false, hasMetadata: true, description: '   ' });
    expect(metadataOnly).toMatchObject({ metadataY: 432, actionY: 482, descriptionLines: 0 });
    expect(metadataOnly.descriptionY).toBeUndefined();
    expect(metadataOnly.actionY - (432 + 30)).toBeLessThanOrEqual(24);
    const descriptionOnly = detailBodyLayout({ hasEpisodes: false, hasMetadata: false, description: 'Short synopsis' });
    expect(descriptionOnly.metadataY).toBeUndefined();
    expect(descriptionOnly.descriptionY).toBe(432);
    expect(descriptionOnly.actionY).toBeGreaterThan(descriptionOnly.descriptionY!);
    expect(descriptionOnly.actionY - descriptionOnly.descriptionY!).toBeLessThan(120);
    const rich = detailBodyLayout({
      hasEpisodes: false,
      hasMetadata: true,
      description: 'A long synopsis '.repeat(60),
    });
    expect(rich).toMatchObject({ metadataY: 432, descriptionY: 482, descriptionLines: 3 });
    expect(rich.actionY).toBeGreaterThan(rich.descriptionY! + 100);
    expect(rich.actionY).toBeLessThan(700);
  });
  it('caps wrapped description measurement at three lines and recognizes metadata fields', () => {
    expect(detailDescriptionLines(undefined)).toBe(0);
    expect(detailDescriptionLines('Short one line')).toBe(1);
    expect(detailDescriptionLines('word '.repeat(200))).toBe(3);
    expect(detailHasMetadata({ ...base, view: { saved: false } })).toBe(false);
    expect(detailHasMetadata({ ...base, view: { saved: false, metadata_parts: ['2026'] } })).toBe(true);
    expect(detailHasMetadata({ ...base, view: { saved: false, hero_badges: [{ label: '4K', role: 'capability' }] } })).toBe(true);
  });
  it('uses full-bleed landscape artwork in Details but never stretches a poster-only card', () => {
    const landscape = { ...base, landscape: 'https://art.example/backdrop.jpg', poster: 'https://art.example/poster.jpg' };
    expect(heroArtworkImages(landscape, 'detail')).toEqual({ background: 'https://art.example/backdrop.jpg' });
    const posterOnly = { ...base, poster: 'https://art.example/poster.jpg' };
    expect(heroArtworkImages(posterOnly, 'detail')).toEqual({ poster: 'https://art.example/poster.jpg' });
    expect(heroArtworkImages(base, 'detail')).toEqual({});
    expect(heroArtworkImages(posterOnly, 'portrait')).toEqual({
      background: 'https://art.example/poster.jpg',
      poster: 'https://art.example/poster.jpg',
    });
  });
});
