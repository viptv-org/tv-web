# LG webOS host

LG webOS uses the shared SolidTV entry and HTML/native-HLS/hls.js player. The
package targets webOS TV22 and later. By default `node scripts/package-tv.mjs webos`
stages the standalone `--base=./` TV application with no hardcoded server URL so
viewers enter their HTTPS VIPTV server on first launch. API requests use bearer
device tokens with `credentials: "omit"`, avoiding file-scheme cookies (see LG's
[web engine specifications](https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine)).

Build with `npm run build -- --base=./` and `node scripts/package-tv.mjs webos`, with
`ares-package` from `@webos-tools/cli` available on PATH. Setting
`VIPTV_WEBOS_HOSTED_URL` switches back to the thin hosted redirect launcher.
`disableBackHistoryAPI:true` gives the shared focus controller keycode461.
The TV bundle loads the pinned `webOSTV.js` library on the webOS host, so
`webOS.deviceInfo` supplies panel UHD/HDR10/Dolby Vision answers to the
capability probe. If the SDK or its callback is unavailable, the host keeps the
1080p SDR fallback. Root exit calls `webOS.platformBack()` or its
`PalmSystem.platformBack()` host boundary. App hide pauses and releases playback
while keeping the player screen; relaunch or visibility restores it paused at
the same position. Media keys use the shared key handling.
[LG's Back guide](https://webostv.developer.lge.com/develop/guides/back-button)
defines the platform exit confirmation on webOS6 and newer.

Use `stageTvLauncher` from `scripts/tv-launcher.mjs` to produce the same directory
for the official simulator. `ares-launch -s 22 -sp SIMULATOR_PATH APP_DIR` starts
it; Linux distributions requiring extra Chromium flags can launch the AppImage
directly with APP_DIR as the first argument. Keep certificates and local API
fixtures outside the repository. Record the actual simulator and engine
versions: simulator results do not establish hardware decode or firmware
behavior. LG explicitly excludes DRM and mediaOption, and gives the simulator
different audio/video support; see
[simulator limits](https://webostv.developer.lge.com/develop/tools/simulator-introduction).

Qualification results and commands are in [the platform matrix](../QUALIFICATION.md).
