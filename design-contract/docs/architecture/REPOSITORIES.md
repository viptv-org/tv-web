# Repository ownership

All repositories are independent copies, not GitHub forks. Visibility is set per repository on GitHub; a repository that needs separate access (currently `playback-gateway`) is optional in the workspace bootstrap. Local checkouts live side by side in one working directory created by the [workspace](https://github.com/viptv-org/workspace) repository's `setup.sh`.

The visual source for the redesign is the [VIPTV Redesign canvas](https://claude.ai/artifact/UX1E5AtPUoSKnaSLPou3Pp); its committed export is [viptv-design-system/](../../viptv-design-system/README.md). Apps pin an immutable design commit, never the canvas directly ([../process/DESIGN_SYNC.md](../process/DESIGN_SYNC.md)).

| Repository | Owns | Status | Design pin | Spec |
|---|---|---|---|---|
| [design](https://github.com/viptv-org/design) | UI/UX specifications, canvas export, app assets, parity and design-first workflow | Current | — | [SPEC.md](https://github.com/viptv-org/design/blob/main/SPEC.md) |
| [app](https://github.com/viptv-org/app) | Kotlin Compose Multiplatform client for Android, Android TV, desktop and web | Current | `DESIGN_REF` | — |
| [roku](https://github.com/viptv-org/roku) | Native Roku application | Archived | `DESIGN_REF` | [SPEC.md](https://github.com/viptv-org/roku/blob/main/SPEC.md) |
| [backend](https://github.com/viptv-org/backend) | Rust API, auth, catalog, continuation, image proxy; serves the web app | Current | — | [SPEC.md](https://github.com/viptv-org/backend/blob/main/SPEC.md) |
| [playback-gateway](https://github.com/viptv-org/playback-gateway) | Independent generic media ingestion, output jobs and viewer leases | Implemented and locally qualified for documented formats; not publicly deployed | none (no UI) | [SPEC.md](https://github.com/viptv-org/playback-gateway/blob/main/SPEC.md) |
| [web](https://github.com/viptv-org/web) | React account/admin web application | Archived | `DESIGN_REF` | [SPEC.md](https://github.com/viptv-org/web/blob/main/SPEC.md) |
| [tv-web](https://github.com/viptv-org/tv-web) | Shared TV client: browser/webOS/Tizen hosts and the native Roku host | Implemented; Tizen/Vizio device qualification in progress | `DESIGN_REF` + verified `design-contract/` snapshot | [SPEC.md](https://github.com/viptv-org/tv-web/blob/main/SPEC.md) |
| [desktop](https://github.com/viptv-org/desktop) | Native Tauri v2 shell for Linux, Windows and macOS hosting tv-web | Archived | inherited from the `tv` submodule's `DESIGN_REF` | [SPEC.md](https://github.com/viptv-org/desktop/blob/main/SPEC.md) |
| [core](https://github.com/viptv-org/core) | Shared Rust engine and its generated wire types; vendored into backend, a submodule of app | Current | — | [SPEC.md](https://github.com/viptv-org/core/blob/main/SPEC.md) |
| [android](https://github.com/viptv-org/android) | Android / Android TV app and Media3 playback module | Archived | `DESIGN_REF` | [SPEC.md](https://github.com/viptv-org/android/blob/main/SPEC.md) |
| [tauri-video-plugin](https://github.com/viptv-org/tauri-video-plugin) | Tauri native playback adapter (GStreamer / MPV / system decoders) | Archived | `DESIGN_REF` | [SPEC.md](https://github.com/viptv-org/tauri-video-plugin/blob/main/SPEC.md) |
| [video](https://github.com/viptv-org/video) | Playback adapters and session controller consumed by tv-web through hash-pinned vendored source | Current | `DESIGN_REF` | [SPEC.md](https://github.com/viptv-org/video/blob/main/SPEC.md) |
| [workspace](https://github.com/viptv-org/workspace) | Organization bootstrap, agent tooling and shared notes | Current | — | — |
| [.github](https://github.com/viptv-org/.github) | Public viptv organization profile | Current | `meta/github/DESIGN_REF` in workspace | [meta/github/SPEC.md](https://github.com/viptv-org/workspace/blob/main/meta/github/SPEC.md) (in workspace) |

The backend serves the web app built separately from the KMP `app` repository and supplied through `VIPTV_TV_DIST`.

Status reflects source and recorded evidence, not deployment or universal device parity; the [implementation ledger](../../plans/backend-v2/IMPLEMENTATION_V2.md) and each repository's tickets record exact qualification. Build and check workflows exist for app, backend, core, tv-web and workspace (push and manual dispatch, no automatic deployment); design, video and playback-gateway have none.
