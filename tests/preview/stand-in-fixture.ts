import type { Page } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { installRemoteBackend } from "./remote-backend";

export const STAND_IN_FIXTURE_ROOT = resolve("tests/fixtures/stand-in");

export interface StandInFixtureOptions {
  savedPositionMillis?: number;
  runtimeMinutes?: number | null;
  auto?: boolean;
  clipStreamId?: string | null;
  clipSeconds?: number;
  clipMedia?: string;
  clipStreamIds?: string[];
  lateStandIn?: boolean;
  realSeconds?: number;
  realMedia?: string;
  growing?: boolean;
  season?: number;
}

export async function installStandInBackend(page: Page, origin: string, options: StandInFixtureOptions = {}) {
  const clips = STAND_IN_FIXTURE_ROOT;
  const fixture = await installRemoteBackend(page, origin, { media: true, episodeFlow: true });
  const savedPositionMillis = options.savedPositionMillis ?? 0;
  const runtimeMinutes = options.runtimeMinutes === undefined ? 24 : options.runtimeMinutes;
  const season = options.season ?? 1;
  const series = fixture.cards[0];

  const admissions: { streamId: string; body: any }[] = [];
  const calls: { method: string; path: string; body: any }[] = [];
  const writes: { path: string; method: string; body: any }[] = [];
  const leases = new Map<string, any>();
  let leaseCount = 0;

  const episodeCard = (number: number, resume: boolean) => ({
    ...series,
    identity: {
      kind: "series", id: season === 0 ? `episode-special-${number}` : `episode-${number}`, ids: [],
      episode: { order: "aired", season, episode: number },
    },
    parent_identity: series.identity,
    title: `Episode ${number}`,
    subtitle: season === 0 ? `Special ${number}` : `S1 E${number}`,
    progress: resume ? (savedPositionMillis / 1000) / ((runtimeMinutes ?? 24) * 60) : 0,
    metadata: {
      ...(series.metadata ?? { genres: [] }),
      runtime_minutes: runtimeMinutes ?? undefined,
    },
    view: {
      ...series.view!,
      saved: false,
      progress: null,
      preview: { background: null, caption: "", progress: null, action: "play" as const },
    },
  });

  await page.route("**/api/profiles/*/viewing-action", async route => {
    const body = route.request().postDataJSON() as any;
    const number = body?.card?.identity?.episode?.episode ?? 1;
    const resume = savedPositionMillis > 0 && number === 1 && body?.restart !== true;
    await route.fulfill({
      json: {
        card: episodeCard(number, resume),
        label: resume ? "Resume" : "Play",
        resume,
        source_selection: options.auto ? "best" : "ask",
        ...(resume ? { resume_position_millis: savedPositionMillis } : {}),
      },
    });
  });

  await page.route("**/media/standin/**", async route => {
    const url = new URL(route.request().url());
    const relative = decodeURIComponent(url.pathname.split("/media/standin/")[1] ?? "");
    if (!relative || relative.includes("..")) return route.abort();
    const file = relative.endsWith("segment.ts")
      ? resolve(clips, "segment.bin")
      : resolve(clips, relative);
    if (!existsSync(file)) return route.abort();
    await route.fulfill({
      body: readFileSync(file),
      contentType: relative.endsWith(".m3u8") ? "application/vnd.apple.mpegurl"
        : relative.endsWith(".mp4") ? "video/mp4" : "video/mp2t",
    });
  });

  await page.route("**/api/playback**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    let body: any = null;
    if (request.method() !== "GET" && request.method() !== "DELETE") {
      try { body = request.postDataJSON(); } catch { body = null; }
    }
    if (path === "/api/playback" && request.method() === "POST") {
      admissions.push({ streamId: body.stream_id, body });
      const leaseId = `standin-playback-${++leaseCount}`;
      const requested = Number(body.position) || 0;
      const clipIds = new Set(options.clipStreamIds ?? (options.clipStreamId === null ? [] : [options.clipStreamId ?? "stream-0"]));
      const isClip = clipIds.has(body.stream_id);
      const clipSeconds = options.clipSeconds ?? 30;
      const realSeconds = options.realSeconds ?? 1440;
      const realMedia = options.realMedia ?? (realSeconds <= 180 ? "episode180" : "episode1440");
      const clipMedia = options.clipMedia ?? "clip30";
      const growing = options.growing === true;
      const delivery = isClip
        ? options.lateStandIn
          ? {
              kind: "direct", url: `${origin}/media/standin/clip30.mp4`, format: "mp4", container: "mp4",
              position: 0, timeline_offset_seconds: requested,
            }
          : {
              kind: "gateway", url: `${origin}/media/standin/${clipMedia}/index.m3u8`, format: "hls",
              position: 0, timeline_offset_seconds: requested,
              ...(growing ? {} : { duration: clipSeconds }),
            }
        : {
            kind: "gateway", url: `${origin}/media/standin/${realMedia}/index.m3u8`, format: "hls",
            position: requested, timeline_offset_seconds: 0,
            ...(growing ? {} : { duration: realSeconds }),
          };
      const lease = {
        id: leaseId,
        status: "ready",
        actions: {
          pause: true, seek: true, restart: true, change_source: true,
          episodes: true, next_episode: true, tracks: false, subtitle_style: false, report_progress: true,
        },
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        renew_after_seconds: 1,
        delivery,
      };
      leases.set(leaseId, lease);
      await route.fulfill({ json: lease });
      return;
    }
    if (path.startsWith("/api/playback/")) {
      calls.push({ method: request.method(), path, body });
      const leaseId = path.split("/")[3];
      const stored = leases.get(leaseId);
      if (path.endsWith("/heartbeat")) {
        if (!stored) return route.fulfill({ status: 404, json: { error: "not_found" } });
        const renewed = { ...stored, expires_at: Math.floor(Date.now() / 1000) + 3600 };
        leases.set(leaseId, renewed);
        return route.fulfill({ json: renewed });
      }
      if (path.endsWith("/first-frame") || path.endsWith("/progress") || path.endsWith("/stop")) {
        return route.fulfill({ json: { status: "ok" } });
      }
      if (path.endsWith("/segments")) return route.fulfill({ json: { segments: [] } });
      if (request.method() === "DELETE") {
        leases.delete(leaseId);
        return route.fulfill({ json: { status: "released" } });
      }
      return route.fulfill({ json: stored ?? { id: leaseId, status: "ready" } });
    }
    return route.fallback();
  });

  await page.route("**/api/profiles/*/progress", async route => {
    const body = route.request().postDataJSON?.() ?? null;
    writes.push({ path: new URL(route.request().url()).pathname, method: route.request().method(), body });
    await route.fulfill({ json: { completed: false } });
  });
  await page.route("**/api/profiles/*/playback-events", async route => {
    const body = route.request().postDataJSON?.() ?? null;
    writes.push({ path: new URL(route.request().url()).pathname, method: route.request().method(), body });
    await route.fulfill({ json: { state: "recorded" } });
  });

  return { fixture, admissions, calls, writes, leases };
}
