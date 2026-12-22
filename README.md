# VIPTV Shared Viewing Client (`tv-web`)

**This repository is the client for web-based TV platforms:** Tizen (Samsung),
Vizio SmartCast, LG webOS and the other TV firmwares whose apps are web apps
(Philips/HiSense, Hisense VIDAA, Panasonic, Fire TV web views, browser-based TV
shells), plus the browser and desktop viewing surfaces that share the bundle.

Those platforms run JavaScript on a browser engine and cannot run a Kotlin
Multiplatform native client, so the KMP app (`viptv-org/app`, Android/Android TV,
iOS, desktop JVM) does not replace this client on them and no TV-web work is
superseded by it. Keep this bundle compatible with the constrained TV engines;
per-platform acceptance and signing are tracked separately from browser tests.

## Current TV entry: remote-only Tv3

The SolidTV entry now lives in `src/tv-solid/remote`. It consumes the current
unversioned backend API and server-owned presentation/selection/preferences;
it does not initialize the legacy Rust/WASM core. Tizen, Vizio, webOS and browser
TV mode use this entry. Responsive React and native desktop remain separate.

The immutable design pin includes TV-REMOTE-001. Calendar, guest/local mode,
local torrents/remux, downloads, casting and unsupported controls are omitted.
The server API additions and optional `/tv` hosting mount are documented in
[`../backend/TV_REMOTE_API.md`](../backend/TV_REMOTE_API.md).

Use `playwright.remote.config.ts` for current TV browser acceptance. The older
SolidTV preview fixtures describe the retired TV controller and are historical
coverage, not proof of this entry. See `tests/REMOTE_PARITY.md` and the current
section in `TESTING.md` for measured evidence and limitations.


[Installer build instructions](BUILDING.md). Actions delivery: main pushes and manual builds produce sideloading artifacts
(Android universal APK; desktop Windows/Linux installers; Roku ZIP; TV WGT/IPK).
Other repositories have no Actions workflows. Local checks remain; previous
CI/release-publication descriptions below are historical. No automatic deploys.

This repository contains the canonical shared viewing client for VIPTV across Web (`watch.syek.tech`), Smart TVs (Tizen, Vizio), and Native Desktop ([`desktop`](../desktop)). It implements unified screen navigation, remote/keyboard/mouse interaction, focus engine, source selection, responsive layouts, and catalog viewing in one shared UI codebase. Only the player adapter and packaging differ:

- **Web (`watch.syek.tech`)**: Served via static web bundle and proxy.
- **Desktop (Linux, Windows, macOS)**: Native desktop shell lives in the dedicated [`viptv-org/desktop`](../desktop) repository, embedding this UI with native video decoding via [`tauri-video-plugin`](../tauri-video-plugin).
- **Tizen**: Builds a certificate-signed hosted launcher WGT with AVPlay selected on the TV.
- **LG webOS 22+**: Builds a developer-mode IPK launcher for the shared TV renderer and HTML media playback.
- **Vizio**: Receives the SolidTV canvas bundle at `/tv/` with HTML media adapter.

The hosted bundle should use the VIPTV backend as its **same HTTPS origin**. The backend supports this when `VIPTV_TV_DIST` points to the built distribution. It serves the dashboard at `/` and the TV SPA at `/tv/`, including client-route fallback. This avoids credentialed wildcard CORS and keeps device Bearer requests and short-lived media capabilities same-origin.

Do not run the React bundle from a Tizen `file:` origin. The Tizen package is only a launcher; its hosted URL selects AVPlay with `?platform=tizen`. A browser bundle must never persist upstream media URLs, cookies, authorization headers, add-on URLs or playback URLs. `TvApi` removes sensitive add-on fields before UI state. Playback URLs are short-lived server capabilities and must be used immediately.

`TvApi` defaults to in-memory device tokens. `src/main.tsx` currently supplies `localStorage` for the hosted TV wrapper so a paired TV survives restart. Treat that origin as a trusted, dedicated appliance origin; platform packaging should not copy the token into its local launcher. Sign-out clears this store.

Read [AGENTS.md](AGENTS.md), [SPEC.md](SPEC.md), [DESIGN_REF](DESIGN_REF), and [src/api/CONTRACT.md](src/api/CONTRACT.md) before changing behavior. Product design and assets are owned by `viptv-org/design`; this repository does not supersede that source of truth.

## Local work

The BE-002 client uses account-owned raw live playlists and v2 logical playback
leases. Local-only boot/sign-in and profile maximum-quality controls are retired;
the dormant registry/storage/discovery shell and its executable preview helpers
are removed. Existing stored local-addon records are not read, migrated into
accounts or deleted automatically.
Live category and channel boundaries use opaque forward/backward cursors without
counts, US classification or a playlist-swap control. See TESTING.md for evidence.

