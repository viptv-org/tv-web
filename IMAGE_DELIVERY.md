# Artwork delivery and wsrv.nl caching

Measured 2026-11-30 from the owner's LAN (Cloudflare colo ORD, the same edge the
TCL Roku TV uses) and from the beta VPS (also ORD). Numbers are one-shot `curl`
observations, not a benchmark suite; treat them as orders of magnitude, and
re-measure before quoting them.

## Why the hero takes a few seconds after navigation

The TV hero is coherent: `CoherentHero` hands each new presentation to
`src/tv-solid/platform/artwork-gate.ts`, which keeps it pending until the band,
the poster and the logo have each fired `onLoad`. **There is no timeout** — only
`onError` short-circuits. On top of that:

- `hero-scene.ts` debounces a focus change by 120 ms before it becomes the preview.
- the band crossfade is 150 ms.
- `heroCycle` advances every `HERO_SLIDE_MS = 9000` through the same gate, and
  nothing prefetches the next slide.

So the visible delay is the slowest of the three images, not the metadata. The
API is not the cause: `/api/bootstrap` answers in ~0.13 s, the session call the
TV made took 117 ms, playback heartbeats log ~110 ms average.

## wsrv.nl: what is cached and for how long

From <https://wsrv.nl/faq/>:

- Server cache (nginx proxy cache): **"no more than 31 days, and most often at
  least 7 days"**, depending on request rate. An entry survives while the image
  keeps being requested; it ages out when nobody asks.
- Cloudflare edge: honours `cache-control: public, max-age=31536000` and evicts
  by popularity. Verified `cf-cache-status: MISS` then `HIT` on the same URL.
- Client: `max-age=31536000` (one year), overridable per request with `&max-age=`.
- Limits: **2500 uncached images per 10 minutes per visitor IP**, then the IP is
  blocked for an hour.
- No ETag / Last-Modified; a cached response is a plain 200.

Every parameter combination is a separate cache key, so warming must replay the
exact URL the app builds (`w`, `h`, `fit`, `q`, `output`, `blur`, `we`).

## Measured latency

| request (cold unless noted) | total | TTFB | bytes |
| --- | --- | --- | --- |
| wsrv pure passthrough, no transform | 2.84 s | 2.64 s | 1.1 MB |
| wsrv `1920x1080` jpeg | 0.88 s | 0.83 s | 336 KB |
| wsrv `1920x1080` webp q65 | 0.59 s | 0.56 s | 166 KB |
| wsrv `1920x1080` webp + `blur=60` | 0.75–1.72 s | same | 11 KB |
| wsrv `320x150` webp + `blur=10` | 0.59 s | — | 1.3 KB |
| wsrv `640x300` webp + `blur=20` | 1.03 s | — | 2.5 KB |
| wsrv warm (Cloudflare HIT) | 0.07–0.13 s | 0.07–0.11 s | — |
| direct TMDB `w1280` | 0.09–0.12 s | 0.07 s | 272 KB |
| direct TMDB `w500` | 0.06 s | 0.05 s | 86 KB |

Conclusions:

1. **Cloudflare caching works.** Repeats are 70–130 ms; cold misses are
   0.3–2.8 s, and the variance is dominated by wsrv fetching the origin.
2. **The converter is not the bottleneck.** A no-op passthrough is as slow as a
   resize, and `blur=12` costs about the same as `blur=60`; `320px` and `1920px`
   are within noise. `time_starttransfer ≈ time_total`, so wsrv buffers the
   whole fetch+transform before the first byte.
3. **Direct TMDB is 5–20× faster than a cold wsrv miss** and is the origin wsrv
   was fetching all along. TMDB exposes size variants (`w92 … w780, w1280,
   original`) so no proxy transcode is needed. It only covers TMDB hosts;
   fanart/TVDB/Simkl still need wsrv unless they have their own sized CDN.

## Client-side blur: rejected

There is no blur filter in the native Roku renderer. Upscaling a smaller
variant does not approximate a wash — high-frequency energy against a true
`blur=60` (0.53):

| approach | HF energy | verdict |
| --- | --- | --- |
| w500 upscale | 6.58 | photo, not a wash |
| w154 upscale | 4.07 | still sharp |
| w64 upscale | 1.29 | visible banding |
| w32 upscale | 0.47 | numerically close, visually muddy |
| w240 + five offset copies | 4.85 | not worth five nodes |
| true blur 60 | 0.53 | smooth |

Blur *is* scale-invariant though: blurring a 320-wide copy with a proportionally
scaled radius is indistinguishable from blurring at 1920/60 (mean absolute
difference 0.4/255). That is the cheap path: ask wsrv for `320x150&blur=10`
(1.3 KB) and let the stage upscale a genuinely blurred image.

## Plan if this comes back up

1. **Cut cache keys**: one band size per mode; the poster-row wash becomes
   `320x150&blur=10` instead of `1920x622&blur=60`.
2. **Warm from the right place**: Cloudflare caches per data centre. This LAN and
   the beta VPS both resolve to ORD; GitHub-hosted runners are elsewhere, so a
   GitHub Actions cron would warm the wrong edge. Prefer a VPS systemd timer or a
   backend job, batched under 2500 requests / 10 min and deduplicated.
3. **Prewarm in the app**: request the next hero slide and the visible shelf
   posters during idle/entry, so the 0.3–2.8 s miss happens off the critical
   path and navigation lands on a ~0.08 s HIT.
4. **Optional**: send hero/continue bands straight to TMDB `w1280` and keep wsrv
   only for the blurred wash and non-TMDB hosts.
5. Do not rely on a client-side blur on Roku; it cannot look like the design.
