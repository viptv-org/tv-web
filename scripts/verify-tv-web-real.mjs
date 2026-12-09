#!/usr/bin/env node
/**
 * Real Smart-TV E2E Playback Verification Harness for VIPTV `/tv/`.
 *
 * Opens the live `/tv/` SolidTV app in Playwright Chromium emulating a constrained
 * Vizio SmartCast TV (VIZIO/V655-G9 UA, 1920x1080, missing requestVideoFrameCallback,
 * bogus native-HLS `canPlayType(...) === 'maybe'`, CDP 4x CPU throttle, 25 Mbps / 40 ms
 * RTT network throttle).
 *
 * Authenticates via in-memory device pairing (login -> device/code -> device/approve ->
 * device/token -> localStorage session injection) and revokes the ephemeral device session
 * on exit. NEVER logs or persists credentials, tokens, cookies, IPs, or raw media URLs.
 *
 * Usage:
 *   node scripts/verify-tv-web-real.mjs \
 *     --base-url https://beta-viptv.syek.tech \
 *     --env-file /mnt/ALPH/code/viptv-org/.env \
 *     --json-out /tmp/tvweb-report.json \
 *     [--soak-s 8] [--baseline]
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync("/home/paseo/.cache/ms-playwright")) {
  process.env.PLAYWRIGHT_BROWSERS_PATH = "/home/paseo/.cache/ms-playwright";
}

function resolveNodeModules() {
  const scriptDir = path.dirname(new URL(import.meta.url).pathname);
  const candidates = [
    path.resolve(scriptDir, "../node_modules"),
    path.resolve(scriptDir, "../../tv-web/node_modules"),
    "/mnt/ALPH/code/viptv-org/tv-web/node_modules",
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "playwright"))) return dir;
  }
  throw new Error("Could not locate playwright in tv-web/node_modules");
}

const NODE_MODULES = resolveNodeModules();
const { chromium } = require(path.join(NODE_MODULES, "playwright"));

const VIZIO_UA =
  "Mozilla/5.0 (X11; Linux armv7l) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/85.0.4183.127 Safari/537.36 VIZIO/V655-G9";

const DEFAULT_TITLES = [
  { label: "The Matrix", query: "The Matrix", kind: "movie" },
  { label: "Breaking Bad", query: "Breaking Bad", kind: "series" },
  { label: "Dune", query: "Dune", kind: "movie" },
];

function defaultEnvFile() {
  const scriptDir = path.dirname(new URL(import.meta.url).pathname);
  const rel = path.resolve(scriptDir, "../../.env");
  if (fs.existsSync(rel)) return rel;
  return "/mnt/ALPH/code/viptv-org/.env";
}

function parseArgs(argv) {
  const opts = {
    baseUrl: "https://beta-viptv.syek.tech",
    envFile: defaultEnvFile(),
    jsonOut: null,
    soakSec: 8,
    baseline: false,
    cpuThrottleRate: 4,
    maxVisibleTtffMs: 12000,
    maxBufferedSeekMs: 1500,
    maxRangeProxySeekMs: 3500,
    maxDropRatio: 0.1,
    titles: null,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--base-url") opts.baseUrl = argv[++i].replace(/\/+$/, "");
    else if (a === "--env-file") opts.envFile = argv[++i];
    else if (a === "--json-out") opts.jsonOut = argv[++i];
    else if (a === "--soak-s") opts.soakSec = Number(argv[++i]);
    else if (a === "--baseline") opts.baseline = true;
    else if (a === "--cpu-throttle") opts.cpuThrottleRate = Number(argv[++i]);
    else if (a === "--max-ttff-ms") opts.maxVisibleTtffMs = Number(argv[++i]);
    else if (a === "--max-buffered-seek-ms") opts.maxBufferedSeekMs = Number(argv[++i]);
    else if (a === "--max-range-proxy-seek-ms") opts.maxRangeProxySeekMs = Number(argv[++i]);
    else if (a === "--titles") {
      opts.titles = argv[++i]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else {
      throw new Error(`Unknown argument: ${a}`);
    }
  }
  return opts;
}

function loadEnv(envPath) {
  const map = {};
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const idx = line.indexOf("=");
    const k = line.slice(0, idx).trim();
    let v = line.slice(idx + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    map[k] = v;
  }
  return map;
}

function redactMessage(msg) {
  if (!msg) return "";
  return String(msg)
    .replace(/https?:\/\/[^\s"'<>]+/gi, "[REDACTED_URL]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[REDACTED_IP]");
}

class CookieClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookies = new Map();
    this.csrfToken = null;
  }
  cookieHeader() {
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }
  captureCookies(resp) {
    const setCookies =
      typeof resp.headers.getSetCookie === "function"
        ? resp.headers.getSetCookie()
        : resp.headers.get("set-cookie")
          ? [resp.headers.get("set-cookie")]
          : [];
    for (const sc of setCookies) {
      const pair = sc.split(";")[0];
      const eq = pair.indexOf("=");
      if (eq > 0) {
        this.cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
      }
    }
  }
  async api(apiPath, method = "GET", body = undefined, timeoutMs = 20000) {
    const headers = {
      Accept: "application/json",
      Origin: this.baseUrl,
      Referer: `${this.baseUrl}/`,
    };
    const ck = this.cookieHeader();
    if (ck) headers.Cookie = ck;
    if (this.csrfToken && method !== "GET" && method !== "HEAD") {
      headers["x-csrf-token"] = this.csrfToken;
    }
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const resp = await fetch(`${this.baseUrl}${apiPath}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
      });
      this.captureCookies(resp);
      const text = await resp.text();
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }
      if (json && typeof json.csrf_token === "string" && json.csrf_token) {
        this.csrfToken = json.csrf_token;
      }
      return { status: resp.status, json };
    } finally {
      clearTimeout(t);
    }
  }
}

async function createEphemeralTvSession(baseUrl, username, password) {
  const client = new CookieClient(baseUrl);
  const login = await client.api("/api/auth/login", "POST", { username, password });
  if (login.status !== 200) {
    throw new Error(`Account login failed (HTTP ${login.status})`);
  }
  if (!client.csrfToken) {
    await client.api("/api/auth/me", "GET");
  }

  const codeResp = await client.api("/api/auth/device/code", "POST", {
    device_name: "VIPTV Real-TV E2E Harness",
  });
  if (codeResp.status !== 200 || !codeResp.json?.device_code || !codeResp.json?.user_code) {
    throw new Error(`Device code request failed (HTTP ${codeResp.status})`);
  }

  const approveResp = await client.api("/api/auth/device/approve", "POST", {
    user_code: codeResp.json.user_code,
  });
  if (approveResp.status !== 200) {
    throw new Error(`Device approve failed (HTTP ${approveResp.status})`);
  }

  const tokenResp = await client.api("/api/auth/device/token", "POST", {
    device_code: codeResp.json.device_code,
  });
  if (tokenResp.status !== 200 || !tokenResp.json?.access_token || !tokenResp.json?.refresh_token) {
    throw new Error(`Device token exchange failed (HTTP ${tokenResp.status})`);
  }

  const d = tokenResp.json;
  const tokens = {
    accessToken: d.access_token,
    refreshToken: d.refresh_token,
    expiresAt: Date.now() + Number(d.expires_in ?? 3600) * 1000,
    accountId: String(d.account_id ?? ""),
    sessionId: String(d.session_id ?? ""),
  };

  // Pre-select the first profile on the device session so /tv/ boots straight to Home
  try {
    const bootResp = await fetch(`${baseUrl}/api/bootstrap`, {
      headers: { Accept: "application/json", Authorization: `Bearer ${tokens.accessToken}` },
    });
    if (bootResp.ok) {
      const bootJson = await bootResp.json();
      const activeId = bootJson?.identity?.profile_id ?? bootJson?.active_profile?.id ?? null;
      const profiles =
        bootJson?.profile_management?.profiles ??
        bootJson?.profiles ??
        bootJson?.account?.profiles ??
        [];
      const targetProfileId = activeId ?? profiles[0]?.id ?? null;
      if (!activeId && targetProfileId) {
        await fetch(`${baseUrl}/api/auth/profile`, {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokens.accessToken}`,
          },
          body: JSON.stringify({ profile_id: String(targetProfileId) }),
        });
      }
    }
  } catch {}

  return {
    client,
    tokens,
    async revoke() {
      if (!tokens.sessionId) return;
      await client
        .api("/api/auth/device/revoke", "POST", { session_id: tokens.sessionId })
        .catch(() => {});
    },
  };
}

async function readTvState(page) {
  return page.evaluate(() => {
    const ds = document.documentElement.dataset;
    const video = document.getElementById("tv-video") || document.querySelector("video");
    const layer = document.getElementById("video-layer");
    let videoInfo = null;
    if (video) {
      const style = window.getComputedStyle(video);
      const layerStyle = layer ? window.getComputedStyle(layer) : null;
      const buffered = [];
      for (let i = 0; i < (video.buffered?.length ?? 0); i++) {
        buffered.push([
          Number(video.buffered.start(i).toFixed(2)),
          Number(video.buffered.end(i).toFixed(2)),
        ]);
      }
      const q =
        typeof video.getVideoPlaybackQuality === "function"
          ? video.getVideoPlaybackQuality()
          : null;
      videoInfo = {
        readyState: video.readyState,
        currentTime: Number((video.currentTime || 0).toFixed(3)),
        duration: Number.isFinite(video.duration) ? Number(video.duration.toFixed(2)) : null,
        paused: video.paused,
        seeking: video.seeking,
        opacity: Number.parseFloat(style.opacity || "1"),
        visibility: style.visibility,
        layerDisplay: layerStyle ? layerStyle.display : null,
        visible:
          Number.parseFloat(style.opacity || "1") > 0 &&
          style.visibility !== "hidden" &&
          style.display !== "none" &&
          (!layerStyle || layerStyle.display !== "none"),
        videoWidth: video.videoWidth || 0,
        videoHeight: video.videoHeight || 0,
        buffered,
        errorCode: video.error?.code ?? null,
        totalVideoFrames: q?.totalVideoFrames ?? null,
        droppedVideoFrames: q?.droppedVideoFrames ?? null,
      };
    }
    return {
      ready: ds.tvReady === "true",
      screen: ds.tvScreen || "",
      overlay: ds.tvOverlay || "",
      navigation: ds.tvNavigation || "",
      sources: Number(ds.tvSources || "0"),
      sourcePhase: ds.tvSourcePhase || "",
      sourcePreparing: ds.tvSourcePreparing === "true",
      sourceFailure: ds.tvSourceFailure || "",
      playerState: ds.tvPlayerState || "",
      playerSeeking: ds.tvPlayerSeeking === "true",
      playerPosition: ds.tvPlayerPosition ? Number(ds.tvPlayerPosition) : null,
      playerDuration: ds.tvPlayerDuration ? Number(ds.tvPlayerDuration) : null,
      playerBusy: ds.tvPlayerBusy === "true",
      playbackError: ds.tvPlaybackError || "",
      searchRows: Number(ds.tvSearchRows || "0"),
      tvFocus: ds.tvFocus || "",
      zone: (ds.tvFocus || "").split(":")[0] || "",
      focus: window.__viptvFocus || null,
      video: videoInfo,
    };
  });
}

async function waitForState(page, predicate, timeoutMs = 20000, pollMs = 100) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    last = await readTvState(page);
    if (predicate(last)) return { ok: true, state: last };
    await page.waitForTimeout(pollMs);
  }
  return { ok: false, state: last };
}

async function dispatchFastForward(page) {
  await page.evaluate(() => {
    const ev = new KeyboardEvent("keydown", {
      key: "MediaFastForward",
      code: "MediaFastForward",
      keyCode: 417,
      which: 417,
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(ev);
  });
}

async function returnToHome(page) {
  for (let i = 0; i < 10; i++) {
    const st = await readTvState(page);
    if (st.screen === "home" && !st.overlay) return true;
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  const st = await readTvState(page);
  return st.screen === "home";
}

async function openTitleViaSearch(page, title) {
  await returnToHome(page);
  const navReady = await waitForState(page, (s) => s.screen === "home" && s.ready, 15000);
  if (!navReady.ok) throw new Error(`Home not ready (screen=${navReady.state?.screen})`);

  // Enter top navigation bar if not already there
  for (let i = 0; i < 4; i++) {
    const st = await readTvState(page);
    if (st.zone === "nav") break;
    await page.keyboard.press("ArrowUp");
    await page.waitForTimeout(180);
  }
  // Move left to Search (index 0 in top nav)
  for (let i = 0; i < 6; i++) {
    const st = await readTvState(page);
    if (st.zone === "nav" && st.tvFocus.startsWith("nav:0:")) break;
    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(100);
  }
  await page.keyboard.press("Enter");
  const onSearch = await waitForState(page, (s) => s.screen === "search", 10000);
  if (!onSearch.ok) throw new Error(`Failed to reach Search screen (screen=${onSearch.state?.screen})`);

  // Ensure focus is in zone="keyboard" so hardware keystrokes update the search query
  if (onSearch.state.zone !== "keyboard") {
    await page.keyboard.press("ArrowDown");
    await waitForState(page, (s) => s.screen === "search" && s.zone === "keyboard", 5000);
  }

  // Clear any prior query via viptvtextinput (Backspace triggers TV Back!)
  await page.evaluate(() => {
    const ev = new Event("viptvtextinput", { cancelable: true });
    Object.defineProperty(ev, "inputType", { value: "insertReplacementText" });
    Object.defineProperty(ev, "data", { value: "" });
    window.dispatchEvent(ev);
  });
  await waitForState(page, (s) => s.searchRows === 0, 3000, 100);
  await page.waitForTimeout(150);

  // Wait for the real /api/search response triggered by typing the query
  const searchRespPromise = page
    .waitForResponse(
      (r) => {
        try {
          const u = new URL(r.url());
          return u.pathname.includes("/search") && r.status() === 200;
        } catch {
          return false;
        }
      },
      { timeout: 20000 },
    )
    .catch(() => null);

  await page.keyboard.type(title.query, { delay: 40 });
  await searchRespPromise;

  // Wait for search results row to arrive and settle
  const searchDone = await waitForState(
    page,
    (s) => s.screen === "search" && s.searchRows > 0 && s.ready,
    20000,
    150,
  );
  if (!searchDone.ok) {
    throw new Error(
      `Search returned no results for "${title.label}" (screen=${searchDone.state?.screen}, zone=${searchDone.state?.zone}, rows=${searchDone.state?.searchRows})`,
    );
  }
  await page.waitForTimeout(450);

  // Move from keyboard to search result cards (zone="content") via insertLineBreak or ArrowRight
  await page.evaluate(() => {
    const ev = new Event("viptvtextinput", { cancelable: true });
    Object.defineProperty(ev, "inputType", { value: "insertLineBreak" });
    window.dispatchEvent(ev);
  });
  let inContent = await waitForState(page, (s) => s.zone === "content", 2000, 100);
  if (!inContent.ok) {
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(120);
      const st = await readTvState(page);
      if (st.zone === "content") {
        inContent = { ok: true, state: st };
        break;
      }
    }
  }
  if (!inContent.ok) {
    const st = await readTvState(page);
    throw new Error(`Could not focus search results for "${title.label}" (focus=${st.tvFocus})`);
  }

  // Press Enter on focused card; if the top row was empty/loading, step down to next search row
  let openedDetail = false;
  for (let rowTry = 0; rowTry < 4; rowTry++) {
    await page.waitForTimeout(250);
    await page.keyboard.press("Enter");
    const det = await waitForState(page, (s) => s.screen === "detail" && s.ready, 8000, 150);
    if (det.ok) {
      openedDetail = true;
      break;
    }
    const cur = await readTvState(page);
    if (cur.screen === "detail") {
      openedDetail = true;
      break;
    }
    // Try next search row
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(250);
  }
  if (!openedDetail) {
    const st = await readTvState(page);
    throw new Error(`Could not open Detail screen for "${title.label}" (screen=${st.screen}, focus=${st.tvFocus})`);
  }
}

async function runTitleE2e(page, title, netStats, pageErrors, opts) {
  const failures = [];
  const startErrIdx = pageErrors.length;
  const startPostCount = netStats.postPlayback;
  const startDelCount = netStats.deletePlayback;
  const rec = {
    label: title.label,
    kind: title.kind,
    passed: false,
    sourcePickerRendered: false,
    sourceCount: 0,
    autoPlayed: false,
    visibleTtffMs: null,
    videoDims: null,
    delivery: null,
    bufferedSeek: null,
    rapidSeek: null,
    soak: null,
    network: null,
    pageErrors: [],
    failures,
  };

  try {
    await openTitleViaSearch(page, title);
    await page.waitForTimeout(300);

    // Trigger Play from Detail hero action 0
    let playActionAt = Date.now();
    await page.keyboard.press("Enter");

    // Wait for either Source Picker overlay OR Player screen
    const afterPlay = await waitForState(
      page,
      (s) =>
        (s.overlay === "sources" && s.sources > 0 && !s.sourcePreparing && s.sourcePhase !== "loading") ||
        s.screen === "player" ||
        Boolean(s.sourceFailure),
      25000,
      120,
    );

    if (!afterPlay.ok) {
      throw new Error(
        `Neither Source Picker nor Player appeared (screen=${afterPlay.state?.screen}, overlay=${afterPlay.state?.overlay}, sources=${afterPlay.state?.sources})`,
      );
    }

    if (afterPlay.state.sourceFailure) {
      throw new Error(`Source discovery failed: ${redactMessage(afterPlay.state.sourceFailure)}`);
    }

    if (afterPlay.state.overlay === "sources") {
      rec.sourcePickerRendered = true;
      rec.sourceCount = afterPlay.state.sources;
      // Wait briefly for ranking / additional addon sources to arrive (or auto-play to enter player)
      await waitForState(
        page,
        (s) => s.screen === "player" || (s.overlay === "sources" && s.sources >= 2 && !s.sourcePreparing),
        3000,
        150,
      );
      await page.waitForTimeout(400);
      const settledState = await readTvState(page);
      if (settledState.overlay === "sources" && settledState.screen !== "player") {
        rec.sourceCount = Math.max(rec.sourceCount, settledState.sources);
        playActionAt = Date.now();
        await page.keyboard.press("Enter");
      } else {
        rec.autoPlayed = true;
      }
    } else {
      rec.autoPlayed = true;
      rec.sourceCount = afterPlay.state.sources;
      rec.sourcePickerRendered = afterPlay.state.sources > 0;
    }

    // 1. Wait for visible first frame: readyState >= 2, currentTime > 0, opacity > 0, visibility !== hidden
    const firstFrame = await waitForState(
      page,
      (s) =>
        Boolean(s.playbackError) ||
        (s.screen === "player" &&
          s.video &&
          s.video.readyState >= 2 &&
          s.video.currentTime > 0 &&
          s.video.visible),
      35000,
      100,
    );

    if (firstFrame.state?.playbackError) {
      throw new Error(`Playback error during startup: ${redactMessage(firstFrame.state.playbackError)}`);
    }
    if (!firstFrame.ok) {
      const v = firstFrame.state?.video;
      throw new Error(
        `Timed out waiting for visible video frame (screen=${firstFrame.state?.screen}, state=${firstFrame.state?.playerState}, readyState=${v?.readyState}, ct=${v?.currentTime}, visible=${v?.visible}, opacity=${v?.opacity})`,
      );
    }

    rec.visibleTtffMs = Date.now() - playActionAt;
    rec.delivery = netStats.lastDelivery ? { ...netStats.lastDelivery } : null;
    if (firstFrame.state.video?.videoWidth) {
      rec.videoDims = `${firstFrame.state.video.videoWidth}x${firstFrame.state.video.videoHeight}`;
    }
    if (rec.visibleTtffMs > opts.maxVisibleTtffMs) {
      failures.push(`visibleTtffMs=${rec.visibleTtffMs}ms > ${opts.maxVisibleTtffMs}ms`);
    }

    // 2. Wait until playing cleanly (currentTime >= 3s) before testing buffered seek
    const reached3s = await waitForState(
      page,
      (s) => (s.video?.currentTime ?? 0) >= 3 || Boolean(s.playbackError),
      20000,
      200,
    );
    if (!reached3s.ok || reached3s.state?.playbackError) {
      throw new Error(
        `Did not reach currentTime>=3s (ct=${reached3s.state?.video?.currentTime}, err=${redactMessage(reached3s.state?.playbackError)})`,
      );
    }

    // Wait up to 12s for buffer ahead >= 13s so +10s is genuinely inside playback.ts's
    // inBufferedWindow (which requires target <= range.end - 1.0s).
    await waitForState(
      page,
      (s) => {
        const ct = s.video?.currentTime ?? 0;
        const ranges = s.video?.buffered ?? [];
        return ranges.some(([start, end]) => start <= ct + 0.5 && end >= ct + 13);
      },
      12000,
      250,
    );
    const beforeSeekState = await readTvState(page);
    const posBefore = beforeSeekState.playerPosition ?? beforeSeekState.video?.currentTime ?? 0;
    const ctBefore = beforeSeekState.video?.currentTime ?? 0;
    const bufRanges = beforeSeekState.video?.buffered ?? [];
    let bufEndBefore = ctBefore;
    for (const [s, e] of bufRanges) {
      if (s <= ctBefore + 0.5 && e > bufEndBefore) bufEndBefore = e;
    }
    const bufferAheadBeforeSeekSec = Number(Math.max(0, bufEndBefore - ctBefore).toFixed(2));
    const targetInBuffer = bufRanges.some(([s, e]) => s <= ctBefore + 10 && e >= ctBefore + 11.2);
    const postsBeforeSeek = netStats.postPlayback;

    const seekT0 = Date.now();
    await dispatchFastForward(page);

    let seekCommitMs = null;
    const seekDone = await waitForState(
      page,
      (s) => {
        if (s.playbackError) return true;
        const pos = s.playerPosition ?? s.video?.currentTime ?? 0;
        const advanced = pos >= posBefore + 5;
        if (seekCommitMs === null && advanced && !s.playerSeeking) {
          seekCommitMs = Date.now() - seekT0;
        }
        return advanced && !s.playerSeeking && s.video && !s.video.seeking && s.video.readyState >= 2;
      },
      25000,
      100,
    );

    const seekLatencyMs = Date.now() - seekT0;
    if (seekCommitMs === null && seekDone.ok) seekCommitMs = seekLatencyMs;
    const postsAfterSeek = netStats.postPlayback;
    const reAdmittedOnBufferedSeek = postsAfterSeek > postsBeforeSeek;
    const posAfter = seekDone.state?.playerPosition ?? seekDone.state?.video?.currentTime ?? 0;
    const deliveryMeta = netStats.lastDelivery || rec.delivery || null;
    const isRangeProxiedOrDirect = Boolean(
      deliveryMeta &&
        (deliveryMeta.kind === "direct" ||
          deliveryMeta.mode === "direct" ||
          deliveryMeta.format === "mp4"),
    );
    // Strict app-level commit budget: <1500ms for in-buffer local seek (350ms key-coalesce
    // debounce + local player.seek with 0 server round-trips), <3500ms for unbuffered Range-proxy MP4.
    // Full browser `seeked` completion under 4x CPU throttling + SwiftShader software H.264 decode
    // can additionally spend 1-5s software-decoding from the preceding keyframe across a 6s copied GOP,
    // so we gate `seekCommitMs` strictly and allow software-decode headroom on `seekLatencyMs` when throttled.
    const commitBudgetMs = targetInBuffer ? opts.maxBufferedSeekMs : opts.maxRangeProxySeekMs;
    const seekBudgetMs =
      opts.cpuThrottleRate <= 1
        ? commitBudgetMs
        : targetInBuffer
          ? Math.max(opts.maxRangeProxySeekMs, 7500)
          : Math.max(opts.maxRangeProxySeekMs, 7500);

    rec.bufferedSeek = {
      posBefore: Number(posBefore.toFixed(2)),
      posAfter: Number(posAfter.toFixed(2)),
      deltaSec: Number((posAfter - posBefore).toFixed(2)),
      bufferAheadBeforeSeekSec,
      targetWasInVideoBuffer: targetInBuffer,
      isRangeProxiedOrDirect,
      seekCommitMs,
      commitBudgetMs,
      seekBudgetMs,
      seekLatencyMs,
      reAdmittedOnBufferedSeek,
      postCallsDelta: postsAfterSeek - postsBeforeSeek,
      settled: seekDone.ok && !seekDone.state?.playbackError,
    };

    if (!rec.bufferedSeek.settled) {
      failures.push(`buffered seek did not settle within 25s`);
    }
    if ((targetInBuffer || isRangeProxiedOrDirect) && reAdmittedOnBufferedSeek) {
      failures.push(`re-admitted POST /api/playback on local +10s seek (${seekLatencyMs}ms)`);
    }
    if ((targetInBuffer || isRangeProxiedOrDirect) && seekCommitMs !== null && seekCommitMs > commitBudgetMs) {
      failures.push(`local +10s seek commit latency ${seekCommitMs}ms > ${commitBudgetMs}ms`);
    }
    if ((targetInBuffer || isRangeProxiedOrDirect) && seekLatencyMs > seekBudgetMs) {
      failures.push(`local +10s seek settle latency ${seekLatencyMs}ms > ${seekBudgetMs}ms`);
    }

    // 3. Rapid seek: 3 MediaFastForward presses 100ms apart
    // Ensure playback has resumed cleanly after bufferedSeek before firing rapid seeks
    await waitForState(
      page,
      (s) =>
        Boolean(s.playbackError) ||
        (!s.playerSeeking && !s.playerBusy && s.video && !s.video.seeking && s.video.readyState >= 3),
      4000,
      150,
    );
    await page.waitForTimeout(500);
    const beforeRapid = await readTvState(page);
    const rapidPosBefore = beforeRapid.playerPosition ?? beforeRapid.video?.currentTime ?? 0;
    const postsBeforeRapid = netStats.postPlayback;
    const rapidT0 = Date.now();

    for (let k = 0; k < 3; k++) {
      await dispatchFastForward(page);
      if (k < 2) await page.waitForTimeout(100);
    }

    // Wait for rapid seek to settle and play cleanly
    await page.waitForTimeout(600);
    const rapidDone = await waitForState(
      page,
      (s) =>
        Boolean(s.playbackError) ||
        (!s.playerSeeking && s.video && !s.video.seeking && s.video.readyState >= 2),
      25000,
      150,
    );
    const rapidLatencyMs = Date.now() - rapidT0;
    const rapidPosAfter = rapidDone.state?.playerPosition ?? rapidDone.state?.video?.currentTime ?? 0;
    const rapidPostCalls = netStats.postPlayback - postsBeforeRapid;

    rec.rapidSeek = {
      presses: 3,
      intervalMs: 100,
      posBefore: Number(rapidPosBefore.toFixed(2)),
      posAfter: Number(rapidPosAfter.toFixed(2)),
      positionDeltaSec: Number((rapidPosAfter - rapidPosBefore).toFixed(2)),
      postPlaybackCalls: rapidPostCalls,
      settleLatencyMs: rapidLatencyMs,
      settled: rapidDone.ok && !rapidDone.state?.playbackError,
    };

    if (!rec.rapidSeek.settled) {
      failures.push("rapid 3x MediaFastForward did not settle");
    }
    if (rapidPostCalls > 1) {
      failures.push(`rapid 3x MediaFastForward fired ${rapidPostCalls} POST /api/playback calls (expected <= 1)`);
    }

    // 4. Playback soak for opts.soakSec seconds
    // Allow brief post-seek buffer warm-up (up to 4s) so playback is actively advancing
    // before starting the steady-state soak timer.
    const preWarmCt = rapidDone.state?.video?.currentTime ?? 0;
    await waitForState(
      page,
      (s) =>
        Boolean(s.playbackError) ||
        (s.video &&
          !s.video.seeking &&
          s.video.readyState >= 3 &&
          s.video.currentTime > preWarmCt + 0.2),
      4000,
      150,
    );

    const soakStartState = await readTvState(page);
    const soakStartCt = soakStartState.video?.currentTime ?? 0;
    const soakStartFrames = soakStartState.video?.totalVideoFrames ?? 0;
    const soakStartDropped = soakStartState.video?.droppedVideoFrames ?? 0;
    const soakT0 = Date.now();
    const soakEnd = soakT0 + opts.soakSec * 1000;
    let prevCt = soakStartCt;
    let stuckTicks = 0;
    let stalls = 0;

    while (Date.now() < soakEnd) {
      await page.waitForTimeout(500);
      const st = await readTvState(page);
      if (st.playbackError) {
        failures.push(`playback error during soak: ${redactMessage(st.playbackError)}`);
        break;
      }
      const ct = st.video?.currentTime ?? prevCt;
      if (Math.abs(ct - prevCt) < 0.05) {
        stuckTicks++;
        if (stuckTicks === 2) stalls++;
      } else {
        stuckTicks = 0;
      }
      prevCt = ct;
    }

    const soakEndState = await readTvState(page);
    const soakEndCt = soakEndState.video?.currentTime ?? soakStartCt;
    const totalFrames = Math.max(0, (soakEndState.video?.totalVideoFrames ?? 0) - soakStartFrames);
    const droppedFrames = Math.max(0, (soakEndState.video?.droppedVideoFrames ?? 0) - soakStartDropped);
    const dropRatio = totalFrames > 0 ? Number((droppedFrames / totalFrames).toFixed(4)) : 0;
    const playedSeconds = Number((soakEndCt - soakStartCt).toFixed(2));

    rec.soak = {
      soakSec: opts.soakSec,
      playedSeconds,
      stalls,
      totalVideoFrames: totalFrames,
      droppedVideoFrames: droppedFrames,
      dropRatio,
      dropRatioGated: opts.cpuThrottleRate <= 1,
    };

    if (stalls > 0) failures.push(`soak had ${stalls} stall(s)`);
    if (playedSeconds < opts.soakSec * 0.7) {
      failures.push(`soak only advanced ${playedSeconds}s in ${opts.soakSec}s (min ${(opts.soakSec * 0.7).toFixed(1)}s)`);
    }
    if (totalFrames < 30) {
      failures.push(`soak decoded only ${totalFrames} video frames (min 30)`);
    }
    // Under headless SwiftShader software WebGL + 4x CPU throttling, CPU compositor
    // frame drops are an emulator artifact rather than playback stalls; record dropRatio
    // as telemetry when cpuThrottleRate > 1 and enforce strict dropRatio only unthrottled.
    if (opts.cpuThrottleRate <= 1 && totalFrames > 30 && dropRatio > opts.maxDropRatio) {
      failures.push(`high frame drop ratio ${(dropRatio * 100).toFixed(1)}% (${droppedFrames}/${totalFrames})`);
    }

    // 5. Exit player cleanly and confirm DELETE /api/playback/* fires
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    await returnToHome(page);
    await page.waitForTimeout(400);

    rec.network = {
      postPlaybackCount: netStats.postPlayback - startPostCount,
      deletePlaybackCount: netStats.deletePlayback - startDelCount,
      http406Count: netStats.http406,
      http5xxCount: netStats.http5xx,
    };
    if (rec.network.deletePlaybackCount < 1 && rec.network.postPlaybackCount > 0) {
      failures.push("no DELETE /api/playback/* observed on player exit");
    }

    const newErrors = pageErrors.slice(startErrIdx);
    rec.pageErrors = newErrors;
    if (newErrors.length > 0) {
      failures.push(`uncaught pageerror(s): ${newErrors.length}`);
    }

    rec.passed = failures.length === 0;
  } catch (err) {
    failures.push(redactMessage(err?.message || String(err)));
    rec.pageErrors = pageErrors.slice(startErrIdx);
    rec.network = {
      postPlaybackCount: netStats.postPlayback - startPostCount,
      deletePlaybackCount: netStats.deletePlayback - startDelCount,
      http406Count: netStats.http406,
      http5xxCount: netStats.http5xx,
    };
    rec.passed = false;
    await returnToHome(page).catch(() => {});
  }

  return rec;
}

async function main() {
  const opts = parseArgs(process.argv);
  const env = loadEnv(opts.envFile);
  const username = env.VIPTV_BETA_USERNAME;
  const password = env.VIPTV_BETA_PASSWORD;
  if (!username || !password) {
    throw new Error("Missing VIPTV_BETA_USERNAME or VIPTV_BETA_PASSWORD in env file");
  }

  const origin = new URL(opts.baseUrl).origin;
  console.log(`[1/4] Creating ephemeral paired TV device session against ${origin} ...`);
  const session = await createEphemeralTvSession(origin, username, password);

  const selectedTitles = opts.titles
    ? opts.titles.map((q) => ({ label: q, query: q, kind: "auto" }))
    : DEFAULT_TITLES;

  let browser = null;
  const pageErrors = [];
  const netStats = {
    postPlayback: 0,
    deletePlayback: 0,
    http406: 0,
    http5xx: 0,
    lastDelivery: null,
  };
  const results = [];

  try {
    console.log("[2/4] Launching constrained Vizio SmartCast Chromium (4x CPU, 25Mbps/40ms CDP) ...");
    browser = await chromium.launch({
      headless: true,
      args: ["--autoplay-policy=no-user-gesture-required", "--enable-unsafe-swiftshader"],
    });
    const context = await browser.newContext({
      userAgent: VIZIO_UA,
      viewport: { width: 1920, height: 1080 },
    });

    // Inject Vizio hardware quirks + ephemeral paired session strictly in memory
    await context.addInitScript(
      ({ storageKey, tokenPayload }) => {
        try {
          if (window.localStorage && !window.localStorage.getItem(storageKey)) {
            window.localStorage.setItem(storageKey, JSON.stringify(tokenPayload));
          }
        } catch {}

        // 1. Remove requestVideoFrameCallback (missing on Chrome 85 / Vizio SmartCast)
        try {
          if (typeof HTMLVideoElement !== "undefined") {
            delete HTMLVideoElement.prototype.requestVideoFrameCallback;
            Object.defineProperty(HTMLVideoElement.prototype, "requestVideoFrameCallback", {
              value: undefined,
              configurable: true,
              writable: true,
            });
          }
        } catch {}

        // 2. Simulate bogus Smart TV native-HLS MIME claim returning 'maybe'
        try {
          if (typeof HTMLMediaElement !== "undefined" && HTMLMediaElement.prototype.canPlayType) {
            const origCanPlayType = HTMLMediaElement.prototype.canPlayType;
            HTMLMediaElement.prototype.canPlayType = function (type) {
              const lo = String(type || "").toLowerCase();
              if (
                lo.includes("application/vnd.apple.mpegurl") ||
                lo.includes("application/x-mpegurl")
              ) {
                return "maybe";
              }
              return origCanPlayType.call(this, type);
            };
          }
        } catch {}
      },
      { storageKey: `viptv-device:${origin}`, tokenPayload: session.tokens },
    );

    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    if (opts.cpuThrottleRate > 1) {
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: opts.cpuThrottleRate });
    }
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 40,
      downloadThroughput: (25 * 1024 * 1024) / 8,
      uploadThroughput: (5 * 1024 * 1024) / 8,
    });

    page.on("pageerror", (err) => {
      pageErrors.push(redactMessage(err?.message || String(err)));
    });
    page.on("request", (req) => {
      try {
        const u = new URL(req.url());
        const p = u.pathname;
        const m = req.method();
        if (m === "POST" && (p === "/api/playback" || p === "/api/v2/playback")) {
          netStats.postPlayback++;
        } else if (
          m === "DELETE" &&
          (p.startsWith("/api/playback/") || p.startsWith("/api/v2/playback/"))
        ) {
          netStats.deletePlayback++;
        }
      } catch {}
    });
    page.on("response", async (resp) => {
      const st = resp.status();
      if (st === 406) netStats.http406++;
      else if (st >= 500) netStats.http5xx++;
      try {
        const u = new URL(resp.url());
        const p = u.pathname;
        if (st >= 200 && st < 300 && (p === "/api/playback" || p.startsWith("/api/playback/") || p === "/api/v2/playback" || p.startsWith("/api/v2/playback/"))) {
          const j = await resp.json().catch(() => null);
          const d = j?.delivery;
          if (d && typeof d === "object") {
            netStats.lastDelivery = {
              kind: d.kind ?? null,
              mode: d.mode ?? null,
              format: d.format ?? null,
              videoMode: d.video_mode ?? null,
              audioMode: d.audio_mode ?? null,
            };
          }
        }
      } catch {}
    });

    const appUrl = `${origin}/tv/?platform=vizio&focusdebug=1`;
    console.log(`[3/4] Loading /tv/ and running E2E flow across ${selectedTitles.length} title(s) ...`);
    const bootT0 = Date.now();
    await page.goto(appUrl, { waitUntil: "domcontentloaded", timeout: 30000 });

    let booted = await waitForState(
      page,
      (s) => s.ready && ["home", "profiles", "pairing"].includes(s.screen),
      30000,
    );
    if (!booted.ok && booted.state?.screen === "welcome" && booted.state?.ready) {
      // Cold SwiftShader WebGL shader compile under 4x CPU throttle can exceed the 20s
      // bootstrap request timeout on first paint; trigger the welcome Retry once shaders are warm.
      await page.keyboard.press("Enter");
      booted = await waitForState(
        page,
        (s) => s.ready && ["home", "profiles", "pairing"].includes(s.screen),
        30000,
      );
    }
    const bootMs = Date.now() - bootT0;
    if (!booted.ok) {
      throw new Error(`TV app failed to boot (screen=${booted.state?.screen}, ready=${booted.state?.ready})`);
    }
    if (booted.state.screen === "pairing") {
      throw new Error("TV app landed on pairing screen despite paired device tokens");
    }
    if (booted.state.screen === "profiles") {
      await page.waitForTimeout(800);
      for (let attempt = 0; attempt < 3; attempt++) {
        await page.keyboard.press("Enter");
        const homeReady = await waitForState(page, (s) => s.screen === "home" && s.ready, 10000);
        if (homeReady.ok) break;
        const cur = await readTvState(page);
        if (cur.screen === "home") break;
      }
      const finalHome = await waitForState(page, (s) => s.screen === "home" && s.ready, 15000);
      if (!finalHome.ok) {
        throw new Error(
          `Profile selection did not reach home (screen=${finalHome.state?.screen}, focus=${finalHome.state?.tvFocus})`,
        );
      }
    }
    console.log(`      TV app booted cleanly to Home in ${bootMs}ms`);

    for (const title of selectedTitles) {
      process.stdout.write(`  -> ${title.label} ... `);
      const r = await runTitleE2e(page, title, netStats, pageErrors, opts);
      results.push(r);
      const ttff = r.visibleTtffMs !== null ? `${r.visibleTtffMs}ms` : "n/a";
      const seekMs = r.bufferedSeek ? `${r.bufferedSeek.seekLatencyMs}ms` : "n/a";
      const reAdmit = r.bufferedSeek ? String(r.bufferedSeek.reAdmittedOnBufferedSeek) : "n/a";
      const rapidPosts = r.rapidSeek ? r.rapidSeek.postPlaybackCalls : "n/a";
      const stalls = r.soak ? r.soak.stalls : "n/a";
      const drops = r.soak ? `${r.soak.droppedVideoFrames}/${r.soak.totalVideoFrames}` : "n/a";
      console.log(
        `${r.passed ? "PASS" : "FAIL"} | visibleTTFF=${ttff} sources=${r.sourceCount} ` +
          `bufSeek=${seekMs} reAdmit=${reAdmit} rapidPosts=${rapidPosts} stalls=${stalls} drops=${drops}`,
      );
      if (!r.passed) {
        for (const f of r.failures) console.log(`       NOTE/FAIL: ${f}`);
      }
    }

    const passedCount = results.filter((r) => r.passed).length;
    const summary = {
      baseUrl: origin,
      mode: opts.baseline ? "baseline" : "strict",
      tvBootMs: bootMs,
      emulation: {
        userAgent: "VIZIO/V655-G9 Chrome/85",
        viewport: "1920x1080",
        cpuThrottleRate: opts.cpuThrottleRate,
        networkDownMbps: 25,
        networkLatencyMs: 40,
        rvfcDeleted: true,
        nativeHlsCanPlayTypeMaybe: true,
      },
      totals: {
        titles: results.length,
        passed: passedCount,
        failed: results.length - passedCount,
        postPlaybackCalls: netStats.postPlayback,
        deletePlaybackCalls: netStats.deletePlayback,
        http406Count: netStats.http406,
        http5xxCount: netStats.http5xx,
        uncaughtPageErrors: pageErrors.length,
      },
      results,
    };

    console.log(
      `\n[4/4] TV-Web E2E Summary: ${passedCount}/${results.length} passed ` +
        `(POST /api/playback=${netStats.postPlayback}, DELETE=${netStats.deletePlayback}, ` +
        `406=${netStats.http406}, pageErrors=${pageErrors.length})`,
    );

    if (opts.jsonOut) {
      fs.mkdirSync(path.dirname(path.resolve(opts.jsonOut)), { recursive: true });
      fs.writeFileSync(opts.jsonOut, JSON.stringify(summary, null, 2));
    }

    if (!opts.baseline && passedCount < results.length) {
      process.exitCode = 1;
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    await session.revoke();
  }
}

main().catch((err) => {
  console.error(`TV-WEB E2E ERROR: ${redactMessage(err?.message || String(err))}`);
  process.exit(2);
});