Use a recent Node.js release, then install the lockfile dependencies:

```sh
npm ci
```

`TvApi` accepts HTTPS origins only. For a local UI server, set `VITE_API_ORIGIN` to a development HTTPS VIPTV origin, or use a same-origin HTTPS proxy. Without it, a page loaded over HTTPS uses its own origin; a non-HTTPS local page falls back to the configured hosted VIPTV origin.

The deployment build uses an absolute `/tv/` asset base so assets also load after an SPA fallback such as `/tv/detail/...`. The package build may use a relative base only when its entry page is guaranteed to remain at its package root.

## Packaging and hosting

When the machine is healthy enough for a build, use the ordinary package script:

```sh
npm run package:tv
```

This builds the static hosting ZIP under `artifacts/hosting/`. The ZIP is the
bundle every TV launcher loads, so it contains only the files the TV entry can
reach: `index.html`/`solid.html`/`lightning.html`, the entry graph and every
chunk it dynamically imports (the HLS engine, hls.js, the QR encoder), their
fonts, artwork and tokens CSS, plus the public photography the TV names at
runtime. The reachable set is derived from the production build's own import
graph (`artifacts/tv-assets.json`), never from a list of hashed chunk names, and
`package-tv.mjs` re-resolves every reference in the staged package before it
writes the ZIP. `dist` still contains the full browser/desktop build.

Use
`node scripts/package-tv.mjs webos` for the IPK and
`TIZEN_PROFILE=viptv node scripts/package-tv.mjs tizen` for the signed WGT after
installing the platform SDKs. See [BUILDING.md](BUILDING.md) for signing secrets
and installation limits. Physical TV qualification remains separate.

For the backend, build the TV distribution first, then set `VIPTV_TV_DIST` to its `dist` directory. See the backend README’s TV hosting section. Deploy the Vizio bundle under `/tv/` at that same HTTPS origin and keep the server-side SPA fallback.

### Reload on a new deploy

The build writes `build.json` (`{"id":"<bundle hash>"}`) next to `index.html` and
a matching `viptv-build-id` meta tag into each HTML shell. A hosted client
checks it at launch, hourly while open and on resume once ten minutes have
passed.

A new build reloads only when nobody is using the app: after no key or pointer
input for five minutes on a screen that is not blocked, or when the app returns
after being hidden for at least five minutes outside the player. It never
reloads directly on a screen change or a key press. Blocked for this routine
reload:

- the player, playing or paused;
- welcome, pairing, signed-in and setup, so no code or half-finished sign-in is
  lost;
- opening or loading a source;
- Search text entry and the text field;
- any open overlay or dialog: `choices`, `confirm`, `calibration`, `text`,
  `sources`, `avatar`, `next`, `tracks`.

The profile picker is allowed. The idle wait reuses the screen saver's
last-activity clock (`createIdleScreenSaver`); its single timer exists only
while a build is pending and is restarted by input.

A `409 client_update_required` response reloads at once outside the player,
source opening and text entry. Reload opens the entry screen; deep-link query
parameters in the URL remain. Packaged `file:` apps and Roku do not check. The
backend serves the unhashed `build.json` with `Cache-Control: no-cache`; hashed
assets keep immutable caching.

## Design synchronization

The canonical UI and UX contract lives in [viptv-org/design](https://github.com/viptv-org/design). Read the pinned [sync workflow](design-contract/docs/process/DESIGN_SYNC.md) and [VIPTV design system](design-contract/viptv-design-system/README.md). `DESIGN_REF` identifies the immutable revision, and the build checks the imported specification and asset hashes. Update design first, then explicitly import its committed revision; visual and behavior evidence remain separate from the mechanical integrity check.

## Validation status

The 2026-09-13 shared Roku presentation rebuild replaces the older candidate layout. Current validation and remaining physical-device qualification are recorded in [TESTING.md](TESTING.md) and the [parity matrix](tests/PARITY_MATRIX.md). Browser evidence does not certify physical Samsung/Vizio decoding or signing.

## Trusted LAN preview

Run `VITE_LAN_PREVIEW=1 NODE_OPTIONS=--max-old-space-size=256 npm run dev -- --port 4173 --strictPort`, then open `http://<server-LAN-IP>:4173/?platform=vizio`. If running inside a container, expose the port on the LAN host too.

This opt-in development mode sends API and media requests to the preview origin. Vite forwards them to the verified HTTPS backend and translates only the preview's matching Origin header; unrelated origins remain rejected. The API allows HTTP only for an explicitly enabled, same-origin development preview. Production builds retain HTTPS requirements. Use this HTTP preview only on the trusted LAN. Pair this browser through the normal device flow; no credentials are embedded in the app.

Validation: real Chromium pairing through the LAN proxy returned200 with no CORS errors; unrelated Origin returned403 and an invalid media capability returned404. API tests21passed and TypeScript passed.

## Shared application core

Rust in `viptv-org/core` owns response normalization, restoration and shared presentation/source/continuation rules. This app runs its WASM build and shared effect driver; React retains rendering/focus and platform adapters execute network, storage and decoding. A hero uses the core's landscape-only artwork role, with the existing background when no suitable artwork exists.

Update the owning Rust code and generated artifacts, commit core, then run `node scripts/core-sync.mjs sync ../core`. Commit CORE_REF and its hash-checked vendor snapshot together. Android adopts the same revision through its own sync script. Do not patch generated/vendor files independently. Shared rules change once in Rust, but each deployed app still needs to adopt and rebuild from that version.

## Responsive browser and desktop layout

The ordinary browser entry uses the responsive viewing UI backed by the same real authentication, Rust-normalized catalog, profile/history and playback flows as TV. `?platform=tizen`, `?platform=vizio` or `?layout=tv` select the fixed TV renderer. All layouts use the pinned VIPTV design system, with a locally persisted OLED choice and accent colour.

Tauri hosts use `@tauri-apps/plugin-http` for API requests (no redirects), requiring the host's restricted HTTP capability and plugin registration. SmartCast additionally needs the exact native commands from core/adapters/tauri/smartcast.rs and `VITE_VIZIO_RECEIVER_URL` pointing at a deployed HTTPS receiver. The browser offers a truthful native-app handoff; it cannot pair a LAN TV over insecure HTTPS. Native host packaging, receiver deployment and physical decoding are not established by a browser build.

For the authorized LAN preview: `VITE_LAN_PREVIEW=1 NODE_OPTIONS=--max-old-space-size=256 npm run dev -- --port 4181 --strictPort`. Proxying remains same-origin with verified upstream TLS. Do not use this opt-in development server as a public production deployment.

## License

Copyright (C) 2026 viptv contributors.

This program is free software; you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation; version 2 of the License. See [LICENSE](LICENSE). The playback adapters (`viptv-org/video`, `viptv-org/tauri-video-plugin`) and the Android repository remain under their existing MIT OR Apache-2.0 terms.

## SolidTV canvas entry

`index.html`, `solid.html` and `lightning.html` all render the SolidTV TV
screens (`@solidtv/solid` and `@solidtv/renderer`). `solid.html` is the
historical preview URL and `lightning.html` a compatibility URL; there is no
second client. The platform query (`?platform=vizio|tizen|webos`) or the device
user agent selects the TV adapter, and a bare `/tv/*` URL is still the TV app.

The shipped TV screens live in `src/tv-solid/remote`; `src/tv-solid` keeps the
entry, the `runtime.ts` adapter, SDF font atlases, shaders and the webOS host
shell. It runs `@solidtv/renderer` 2.0 / `@solidtv/solid` 1.7. Compiled Solid
JSX uses the pinned layout values, assets, fonts and design tokens. The adapter
retains the screen controller methods, parent events, refs and
release-to-activate remote contract, with Solid signals, keyed list
reconciliation and component cleanup. There is no Blits dependency or runtime
template evaluation. Text is SDF: `TvText` measures the label with the renderer
and renders one text node, so focus changes update its color without
rasterizing anything. The atlases and their regeneration steps are in
`src/tv-solid/sdf/` and `TESTING.md`.

The TV entry is server-authoritative: the unversioned TV API supplies cards,
Home rows with their own cursors and Pending/Ready/Empty/Failed states, catalog
and Library controls, detail episodes and seasons, settings descriptors and
display preferences. Client code renders those projections and reports the
player's observed clock and track choices; it does not derive them. Profile
create/edit/delete, text entry and playback overlays are overlay and screen
components in `src/tv-solid/remote` under the same focus manager.

Current TV acceptance runs through `playwright.remote.config.ts` and the
`tests/preview/remote-*.mjs` harnesses against `solid.html`. Browser fixture
evidence and real-TV qualification are recorded separately in `TESTING.md`.

## TV performance checks

`npm run perf:tv` measures the SolidTV TV entry over local HTTPS. See
[PERFORMANCE.md](PERFORMANCE.md) for measured results, the 8× guide-entry
exception, memory tradeoff and GPU requirements.


## Trusted HTTPS Vizio navigation checks

With the workspace's local HTTPS environment running, build the viewing bundle
and run the isolated backend/art fixture scenarios against the served app:

```sh
npm run build
PREVIEW_API_ORIGIN=https://viptv.local.test:8443 npx playwright test --config playwright.https.config.ts
```

These checks exercise the normal `?platform=vizio` entry with trusted TLS;
external API/art boundaries are intercepted, so they do not mutate real accounts.
They verify full/scaled remote movement, catalog-loop prevention and TV-038 layout.
