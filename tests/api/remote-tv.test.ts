import { describe, it, expect, vi } from "vitest";
import {
  originFields,
  playbackFailureStatus,
  RemoteTvApi,
  requestUuid,
  RemoteError,
  type SessionStore,
} from "../../src/tv-solid/remote/api";
import type { PlaybackClientCapabilities } from "../../src/tv-solid/platform/playback-capabilities";
import type { Tokens, Card } from "../../src/tv-solid/remote/types";
const response = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
it("retiring a profile rejects an in-flight response even without an AbortSignal", async () => {
  let finish!: (value: Response) => void;
  const api = new RemoteTvApi(
    "https://example.test",
    store(),
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  api.profile = "1";
  const pending = api.call("/api/discover");
  const rejected = expect(pending).rejects.toMatchObject({
    name: "AbortError",
  });
  api.retireProfile();
  finish(response({ cards: [card] }));
  await rejected;
  expect(api.profile).toBe("");
});
function store(
  initial: Tokens | null = { accessToken: "old", refreshToken: "refresh-old" },
) {
  let value = initial;
  return {
    load: vi.fn(async () => value),
    save: vi.fn(async (tokens: Tokens) => {
      value = tokens;
    }),
    clear: vi.fn(async () => {
      value = null;
    }),
  } satisfies SessionStore;
}
const card: Card = {
  identity: { kind: "movie", id: "title", ids: [] },
  provider_id: "stremio",
  title: "Title",
  badges: [],
};
it.each(["web", "tizen", "vizio", "webos", "roku"] as const)(
  "reports the %s platform in decoder admission facts",
  async (platform) => {
    const fetcher = vi.fn(async () =>
      response({
        id: "lease",
        status: "ready",
        expires_at: Math.floor(Date.now() / 1000) + 60,
        renew_after_seconds: 20,
        delivery: {
          kind: "gateway",
          url: "https://media.example/video.m3u8",
          format: "hls",
        },
      }),
    );
    const api = new RemoteTvApi(
      "https://example.test",
      store(),
      fetcher,
      platform,
    );
    await api.admit(
      { id: "server-source" },
      false,
      new AbortController().signal,
    );
    const calls = fetcher.mock.calls as unknown as [
      RequestInfo | URL,
      RequestInit,
    ][];
    const body = JSON.parse(calls[0][1].body as string);
    expect(body.client.platform).toBe(platform);
    expect(body.client.native_torrent).toBeUndefined();
  },
);
it("stops reading an oversized streamed response before allocating the whole body", async () => {
  let pulls = 0,
    cancelled = false;
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        pulls++;
        controller.enqueue(new Uint8Array(64 * 1024).fill(32));
        if (pulls === 100) controller.close();
      },
      cancel() {
        cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
  const body = new Response(stream);
  const api = new RemoteTvApi(
    "https://example.test",
    store(),
    vi.fn(async () => body),
  );
  await expect(api.call("/api/bootstrap")).rejects.toMatchObject({
    code: "invalid_response",
  });
  expect(cancelled).toBe(true);
  expect(pulls).toBeLessThanOrEqual(65);
});

it("decodes UTF-8 split across streamed chunks without changing snapshot text", async () => {
  const bytes = new TextEncoder().encode(
    JSON.stringify({ title: "映画 · Épisodes" }),
  );
  let offset = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset < bytes.length)
        controller.enqueue(bytes.slice(offset, ++offset));
      else controller.close();
    },
  });
  const api = new RemoteTvApi(
    "https://example.test",
    store(),
    vi.fn(async () => new Response(stream)),
  );
  await expect(api.call("/api/bootstrap")).resolves.toEqual({
    title: "映画 · Épisodes",
  });
});
describe("server-only TV transport", () => {
  it("requires an HTTPS origin and rejects API URL escapes", async () => {
    expect(() => new RemoteTvApi("http://example.test", store())).toThrow();
    const api = new RemoteTvApi("https://example.test", store(), vi.fn());
    await expect(api.call("https://other.test/api")).rejects.toThrow(
      "Invalid API path",
    );
  });
  it("coalesces concurrent refreshes and retries with the rotated bearer", async () => {
    const storage = store();
    let rotations = 0;
    const fetcher = vi.fn(
      async (url: RequestInfo | URL, init?: RequestInit) => {
        if (String(url).endsWith("/refresh")) {
          rotations++;
          await Promise.resolve();
          return response({
            access_token: "new",
            refresh_token: "refresh-new",
          });
        }
        return (init?.headers as Record<string, string>).Authorization ===
          "Bearer new"
          ? response({ ok: true })
          : response({}, 401);
      },
    );
    const api = new RemoteTvApi("https://example.test", storage, fetcher);
    await api.restore();
    expect(
      await Promise.all([api.call("/api/one"), api.call("/api/two")]),
    ).toEqual([{ ok: true }, { ok: true }]);
    expect(rotations).toBe(1);
    expect(storage.save).toHaveBeenCalledTimes(1);
  });
  it("retains a consumed rotation when persistence fails and never reloads its old grant", async () => {
    const storage = store();
    storage.save.mockRejectedValue(new DOMException("Full", "QuotaExceededError"));
    const refreshed: string[] = [];
    let validAccess = "";
    const fetcher = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      if (String(url).endsWith("/refresh")) {
        refreshed.push(JSON.parse(String(init?.body)).refresh_token);
        validAccess = `access-${refreshed.length}`;
        return response({
          access_token: validAccess,
          refresh_token: `refresh-${refreshed.length}`,
        });
      }
      const bearer = (init?.headers as Record<string, string>).Authorization;
      return validAccess && bearer === `Bearer ${validAccess}`
        ? response({ ok: true }) : response({}, 401);
    });
    const api = new RemoteTvApi("https://example.test", storage, fetcher);
    await api.restore();
    await expect(api.call("/api/one")).resolves.toEqual({ ok: true });
    // Expire the current access token independently of the unchanged durable grant.
    validAccess = "expired";
    expect(await api.restore()).toBe(true);
    await expect(api.call("/api/two")).resolves.toEqual({ ok: true });
    expect(refreshed).toEqual(["refresh-old", "refresh-1"]);
    expect(await storage.load()).toMatchObject({ refreshToken: "refresh-old" });
    expect(storage.clear).not.toHaveBeenCalled();
  });
  it("retries an unsaved rotation on the next authenticated request", async () => {
    const storage = store();
    storage.save.mockRejectedValueOnce(new DOMException("Full", "QuotaExceededError"));
    const api = new RemoteTvApi("https://example.test", storage, async (url, init) => {
      if (String(url).endsWith("/refresh"))
        return response({ access_token: "next", refresh_token: "refresh-next" });
      return (init?.headers as Record<string, string>).Authorization === "Bearer next"
        ? response({ ok: true }) : response({}, 401);
    });
    await api.restore();
    await expect(api.call("/api/one")).resolves.toEqual({ ok: true });
    expect(await storage.load()).toMatchObject({ refreshToken: "refresh-old" });
    await expect(api.call("/api/two")).resolves.toEqual({ ok: true });
    expect(await storage.load()).toMatchObject({ refreshToken: "refresh-next" });
    expect(storage.save).toHaveBeenCalledTimes(2);
  });
  it("preserves durable authentication when refresh fails transiently", async () => {
    const storage = store();
    const api = new RemoteTvApi(
      "https://example.test",
      storage,
      vi.fn(async (url) =>
        String(url).endsWith("/refresh")
          ? response({}, 503)
          : response({}, 401),
      ),
    );
    await api.restore();
    await expect(api.call("/api/bootstrap")).rejects.toBeInstanceOf(
      RemoteError,
    );
    expect(storage.clear).not.toHaveBeenCalled();
  });
  it("clears rejected refresh credentials but does not erase them on denied sign-out", async () => {
    const storage = store();
    const api = new RemoteTvApi(
      "https://example.test",
      storage,
      vi.fn(async () => response({}, 403)),
    );
    await api.restore();
    await expect(api.signOut()).rejects.toMatchObject({ status: 403 });
    expect(storage.clear).not.toHaveBeenCalled();
    const rejected = new RemoteTvApi(
      "https://example.test",
      storage,
      vi.fn(async () => response({}, 401)),
    );
    await rejected.restore();
    await expect(rejected.call("/api/bootstrap")).rejects.toMatchObject({
      status: 401,
    });
    expect(storage.clear).toHaveBeenCalledTimes(1);
  });
  it("signs out only this TV with the auth endpoint's required JSON request", async () => {
    const storage = store();
    const requests: Request[] = [];
    let acknowledge!: (response: Response) => void;
    const acknowledged = new Promise<Response>((resolve) => { acknowledge = resolve; });
    const api = new RemoteTvApi("https://example.test", storage, async (url, init) => {
      const request = new Request(url, {
        method: init?.method,
        headers: init?.headers,
        body: init?.body,
      });
      requests.push(request);
      if (request.headers.get("Content-Type") !== "application/json")
        return response({ error_code: "json_required" }, 415);
      expect(await request.json()).toEqual({});
      return acknowledged;
    });
    await api.restore();
    api.profile = "3";
    const pending = api.signOut();
    expect(storage.clear).not.toHaveBeenCalled();
    expect(api.profile).toBe("3");
    acknowledge(response({ ok: true }));
    await pending;
    expect(requests).toHaveLength(1);
    expect(new URL(requests[0].url).pathname).toBe("/api/auth/logout");
    expect(requests[0].method).toBe("POST");
    expect(requests[0].headers.get("Authorization")).toBe("Bearer old");
    expect(storage.clear).toHaveBeenCalledTimes(1);
    expect(api.profile).toBe("");
  });
  it("passes explicit intent to the server without deriving an episode or resume offset", async () => {
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        response({
          card,
          label: "Resume",
          resume: true,
          source_selection: "best",
        }),
    );
    const api = new RemoteTvApi("https://example.test", store(), fetcher);
    api.profile = "3";
    const result = await api.titleAction(card);
    expect(result.resume).toBe(true);
    expect(fetcher.mock.calls[0]?.[0]).toBe(
      "https://example.test/api/profiles/3/viewing-action",
    );
    expect(
      JSON.parse(
        (fetcher.mock.calls[0] as unknown as [string, RequestInit])[1]
          .body as string,
      ),
    ).toEqual({ card, restart: false });
  });
  it("preserves server source ranking and cancels an unfinished discovery", async () => {
    const calls: string[] = [];
    const controller = new AbortController();
    const fetcher = vi.fn(
      async (url: RequestInfo | URL, _init?: RequestInit) => {
        const path = new URL(String(url)).pathname;
        calls.push(path);
        if (path === "/api/streams") return response({ id: "job" });
        if (path.endsWith("/source-ranking"))
          return response({ streams: [{ id: "b" }, { id: "a" }] });
        return response({
          events: [{ streams: [{ id: "a" }, { id: "b" }] }],
          done: false,
        });
      },
    );
    const api = new RemoteTvApi("https://example.test", store(), fetcher);
    api.profile = "1";
    let ranked: string[] = [];
    await expect(
      api.sources(
        card,
        (value) => {
          ranked = value.map((s) => s.id);
          controller.abort();
        },
        controller.signal,
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(ranked).toEqual(["b", "a"]);
    expect(
      fetcher.mock.calls.some(([, init]) => init?.method === "DELETE"),
    ).toBe(true);
  });
  it("releases ambiguous playback admission using its request id", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const api = new RemoteTvApi(
      "https://example.test",
      store(),
      vi.fn(async (url, init) => {
        calls.push({ url: String(url), init });
        if (init?.method === "POST") throw new TypeError("Network failed");
        return response({});
      }),
    );
    await expect(
      api.admit({ id: "source" }, true, new AbortController().signal),
    ).rejects.toThrow("Network failed");
    expect(calls[1].url).toMatch(/\/api\/playback-requests\//);
    expect(calls[1].init?.method).toBe("DELETE");
    const request = JSON.parse(calls[0].init?.body as string);
    expect(request.client.can_play_direct).toBe(false);
    expect(request.client.native_torrent).toBeUndefined();
    expect(request.resume).toBe(true);
  });
  it("mints a new request id for each playback admission", async () => {
    const bodies: Record<string, unknown>[] = [];
    const api = new RemoteTvApi(
      "https://example.test",
      store(),
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const path = new URL(String(url)).pathname;
        if (init?.method === "POST" && path === "/api/playback") {
          bodies.push(JSON.parse(init.body as string));
          return response({
            id: `lease-${bodies.length}`,
            status: "ready",
            expires_at: Math.floor(Date.now() / 1000) + 60,
            renew_after_seconds: 20,
            delivery: {
              kind: "gateway",
              url: "https://media.example/video.m3u8",
              format: "hls",
            },
          });
        }
        return response({});
      }),
    );
    await api.admit({ id: "source" }, false, new AbortController().signal, 12);
    await api.admit({ id: "source" }, false, new AbortController().signal, 42);
    expect(bodies).toHaveLength(2);
    expect(typeof bodies[0].request_id).toBe("string");
    expect(bodies[1].request_id).not.toBe(bodies[0].request_id);
    expect(bodies[1].position).toBe(42);
  });
  it("never follows a media capability for lease control", async () => {
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        response({
          id: "lease",
          status: "ready",
          renew_after_seconds: 20,
          delivery: { kind: "gateway", url: "http://insecure.test/media" },
        }),
    );
    const api = new RemoteTvApi("https://example.test", store(), fetcher);
    await expect(
      api.admit({ id: "source" }, true, new AbortController().signal),
    ).rejects.toMatchObject({ code: "invalid_delivery" });
    expect(
      fetcher.mock.calls.every(([url]) =>
        String(url).startsWith("https://example.test/api/"),
      ),
    ).toBe(true);
  });
});

it.each([200, 401, 403, 409, 503])(
  "rejects a late HTTP %i response from a retired profile scope",
  async (status) => {
    let resolveSlow!: (value: Response) => void;
    const fetcher = vi.fn(async (url: RequestInfo | URL) =>
      String(url).endsWith("/slow")
        ? new Promise<Response>((resolve) => {
            resolveSlow = resolve;
          })
        : String(url).endsWith("/bootstrap")
          ? response({
              contract_version: 3,
              identity: { profile_id: "2" },
              profile_management: { profiles: [] },
            })
          : response({}),
    );
    const api = new RemoteTvApi("https://example.test", store(), fetcher);
    await api.restore();
    const pending = api.call("/api/slow");
    const rejected = expect(pending).rejects.toMatchObject({
      name: "AbortError",
    });
    await api.selectProfile("2");
    resolveSlow(response({ private: "old-profile" }, status));
    await rejected;
  },
);

it("ignores a failed refresh after its initiating profile is retired", async () => {
  let finishRefresh!: (value: Response) => void;
  let started!: () => void;
  const refreshStarted = new Promise<void>((resolve) => {
    started = resolve;
  });
  const storage = store();
  const api = new RemoteTvApi(
    "https://example.test",
    storage,
    vi.fn(async (url) => {
      const path = new URL(String(url)).pathname;
      if (path === "/api/slow") return response({}, 401);
      if (path.endsWith("/refresh"))
        return new Promise<Response>((resolve) => {
          finishRefresh = resolve;
          started();
        });
      if (path.endsWith("/bootstrap"))
        return response({
          contract_version: 3,
          identity: { profile_id: "2" },
          profile_management: { profiles: [] },
        });
      return response({});
    }),
  );
  await api.restore();
  const pending = api.call("/api/slow");
  const assertion = expect(pending).rejects.toMatchObject({
    name: "AbortError",
  });
  await refreshStarted;
  await api.selectProfile("2");
  finishRefresh(response({}, 503));
  await assertion;
  expect(storage.clear).not.toHaveBeenCalled();
  expect(api.profile).toBe("2");
});

it("persists a consumed refresh rotation across a profile change while rejecting its old data request", async () => {
  let finishRefresh!: (value: Response) => void;
  let started!: () => void;
  const refreshStarted = new Promise<void>((resolve) => {
    started = resolve;
  });
  const storage = store();
  const api = new RemoteTvApi(
    "https://example.test",
    storage,
    vi.fn(async (url) => {
      const path = new URL(String(url)).pathname;
      if (path === "/api/slow") return response({}, 401);
      if (path.endsWith("/refresh"))
        return new Promise<Response>((resolve) => {
          finishRefresh = resolve;
          started();
        });
      if (path.endsWith("/bootstrap"))
        return response({
          contract_version: 3,
          identity: { profile_id: "2" },
          profile_management: { profiles: [] },
        });
      return response({});
    }),
  );
  await api.restore();
  const assertion = expect(api.call("/api/slow")).rejects.toMatchObject({
    name: "AbortError",
  });
  await refreshStarted;
  await api.selectProfile("2");
  finishRefresh(
    response({
      access_token: "rotated",
      refresh_token: "consumed-old-replacement",
    }),
  );
  await assertion;
  expect(await storage.load()).toMatchObject({
    accessToken: "rotated",
    refreshToken: "consumed-old-replacement",
  });
});

it.each([200, 401])(
  "a retired authentication session's HTTP %i refresh cannot overwrite a new pairing grant",
  async (status) => {
    let finishRefresh!: (value: Response) => void;
    let started!: () => void;
    const refreshStarted = new Promise<void>((resolve) => {
      started = resolve;
    });
    const storage = store();
    const api = new RemoteTvApi(
      "https://example.test",
      storage,
      vi.fn(async (url) => {
        const path = new URL(String(url)).pathname;
        if (path.endsWith("/refresh"))
          return new Promise<Response>((resolve) => {
            finishRefresh = resolve;
            started();
          });
        if (path.endsWith("/token"))
          return response({
            access_token: "new-session",
            refresh_token: "new-session-refresh",
          });
        return response({}, 401);
      }),
    );
    await api.restore();
    const assertion = expect(api.call("/api/slow")).rejects.toMatchObject({
      name: "AbortError",
    });
    await refreshStarted;
    await api.claim("pairing-code");
    finishRefresh(
      response(
        { access_token: "retired-session", refresh_token: "retired-refresh" },
        status,
      ),
    );
    await assertion;
    expect(await storage.load()).toMatchObject({
      accessToken: "new-session",
      refreshToken: "new-session-refresh",
    });
    expect(storage.clear).not.toHaveBeenCalled();
  },
);

it("ignores a failed request from an aborted navigation even when the transport has already received it", async () => {
  let finish!: (value: Response) => void;
  const api = new RemoteTvApi(
    "https://example.test",
    store(),
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    ),
  );
  const scope = new AbortController();
  const pending = api.call("/api/catalog", "GET", undefined, scope.signal);
  const assertion = expect(pending).rejects.toMatchObject({
    name: "AbortError",
  });
  scope.abort();
  finish(response({}, 403));
  await assertion;
});

it("cancels a view immediately while its shared refresh finishes and persists independently", async () => {
  let finish!: (value: Response) => void, started!: () => void;
  const began = new Promise<void>((resolve) => {
    started = resolve;
  });
  const storage = store(),
    scope = new AbortController();
  const api = new RemoteTvApi(
    "https://example.test",
    storage,
    vi.fn(async (url) => {
      if (String(url).endsWith("/refresh"))
        return new Promise<Response>((resolve) => {
          finish = resolve;
          started();
        });
      return response({}, 401);
    }),
  );
  await api.restore();
  const assertion = expect(
    api.call("/api/old-view", "GET", undefined, scope.signal),
  ).rejects.toMatchObject({ name: "AbortError" });
  await began;
  scope.abort();
  await assertion;
  finish(
    response({ access_token: "rotated", refresh_token: "rotated-refresh" }),
  );
  await vi.waitFor(() => expect(storage.save).toHaveBeenCalledOnce());
  expect(await storage.load()).toMatchObject({
    refreshToken: "rotated-refresh",
  });
}, 1000);
it("consumes the Live action and server ranking without inventing a discovery job", async () => {
  const action = {
    card,
    label: "Watch live",
    resume: false,
    source_selection: "best",
  };
  const fetcher = vi.fn(async (url: RequestInfo | URL) =>
    String(url).endsWith("/source-ranking")
      ? response({
          streams: [{ id: "live-b" }, { id: "live-a" }],
          best_match_id: "live-a",
          quality_filters: [],
          total: 2,
        })
      : response({
          streams: [{ id: "live-a" }, { id: "live-b" }],
          live: true,
          action,
        }),
  );
  const api = new RemoteTvApi("https://example.test", store(), fetcher);
  api.profile = "1";
  const publish = vi.fn();
  expect(
    await api.sources(card, publish, new AbortController().signal, "channel"),
  ).toEqual([{ id: "live-b", live: true }, { id: "live-a", live: true }]);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(publish.mock.calls[0][1]).toMatchObject({
    action,
    best_match_id: "live-a",
  });
  expect(publish.mock.calls[0][0].every((source: { live?: boolean }) => source.live === true)).toBe(true);
  expect(fetcher.mock.calls.map(([url]) => String(url))).toEqual([
    "https://example.test/api/profiles/1/live/channel/sources",
    "https://example.test/api/profiles/1/source-ranking",
  ]);
});

it("ranks a large source set in bounded batches and merges the pages", async () => {
  const batches: string[][] = [];
  const fetcher = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    const ids = JSON.parse(String(init?.body ?? "{}")).ids as string[];
    batches.push(ids);
    return response({
      streams: ids.map((id) => ({ id, quality_height: 1080 })),
      best_match_id: ids[0],
      quality_filters: [{ height: 1080, label: "1080p", count: ids.length }],
      total: ids.length,
    });
  });
  const api = new RemoteTvApi("https://example.test", store(), fetcher);
  api.profile = "1";
  const ids = Array.from({ length: 900 }, (_, index) => `id-${index}`);
  const page = await api.rankSources(ids, 1080);
  expect(batches).toHaveLength(4);
  expect(batches.every((batch) => batch.length <= 400)).toBe(true);
  expect(page.streams).toHaveLength(900);
  expect(page.best_match_id).toBe("id-0");
  expect(page.total).toBe(900);
  expect(page.quality_filters).toEqual([
    { height: 1080, label: "1080p", count: 900 },
  ]);
});

it("does not invent a Live resume or selection policy for an older response", async () => {
  const api = new RemoteTvApi("https://example.test", store(), async () =>
    response({ streams: [{ id: "live-a" }], live: true }),
  );
  api.profile = "1";
  const publish = vi.fn();
  await expect(
    api.sources(card, publish, new AbortController().signal, "channel"),
  ).rejects.toMatchObject({ code: "unsupported_live_action" });
  expect(publish).not.toHaveBeenCalled();
});

it("release has an independent deadline while shared authentication refresh continues", async () => {
  vi.useFakeTimers();
  try {
    let rotate!: (response: Response) => void;
    const storage = store();
    const fetcher = vi.fn(async (url: RequestInfo | URL) =>
      String(url).endsWith("/refresh")
        ? new Promise<Response>((resolve) => {
            rotate = resolve;
          })
        : response({}, 401),
    );
    const api = new RemoteTvApi("https://example.test", storage, fetcher);
    await api.restore();
    let released = false;
    const task = api.release("/api/playback/old").then(() => {
      released = true;
    });
    await vi.advanceTimersByTimeAsync(5000);
    await task;
    expect(released).toBe(true);
    expect(storage.clear).not.toHaveBeenCalled();
    rotate(response({ access_token: "new", refresh_token: "rotated" }));
    await vi.advanceTimersByTimeAsync(0);
    expect(storage.save).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});

it("creates secure request ids on Chrome 87 without randomUUID", () => {
  const original = globalThis.crypto;
  try {
    vi.stubGlobal("crypto", {
      getRandomValues: original.getRandomValues.bind(original),
    });
    expect(requestUuid()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(requestUuid()).not.toBe(requestUuid());
  } finally {
    vi.unstubAllGlobals();
  }
});
it("keeps metadata lookup selectors free of artwork and long synopsis fields", async () => {
  const fetcher = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
    response({}),
  );
  const api = new RemoteTvApi("https://example.test", store(), fetcher);
  const origin = {
    provider_id: "stremio",
    connection_id: "addon:1",
    incarnation: "a".repeat(32),
  };
  await api.detail({
    ...card,
    metadata_origin: origin,
    description: "Long synopsis ".repeat(1000),
    landscape: "https://images.example/private-path.jpg",
  });
  const url = new URL(String(fetcher.mock.calls[0][0]));
  const selector = JSON.parse(url.searchParams.get("card")!);
  expect(selector.identity).toEqual(card.identity);
  expect(selector.metadata_origin).toEqual(origin);
  expect(selector.description).toBeUndefined();
  expect(selector.landscape).toBeUndefined();
  expect(url.href.length).toBeLessThan(1500);
});

it("Live pages require an opaque server snapshot and retain it unchanged", async () => {
  const fetcher = vi.fn(async (_input: RequestInfo | URL) =>
    response({
      channels: [],
      groups: [],
      complete: true,
      availability: "Available",
    }),
  );
  const api = new RemoteTvApi("https://example.test", store(), fetcher);
  api.profile = "1";
  await expect(api.live()).rejects.toThrow("channel snapshot");
  fetcher.mockImplementation(async (input) => {
    const url = new URL(String(input));
    return response({
      snapshot_id: "server-owned-scope",
      channels: [],
      groups: [],
      complete: true,
      availability: "Available",
      paging: {
        origin: url.searchParams.get("offset"),
        limit: 40,
        page_size: 40,
        previous: null,
        next: null,
      },
    });
  });
  expect((await api.live()).snapshot_id).toBe("server-owned-scope");
  await api.live("10040", "news", undefined, "Large");
  const url = new URL(String(fetcher.mock.calls.at(-1)?.[0]));
  expect(url.searchParams.get("offset")).toBe("10040");
  expect(url.searchParams.get("search")).toBe("Large");
});

it("maps the Live Favourites group to the favourites query filter", async () => {
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    return response({
      snapshot_id: "server-scope",
      channels: [],
      groups: [],
      complete: true,
      availability: "Available",
      paging: { origin: url.searchParams.get("offset"), limit: 40, page_size: 40, previous: null, next: null },
    });
  });
  const api = new RemoteTvApi("https://example.test", store(), fetcher);
  api.profile = "1";
  await api.live("0", "__favorites__");
  const url = new URL(String(fetcher.mock.calls[0][0]));
  expect(url.searchParams.get("favorites")).toBe("true");
  expect(url.searchParams.get("group_id")).toBeNull();
});

it("copies server channel request limits and navigation budgets without cursor arithmetic", async () => {
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    return response({
      snapshot_id: "server-scope",
      channels: [],
      groups: [],
      complete: true,
      availability: "Available",
      next_cursor: "unused-legacy-value",
      paging: {
        origin: url.searchParams.get("offset"),
        limit: Number(url.searchParams.get("limit")),
        page_size: Number(url.searchParams.get("page_size")),
        previous: null,
        next: null,
      },
    });
  });
  const api = new RemoteTvApi("https://example.test", store(), fetcher);
  api.profile = "1";
  await api.live("4294967295", "server-group", undefined, "News", {
    limit: 2,
    page_size: 40,
  });
  const url = new URL(String(fetcher.mock.calls[0][0]));
  expect(Object.fromEntries(url.searchParams)).toEqual({
    offset: "4294967295",
    group_id: "server-group",
    search: "News",
    limit: "2",
    page_size: "40",
  });
});

it("rejects a late response from a retired profile scope", async () => {
  let resolveSlow!: (value: Response) => void;
  const fetcher = vi.fn(async (url: RequestInfo | URL) =>
    String(url).endsWith("/slow")
      ? new Promise<Response>((resolve) => {
          resolveSlow = resolve;
        })
      : String(url).endsWith("/bootstrap")
        ? response({
            contract_version: 3,
            identity: { profile_id: "2" },
            profile_management: { profiles: [] },
          })
        : response({}),
  );
  const api = new RemoteTvApi("https://example.test", store(), fetcher);
  await api.restore();
  const pending = api.call("/api/slow");
  const rejected = expect(pending).rejects.toMatchObject({
    name: "AbortError",
  });
  await api.selectProfile("2");
  resolveSlow(response({ private: "old-profile" }));
  await rejected;
});
it("consumes the Live action and server ranking without inventing a discovery job", async () => {
  const action = {
    card,
    label: "Watch live",
    resume: false,
    source_selection: "best",
  };
  const fetcher = vi.fn(async (url: RequestInfo | URL) =>
    String(url).endsWith("/source-ranking")
      ? response({
          streams: [{ id: "live-b" }, { id: "live-a" }],
          best_match_id: "live-a",
          quality_filters: [],
          total: 2,
        })
      : response({
          streams: [{ id: "live-a" }, { id: "live-b" }],
          live: true,
          action,
        }),
  );
  const api = new RemoteTvApi("https://example.test", store(), fetcher);
  api.profile = "1";
  const publish = vi.fn();
  expect(
    await api.sources(card, publish, new AbortController().signal, "channel"),
  ).toEqual([{ id: "live-b", live: true }, { id: "live-a", live: true }]);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(publish.mock.calls[0][1]).toMatchObject({
    action,
    best_match_id: "live-a",
  });
  expect(publish.mock.calls[0][0].every((source: { live?: boolean }) => source.live === true)).toBe(true);
  expect(fetcher.mock.calls.map(([url]) => String(url))).toEqual([
    "https://example.test/api/profiles/1/live/channel/sources",
    "https://example.test/api/profiles/1/source-ranking",
  ]);
});

it("does not invent a Live resume or selection policy for an older response", async () => {
  const api = new RemoteTvApi("https://example.test", store(), async () =>
    response({ streams: [{ id: "live-a" }], live: true }),
  );
  api.profile = "1";
  const publish = vi.fn();
  await expect(
    api.sources(card, publish, new AbortController().signal, "channel"),
  ).rejects.toMatchObject({ code: "unsupported_live_action" });
  expect(publish).not.toHaveBeenCalled();
});

it("creates secure request ids on Chrome 87 without randomUUID", () => {
  const original = globalThis.crypto;
  try {
    vi.stubGlobal("crypto", {
      getRandomValues: original.getRandomValues.bind(original),
    });
    expect(requestUuid()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(requestUuid()).not.toBe(requestUuid());
  } finally {
    vi.unstubAllGlobals();
  }
});
it("keeps metadata lookup selectors free of artwork and long synopsis fields", async () => {
  const fetcher = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
    response({}),
  );
  const api = new RemoteTvApi("https://example.test", store(), fetcher);
  const origin = {
    provider_id: "stremio",
    connection_id: "addon:1",
    incarnation: "a".repeat(32),
  };
  await api.detail({
    ...card,
    metadata_origin: origin,
    description: "Long synopsis ".repeat(1000),
    landscape: "https://images.example/private-path.jpg",
  });
  const url = new URL(String(fetcher.mock.calls[0][0]));
  const selector = JSON.parse(url.searchParams.get("card")!);
  expect(selector.identity).toEqual(card.identity);
  expect(selector.metadata_origin).toEqual(origin);
  expect(selector.description).toBeUndefined();
  expect(selector.landscape).toBeUndefined();
  expect(url.href.length).toBeLessThan(1500);
});

it("rejects a late response from a retired profile scope", async () => {
  let resolveSlow!: (value: Response) => void;
  const fetcher = vi.fn(async (url: RequestInfo | URL) =>
    String(url).endsWith("/slow")
      ? new Promise<Response>((resolve) => {
          resolveSlow = resolve;
        })
      : String(url).endsWith("/bootstrap")
        ? response({
            contract_version: 3,
            identity: { profile_id: "2" },
            profile_management: { profiles: [] },
          })
        : response({}),
  );
  const api = new RemoteTvApi("https://example.test", store(), fetcher);
  await api.restore();
  const pending = api.call("/api/slow");
  const rejected = expect(pending).rejects.toMatchObject({
    name: "AbortError",
  });
  await api.selectProfile("2");
  resolveSlow(response({ private: "old-profile" }));
  await rejected;
});
it("consumes the Live action and server ranking without inventing a discovery job", async () => {
  const action = {card,label:"Watch live",resume:false,source_selection:"best"};
  const fetcher = vi.fn(async (url: RequestInfo | URL) => String(url).endsWith('/source-ranking')
    ? response({streams:[{id:"live-b"},{id:"live-a"}],best_match_id:"live-a",quality_filters:[],total:2})
    : response({ streams: [{ id: "live-a" },{id:"live-b"}], live: true, action }),
  );
  const api = new RemoteTvApi("https://example.test", store(), fetcher);
  api.profile = "1";
  const publish=vi.fn();
  expect(
    await api.sources(card, publish, new AbortController().signal, "channel"),
  ).toEqual([{ id: "live-b", live: true },{id:"live-a", live: true}]);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(publish.mock.calls[0][1]).toMatchObject({action,best_match_id:"live-a"});
  expect(fetcher.mock.calls.map(([url])=>String(url))).toEqual(['https://example.test/api/profiles/1/live/channel/sources','https://example.test/api/profiles/1/source-ranking']);
});

it("does not invent a Live resume or selection policy for an older response", async () => {
  const api=new RemoteTvApi('https://example.test',store(),async()=>response({streams:[{id:'live-a'}],live:true}));
  api.profile='1';
  const publish=vi.fn();
  await expect(api.sources(card,publish,new AbortController().signal,'channel')).rejects.toMatchObject({code:'unsupported_live_action'});
  expect(publish).not.toHaveBeenCalled();
});

it("creates secure request ids on Chrome 87 without randomUUID", () => {
  const original = globalThis.crypto;
  try {
    vi.stubGlobal("crypto", {
      getRandomValues: original.getRandomValues.bind(original),
    });
    expect(requestUuid()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(requestUuid()).not.toBe(requestUuid());
  } finally {
    vi.unstubAllGlobals();
  }
});
it("keeps metadata lookup selectors free of artwork and long synopsis fields", async () => {
  const fetcher = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
    response({}),
  );
  const api = new RemoteTvApi("https://example.test", store(), fetcher);
  const origin = {
    provider_id: "stremio",
    connection_id: "addon:1",
    incarnation: "a".repeat(32),
  };
  await api.detail({
    ...card,
    metadata_origin: origin,
    description: "Long synopsis ".repeat(1000),
    landscape: "https://images.example/private-path.jpg",
  });
  const url = new URL(String(fetcher.mock.calls[0][0]));
  const selector = JSON.parse(url.searchParams.get("card")!);
  expect(selector.identity).toEqual(card.identity);
  expect(selector.metadata_origin).toEqual(origin);
  expect(selector.description).toBeUndefined();
  expect(selector.landscape).toBeUndefined();
  expect(url.href.length).toBeLessThan(1500);
});

it("negotiates source-memory support before sending observations to a strict server", async () => {
 const bodies:any[]=[];
 const api=new RemoteTvApi("https://example.test",store(),async (_url,init)=>{
   const body=JSON.parse(String(init?.body));bodies.push(body);
   return response({streams:[{id:'fresh'}],quality_filters:[],total:1,source_reuse_supported:true,source_reuse_ids:body.remembered_source?['fresh']:[]});
 });api.profile='1';
 const choice={provider_id:'addon:one',provider_name:'CineStream',audio_languages:['en']};
 expect((await api.rankSources(['fresh'],undefined,undefined,{title:choice})).source_reuse_ids).toEqual(['fresh']);
 expect(bodies).toHaveLength(2);expect(bodies[0]).not.toHaveProperty('remembered_source');expect(bodies[1].remembered_source).toEqual(choice);
 await api.rankSources(['fresh'],undefined,undefined,{title:choice});expect(bodies).toHaveLength(3);
});
it("keeps older ranking servers compatible without sending unsupported memory fields", async () => {
 const bodies:any[]=[];const api=new RemoteTvApi('https://example.test',store(),async(_url,init)=>{
   bodies.push(JSON.parse(String(init?.body)));return response({streams:[{id:'ordinary'}],best_match_id:'ordinary',quality_filters:[],total:1});
 });api.profile='1';
 const page=await api.rankSources(['ordinary'],undefined,undefined,{title:{provider_id:'addon:one',audio_languages:['en']}});
 expect(page.source_reuse_ids).toBeUndefined();expect(bodies).toHaveLength(1);expect(bodies[0]).not.toHaveProperty('remembered_source');
});

it('sends the remembered stable supplier in initial discovery only after capability negotiation',async()=>{
 const calls:{path:string;body:any}[]=[];const choice={provider_id:'vsources:1',source_id:'supplier-a',provider_name:'Supplier A',audio_languages:['en']};
 const api=new RemoteTvApi('https://example.test',store(),async(url,init)=>{
  const path=new URL(String(url)).pathname;const body=init?.body?JSON.parse(String(init.body)):undefined;calls.push({path,body});
  if(path==='/api/bootstrap')return response({contract_version:3,profile_management:{profiles:[]},identity:{profile_id:'1'},preferred_source_discovery_supported:true});
  if(path==='/api/streams')return response({id:'job'});
  if(path==='/api/streams/job')return response({events:[{streams:[{id:'ready'}]}],phase:'preferred',done:true});
  return response({streams:[{id:'ready'}],quality_filters:[],total:1,source_reuse_supported:true,source_reuse_ready:true,source_reuse_ids:['ready']});
 });await api.bootstrap();let page:any;await api.sources(card,(_rows,p)=>{page=p},new AbortController().signal,undefined,undefined,{title:choice});
 expect(calls.find(c=>c.path==='/api/streams')?.body.remembered_source).toEqual(choice);expect(calls.filter(c=>c.path.endsWith('/source-ranking'))).toHaveLength(1);expect(page.discovery_phase).toBe('preferred');expect(page.source_reuse_ready).toBe(true);
});
it('strips the new supplier id from legacy ranking requests',async()=>{
 const bodies:any[]=[];const api=new RemoteTvApi('https://example.test',store(),async(_url,init)=>{const body=JSON.parse(String(init?.body));bodies.push(body);return response({streams:[{id:'ready'}],quality_filters:[],total:1,source_reuse_supported:true});});api.profile='1';await api.rankSources(['ready'],undefined,undefined,{title:{provider_id:'addon:1',source_id:'new-field',audio_languages:['en']}});expect(bodies[1].remembered_source).not.toHaveProperty('source_id');
});
it('carries the Core-selected spoken language into playback without overriding explicit tracks or direct play',async()=>{
 const bodies:any[]=[];const api=new RemoteTvApi('https://example.test',store(),async(url,init)=>{
  const path=new URL(String(url)).pathname;
  if(path==='/api/v4/boot')return response({},404);
  if(path==='/api/bootstrap')return response({contract_version:3,profile_management:{profiles:[]},identity:{profile_id:'1'},preferred_source_discovery_supported:true});
  bodies.push(JSON.parse(String(init?.body)));return response({id:'lease',status:'ready',expires_at:Date.now()/1000+60,renew_after_seconds:20,delivery:{kind:'gateway',url:'https://media.example/index.m3u8',format:'hls'}});
 });await api.bootstrap();const source={id:'ready',reuse_audio_language:'en'},signal=new AbortController().signal;
 await api.admit(source,false,signal);expect(bodies[0].audio_language).toBe('en');
 await api.admit(source,false,signal,0,{audio_track:2});expect(bodies[1]).not.toHaveProperty('audio_language');
 await api.admit(source,false,signal,0,{},undefined,true);expect(bodies[2]).not.toHaveProperty('audio_language');
});

it('reads grouped catalog Search without flattening provider rows or losing failed rows', async () => {
  const rows = [
    {id:'simkl:movie',title:'Movies',provider_id:'simkl',state:'Failed',cards:[],message:'Some search results are unavailable. Try again.'},
    {id:'addon:101:movie:top',title:'Popular Movies · Fixture 101',provider_id:'stremio',addon_id:101,state:'Ready',cards:[card]},
    {id:'addon:101:series:top',title:'Popular Series · Fixture 101',provider_id:'stremio',addon_id:101,state:'Ready',cards:[{...card,identity:{kind:'series',id:'title',ids:[]}}]},
    {id:'addon:102:movie:top',title:'Popular Movies · Fixture 102',provider_id:'stremio',addon_id:102,state:'Ready',cards:[card]},
  ];
  const fetcher = vi.fn(async () => response({rows,complete:false}));
  const api = new RemoteTvApi('https://example.test',store(),fetcher);
  await api.restore();
  expect(await api.search('a & b')).toEqual({rows,complete:false});
  const [url,request] = fetcher.mock.calls[0] as unknown as [string,RequestInit];
  expect(new URL(url).pathname).toBe('/api/search');
  expect(new URL(url).searchParams.get('query')).toBe('a & b');
  expect(request.headers).toMatchObject({Authorization:'Bearer old'});
});

describe("calendar transport", () => {
  it("queries GET /api/calendar?month=YYYY-MM, paginates via next_cursor, deduplicates entries, and resolves images", async () => {
    const requestedUrls: string[] = [];
    const seriesEntry = {
      id: "tt123:1:4",
      date: "2026-12-07T20:00:00Z",
      released: "2026-12-07T20:00:00Z",
      season: 1,
      episode: 4,
      episode_title: "Episode Four",
      source: "library",
      item_id: "tt123",
      media_type: "series",
      title: "Example Series",
      poster: "/api/images/series-poster",
      video_id: "tt123:1:4",
      watched: true,
      card: {
        ...card,
        identity: { kind: "series", id: "tt123", ids: [] },
        provider_id: "addon:1",
        title: "Example Series",
        poster: "/api/images/series-card",
      },
      episode_card: {
        ...card,
        identity: {
          kind: "series",
          id: "tt123:1:4",
          ids: [],
          episode: { order: "aired", season: 1, episode: 4 },
        },
        parent_identity: { kind: "series", id: "tt123", ids: [] },
        provider_id: "addon:1",
        title: "Episode Four",
        landscape: "/api/images/ep-still",
      },
    };
    const animeEntry = {
      id: "kitsu:42:12",
      date: "2026-12-14T15:00:00Z",
      released: "2026-12-14T15:00:00Z",
      season: 1,
      episode: 12,
      episode_title: "Finale",
      source: "library",
      item_id: "kitsu:42",
      media_type: "anime",
      title: "Example Anime",
      poster: "/api/images/anime-poster",
      video_id: "kitsu:42:12",
      watched: false,
      card: {
        ...card,
        identity: { kind: "anime", id: "kitsu:42", ids: [] },
        provider_id: "addon:2",
        title: "Example Anime",
      },
    };

    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      requestedUrls.push(url.pathname + url.search);
      const skip = url.searchParams.get("skip");
      if (!skip) {
        return response({
          entries: [seriesEntry],
          complete: false,
          next_cursor: "1",
          sources: ["library"],
          refresh_after_millis: 60000,
        });
      }
      return response({
        entries: [seriesEntry, animeEntry],
        complete: true,
        next_cursor: null,
        sources: ["library", "public"],
        refresh_after_millis: 60000,
      });
    });

    const api = new RemoteTvApi("https://example.test", store(), fetcher);
    await api.restore();
    const snapshot = await api.calendar({ month: "2026-12" });

    expect(requestedUrls).toEqual([
      "/api/calendar?month=2026-12",
      "/api/calendar?month=2026-12&skip=1",
    ]);
    expect(snapshot.complete).toBe(true);
    expect(snapshot.next_cursor).toBeNull();
    expect(snapshot.refresh_after_millis).toBe(60000);
    expect(snapshot.sources).toEqual(["library", "public"]);
    expect(snapshot.entries).toHaveLength(2);
    expect(snapshot.entries[0].poster).toBe("https://example.test/api/images/series-poster");
    expect(snapshot.entries[0].card.poster).toBe("https://example.test/api/images/series-card");
    expect(snapshot.entries[0].episode_card?.landscape).toBe(
      "https://example.test/api/images/ep-still",
    );
    expect(snapshot.entries[1].media_type).toBe("anime");
  });

  it("falls back to GET /api/calendar when an older backend rejects month with HTTP 400", async () => {
    const requestedUrls: string[] = [];
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      requestedUrls.push(url.pathname + url.search);
      if (url.searchParams.has("month")) {
        return response({ error_code: "invalid_query" }, 400);
      }
      return response({
        entries: [{ id: "legacy-1", date: "2026-12-07T18:00:00Z", card }],
        complete: true,
      });
    });

    const api = new RemoteTvApi("https://example.test", store(), fetcher);
    await api.restore();
    const snapshot = await api.calendar({ month: "2026-12" });

    expect(requestedUrls).toEqual([
      "/api/calendar?month=2026-12",
      "/api/calendar",
    ]);
    expect(snapshot.entries).toHaveLength(1);
    expect(snapshot.entries[0].id).toBe("legacy-1");
  });

  it("surfaces HTTP 422 calendar unavailability without falling back", async () => {
    const fetcher = vi.fn(async () =>
      response({ error_code: "calendar_unavailable" }, 422),
    );
    const api = new RemoteTvApi("https://example.test", store(), fetcher);
    await api.restore();
    await expect(api.calendar({ month: "2026-12" })).rejects.toMatchObject({
      status: 422,
      code: "calendar_unavailable",
      message: "Calendar isn’t available for this profile.",
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe("playback admission capabilities payload", () => {
  const readyLease = () =>
    response({
      id: "lease-caps",
      status: "ready",
      expires_at: Math.floor(Date.now() / 1000) + 120,
      renew_after_seconds: 30,
      delivery: {
        kind: "gateway",
        url: "https://media.example/video.m3u8",
        format: "hls",
      },
    });

  it("sends Roku device facts for inspection even when source labels look compatible", async () => {
    const fetcher = vi.fn(async () => readyLease());
    const api = new RemoteTvApi("https://example.test", store(), fetcher, "roku");
    const caps = {
      containers: ["hls_fmp4", "hls_ts"] as ("hls_fmp4" | "hls_ts")[],
      video: [
        { codec: "h264" as const, max_width: 1920, max_height: 1080, max_level: 42, ten_bit: false, hdr: [] },
        { codec: "hevc" as const, max_width: 3840, max_height: 2160, max_level: 153, ten_bit: true, hdr: ["hdr10" as const, "hlg" as const] },
      ],
      video_codecs: ["h264", "hevc"],
      audio_codecs: ["aac", "ac3", "eac3"],
      max_width: 3840,
      max_height: 2160,
      enhanced: true,
    };
    await api.admit(
      { id: "source-4k", delivery: "direct", video_codec: "hevc", audio_codecs: ["eac3"], dynamic_range: ["HDR10"] },
      false,
      new AbortController().signal,
      0,
      {},
      undefined,
      false,
      { capabilities: caps },
    );
    const inspectedBody = JSON.parse((fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(inspectedBody.force_gateway).toBe(true);
    expect(inspectedBody.client).toEqual({
      platform: "roku",
      max_width: 3840,
      max_height: 2160,
      can_play_direct: false,
      containers: ["hls_fmp4", "hls_ts"],
      video: [
        { codec: "h264", max_width: 1920, max_height: 1080, max_level: 42, ten_bit: false, hdr: [] },
        { codec: "hevc", max_width: 3840, max_height: 2160, max_level: 153, ten_bit: true, hdr: ["hdr10", "hlg"] },
      ],
      video_codecs: ["h264", "hevc"],
      audio_codecs: ["aac", "ac3", "eac3"],
    });

    await api.admit(
      { id: "source-4k", delivery: "direct", video_codec: "hevc", audio_codecs: ["eac3"], dynamic_range: ["HDR10"] },
      false,
      new AbortController().signal,
      0,
      {},
      undefined,
      false,
      { capabilities: caps, forceGateway: true },
    );
    const gwBody = JSON.parse((fetcher.mock.calls[1] as unknown as [string, RequestInit])[1].body as string);
    expect(gwBody.force_gateway).toBe(true);
    expect(gwBody.client.can_play_direct).toBe(false);
    expect(gwBody.client.containers).toEqual(["hls_fmp4", "hls_ts"]);
    expect(gwBody.client.video).toEqual(caps.video);
  });

  it("sends probed 4K device_max_height and structured device capabilities in rankSources on Roku", async () => {
    const fetcher = vi.fn(async () =>
      new Response(JSON.stringify({ streams: [], quality_filters: [], total: 0 }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const api = new RemoteTvApi("https://example.test", store(), fetcher, "roku");
    (api as unknown as { profile: string }).profile = "1";
    vi.spyOn(api, "resolveCapabilities").mockResolvedValue({
      containers: ["hls_fmp4", "hls_ts"],
      video: [
        { codec: "h264", max_width: 1920, max_height: 1080, max_level: 42, ten_bit: false, hdr: [] },
        { codec: "hevc", max_width: 3840, max_height: 2160, max_level: 153, ten_bit: true, hdr: ["hdr10", "hlg"] },
      ],
      video_codecs: ["h264", "hevc"],
      audio_codecs: ["aac", "ac3", "eac3"],
      max_width: 3840,
      max_height: 2160,
      enhanced: true,
    });
    await api.rankSources(["s-4k", "s-1080"]);
    const body = JSON.parse((fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.device_max_height).toBe(2160);
    expect(body.device).toEqual({
      max_height: 2160,
      video_codecs: [
        { codec: "avc", support: "supported", max_height: 1080 },
        { codec: "hevc", support: "supported", max_height: 2160 },
        { codec: "vp9", support: "unsupported" },
        { codec: "av1", support: "unsupported" },
      ],
      dolby_vision: "unsupported",
      display_hdr: [
        { hdr: "hdr10", support: "supported" },
        { hdr: "hlg", support: "supported" },
        { hdr: "dv", support: "unsupported" },
      ],
      audio_codecs: [
        { codec: "ac3", support: "supported" },
        { codec: "eac3", support: "supported" },
        { codec: "dts", support: "unsupported" },
      ],
      containers: ["hls_fmp4", "hls_ts"],
      can_play_direct: false,
      max_bitrate_mbps: 65,
    });
  });

  it("falls back to legacy 5-field DeviceCapability and caches the flag when /source-ranking returns HTTP 400", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "invalid_request" }), {
          status: 400,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValue(
        new Response(JSON.stringify({ streams: [], quality_filters: [], total: 0 }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    const api = new RemoteTvApi("https://example.test", store(), fetcher, "roku");
    (api as unknown as { profile: string }).profile = "1";
    vi.spyOn(api, "resolveCapabilities").mockResolvedValue({
      containers: ["hls_fmp4", "hls_ts", "mp4"],
      video: [{ codec: "hevc", max_width: 3840, max_height: 2160, max_level: 153, ten_bit: true, hdr: ["hdr10"] }],
      video_codecs: ["hevc"],
      audio_codecs: ["aac", "eac3"],
      max_width: 3840,
      max_height: 2160,
      enhanced: true,
    });

    await api.rankSources(["s-1"]);
    expect(fetcher).toHaveBeenCalledTimes(2);
    const firstBody = JSON.parse((fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    const retryBody = JSON.parse((fetcher.mock.calls[1] as unknown as [string, RequestInit])[1].body as string);
    expect(firstBody.device.containers).toEqual(["hls_fmp4", "hls_ts", "mp4"]);
    expect(retryBody.device.containers).toBeUndefined();
    expect(retryBody.device.can_play_direct).toBeUndefined();
    expect(retryBody.device.max_bitrate_mbps).toBeUndefined();

    // Cached flag avoids another 400 round-trip on subsequent rankSources calls.
    await api.rankSources(["s-2"]);
    expect(fetcher).toHaveBeenCalledTimes(3);
    const thirdBody = JSON.parse((fetcher.mock.calls[2] as unknown as [string, RequestInit])[1].body as string);
    expect(thirdBody.device.containers).toBeUndefined();
  });

  const tvCapabilities: PlaybackClientCapabilities = {
    containers: ["hls_fmp4", "hls_ts", "mp4"],
    video: [
      { codec: "h264" as const, max_width: 1920, max_height: 1080, max_level: 41, ten_bit: false, hdr: [] },
      { codec: "hevc" as const, max_width: 3840, max_height: 2160, max_level: 153, ten_bit: true, hdr: ["hdr10" as const] },
    ],
    video_codecs: ["h264", "hevc"],
    audio_codecs: ["aac", "ac3", "eac3"],
    max_width: 3840,
    max_height: 2160,
    enhanced: true,
  };

  it.each(["tizen", "webos", "web"] as const)(
    "requests inspected %s playback with actual receiver limits when only source labels are available",
    async platform => {
      const fetcher = vi.fn(async () => readyLease());
      const api = new RemoteTvApi("https://example.test", store(), fetcher, platform);
      const sources = [
        { id: "delivery-only", delivery: "direct" },
        { id: "codec-labels", delivery: "direct", video_codec: "hevc", audio_codecs: ["ac3", "aac"], dynamic_range: ["HDR10"] },
        { id: "container-label", delivery: "direct", presentation: { container: "MP4", video_codec: "h264", audio_codecs: ["AAC"] } },
      ];
      for (const source of sources)
        await api.admit(source, false, new AbortController().signal, 0, {}, undefined, false, { capabilities: tvCapabilities });

      const requests = (fetcher.mock.calls as unknown as [string, RequestInit][])
        .map(([, request]) => JSON.parse(String(request.body)));
      expect(requests).toHaveLength(3);
      for (const [index, request] of requests.entries()) {
        expect(request).toMatchObject({
          stream_id: sources[index].id,
          force_gateway: true,
          client: {
            platform,
            can_play_direct: false,
            max_width: 3840,
            max_height: 2160,
            video: tvCapabilities.video,
            video_codecs: ["h264", "hevc"],
            containers: platform === "web" ? ["hls_fmp4", "hls_ts"] : tvCapabilities.containers,
            audio_codecs: platform === "web" ? ["aac"] : tvCapabilities.audio_codecs,
          },
        });
        expect(request).not.toHaveProperty("conversion");
      }
    },
  );

  it.each(["tizen", "webos"] as const)(
    "keeps remembered language on %s inspected MP4 and honors explicit stream indexes",
    async platform => {
      const mp4 = {
        kind: "gateway", mode: "direct", video_mode: "copy", audio_mode: "copy",
        format: "mp4", url: "https://media.example/original.mp4",
      };
      const fetcher = vi.fn(async () => readyLease());
      fetcher.mockResolvedValueOnce(response({
        id: "verified", status: "ready", expires_at: Date.now() / 1000 + 120, delivery: mp4,
      }));
      const api = new RemoteTvApi("https://example.test", store(), fetcher, platform);
      api.preferredSourceDiscoverySupported = true;
      const source = { id: "source", reuse_audio_language: "ja" };
      const signal = new AbortController().signal;
      const original = await api.admit(source, false, signal, 0, {}, undefined, true, { capabilities: tvCapabilities });
      expect(original.delivery).toEqual(mp4);

      await api.admit(source, false, signal, 23, { audio_track: 3, subtitle_track: 8 }, undefined, true, { capabilities: tvCapabilities });
      const [selectedOriginal, selectedTracks] = (fetcher.mock.calls as unknown as [string, RequestInit][])
        .map(([, request]) => JSON.parse(String(request.body)));
      expect(selectedOriginal).toMatchObject({ audio_language: "ja", client: { containers: tvCapabilities.containers } });
      expect(selectedTracks).toMatchObject({
        position: 23, audio_track: 3, subtitle_track: 8, force_gateway: true, client: { can_play_direct: false },
      });
      expect(selectedTracks).not.toHaveProperty("audio_language");
    },
  );

  it("retries explicit browser Direct play once through inspected delivery after HTTP 406", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(response({ error: "not_acceptable" }, 406))
      .mockResolvedValueOnce(readyLease());
    const api = new RemoteTvApi("https://example.test", store(), fetcher, "web");
    await api.admit(
      { id: "manual" }, false, new AbortController().signal, 12, {}, undefined, true,
      { capabilities: tvCapabilities },
    );

    const [direct, inspected] = (fetcher.mock.calls as unknown as [string, RequestInit][])
      .map(([, request]) => JSON.parse(String(request.body)));
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(direct).toMatchObject({
      force_gateway: false, stream_id: "manual", position: 12,
      client: {
        platform: "web", can_play_direct: true, containers: tvCapabilities.containers,
        video: tvCapabilities.video, audio_codecs: tvCapabilities.audio_codecs,
      },
    });
    expect(inspected).toMatchObject({
      force_gateway: true, stream_id: "manual", position: 12,
      client: {
        platform: "web", can_play_direct: false, containers: ["hls_fmp4", "hls_ts"],
        video: tvCapabilities.video, audio_codecs: ["aac"],
      },
    });
    expect(inspected.request_id).not.toBe(direct.request_id);
  });

  it("surfaces an inspected admission refusal without retrying that request", async () => {
    const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) =>
      init?.method === "POST" ? response({ error: "not_acceptable" }, 406) : response({}));
    const api = new RemoteTvApi("https://example.test", store(), fetcher, "webos");
    await expect(api.admit(
      { id: "automatic", delivery: "direct" }, false, new AbortController().signal, 0, {}, undefined, false,
      { capabilities: tvCapabilities },
    )).rejects.toMatchObject({ status: 406 });
    expect(fetcher.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);
  });

  it("uses inspection for explicit Roku direct requests and omits unavailable facts", async () => {
    const fetcher = vi.fn(async () => readyLease());
    const api = new RemoteTvApi("https://example.test", store(), fetcher, "roku");
    await api.admit(
      { id: "source-safe" },
      false,
      new AbortController().signal,
      0,
      {},
      undefined,
      false,
      { safeBaseline: true },
    );
    await api.admit(
      { id: "source-direct" },
      false,
      new AbortController().signal,
      0,
      {},
      undefined,
      true,
    );
    const safeBody = JSON.parse((fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(safeBody.client).toEqual({
      platform: "roku",
      max_width: 1920,
      max_height: 1080,
      can_play_direct: false,
      video_codecs: ["h264"],
      audio_codecs: ["aac"],
    });
    expect(safeBody.client.containers).toBeUndefined();
    expect(safeBody.client.video).toBeUndefined();

    const directBody = JSON.parse((fetcher.mock.calls[1] as unknown as [string, RequestInit])[1].body as string);
    expect(directBody.force_gateway).toBe(true);
    expect(directBody.client).toEqual({
      platform: "roku",
      max_width: 1920,
      max_height: 1080,
      can_play_direct: false,
      video_codecs: ["h264"],
      audio_codecs: ["aac"],
    });
  });

  it("refreshes the Roku sink before every playback admission", async () => {
    vi.stubGlobal("__viptvProbeRokuCapabilities", vi.fn()
      .mockResolvedValueOnce({ audio: { aac: true, eac3: { supported: true, max_channels: 8 } } })
      .mockResolvedValueOnce({ audio: { aac: true, eac3: false } }));
    try {
      const fetcher = vi.fn(async () => readyLease());
      const api = new RemoteTvApi("https://example.test", store(), fetcher, "roku");
      for (const source of [
        { id: "on-hdmi", delivery: "direct" },
        { id: "on-speakers", delivery: "direct", live: true },
      ]) {
        await api.admit(source, false, new AbortController().signal);
      }
      const [hdmi, speakers] = (fetcher.mock.calls as unknown as [string, RequestInit][])
        .map(([, request]) => JSON.parse(request.body as string));
      expect(hdmi).toMatchObject({
        force_gateway: true,
        client: { can_play_direct: false, audio_codecs: ["aac", "eac3"], eac3_channels: 8 },
      });
      expect(speakers).toMatchObject({
        force_gateway: true,
        client: { can_play_direct: false, audio_codecs: ["aac"] },
      });
      expect(speakers.client.eac3_channels).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("sends platform web for Vizio direct-play sessions at every capability level", async () => {
    const fetcher = vi.fn(async () => readyLease());
    const api = new RemoteTvApi("https://example.test", store(), fetcher, "vizio");
    const caps = {
      containers: ["hls_fmp4", "hls_ts", "mp4"] as ("hls_fmp4" | "hls_ts" | "mp4")[],
      video: [{ codec: "hevc" as const, max_width: 3840, max_height: 2160, max_level: 153, ten_bit: true, hdr: ["hdr10" as const] }],
      video_codecs: ["hevc"],
      audio_codecs: ["aac", "ac3", "eac3"],
      max_width: 3840,
      max_height: 2160,
      enhanced: true,
    };
    await api.admit({ id: "vizio-direct" }, false, new AbortController().signal, 0, {}, undefined, true, { capabilities: caps });
    await api.admit({ id: "vizio-direct-safe" }, false, new AbortController().signal, 0, {}, undefined, true, {
      capabilities: { ...caps, video: [], containers: [], video_codecs: ["h264"], audio_codecs: ["aac"], max_width: 1920, max_height: 1080, enhanced: false },
    });
    await api.admit({ id: "vizio-direct-baseline" }, false, new AbortController().signal, 0, {}, undefined, true, { safeBaseline: true });
    for (const [url, init] of fetcher.mock.calls as unknown as [string, RequestInit][]) {
      expect(url).toBe("https://example.test/api/playback");
      expect(JSON.parse(init.body as string).client.platform).toBe("web");
    }
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
});

describe("polled playback lease failures", () => {
  it("propagates the server error code, message and HTTP-like status", async () => {
    const fetcher = vi.fn(async () =>
      response({ id: "lease-failed", status: "failed", error_code: "unsupported_format", error: "No compatible delivery." }),
    );
    const api = new RemoteTvApi("https://example.test", store(), fetcher, "web");
    const outcome = api.admit(
      { id: "source" },
      false,
      new AbortController().signal,
      0,
      {},
      undefined,
      false,
      { safeBaseline: true },
    );
    await expect(outcome).rejects.toMatchObject({
      name: "RemoteError",
      status: 422,
      code: "unsupported_format",
      message: "No compatible delivery.",
    });
    expect(playbackFailureStatus("unsupported_format")).toBe(422);
    expect(playbackFailureStatus("authorization_failed")).toBe(403);
    expect(playbackFailureStatus("source_unavailable")).toBe(404);
    expect(playbackFailureStatus("gateway_timeout")).toBe(504);
    expect(playbackFailureStatus("something_else")).toBe(502);
  });

  it("preserves the gateway's incompatible output code across Roku admission polling", async () => {
    const fetcher = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(url)).pathname;
      if (path === "/api/playback" && init?.method === "POST") {
        expect(JSON.parse(String(init.body))).toMatchObject({
          stream_id: "source", conversion: "audio", force_gateway: true, audio_track: 2, position: 70,
        });
        return response({ id: "pending", status: "starting" });
      }
      if (path === "/api/playback/pending" && init?.method === "GET") {
        return response({ id: "pending", status: "failed", error_code: "delivery_unsupported", error: "Cannot copy this video." });
      }
      if (path === "/api/playback/pending" && init?.method === "DELETE") return response({ status: "released" });
      throw new Error(`Unexpected request: ${path}`);
    });
    const api = new RemoteTvApi("https://example.test", store(), fetcher, "roku");
    await expect(api.admit(
      { id: "source" }, false, new AbortController().signal, 70, { audio_track: 2 }, undefined, false,
      { conversion: "audio", forceGateway: true, safeBaseline: true },
    )).rejects.toMatchObject({ status: 422, code: "delivery_unsupported" });
    expect(fetcher.mock.calls.map(([, request]) => request?.method)).toEqual(["POST", "GET", "DELETE"]);
  });

  it("keeps the generic 502 classification when a failed lease has no code", async () => {
    const fetcher = vi.fn(async () => response({ id: "lease-failed", status: "failed" }));
    const api = new RemoteTvApi("https://example.test", store(), fetcher, "web");
    await expect(api.admit(
      { id: "source" },
      false,
      new AbortController().signal,
      0,
      {},
      undefined,
      false,
      { safeBaseline: true },
    )).rejects.toMatchObject({
      status: 502,
      code: "playback_failed",
      message: "This source could not play. Choose another source.",
    });
  });
});


it("forwards IPTV provider origins and direct-play markers across search, discover, details and synchronous streams", async () => {
  const origin = { provider_id: "iptv", connection_id: "iptv:10", incarnation: null };
  const movie: Card = {
    identity: { kind: "movie", id: "iptv:10:movie:1", ids: [] },
    provider_id: "iptv:10",
    title: "Harbor",
    badges: [],
    metadata_origin: origin,
    direct_play: true,
  };
  const episode: Card = {
    identity: {
      kind: "series",
      id: "iptv:10:series:77:1:2",
      ids: [{ namespace: "xtream_episode", value: "9002" }],
      episode: { order: "aired", season: 1, episode: 2 },
    },
    parent_identity: { kind: "series", id: "iptv:10:series:77", ids: [] },
    provider_id: "iptv:10",
    title: "Harbor",
    badges: [],
    metadata_origin: origin,
    direct_play: true,
  };
  expect(originFields({ ...movie, provider_id: "iptv" })).toMatchObject({
    metadata_provider_id: "iptv",
    metadata_origin: origin,
  });
  expect(originFields(movie)).toMatchObject({
    metadata_provider_id: "iptv",
    metadata_origin: origin,
  });
  expect(originFields(movie).card).toMatchObject({
    provider_id: "iptv:10",
    metadata_origin: origin,
    direct_play: true,
  });
  expect(originFields({ ...movie, provider_id: "iptv:0", metadata_origin: null })).toEqual({});

  const fetcher = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(url)).pathname;
    if (path === "/api/search")
      return response({
        rows: [{ id: "iptv:10:movie", title: "Harbor Movies", provider_id: "iptv", addon_id: null, state: "Ready", cards: [movie] }],
        complete: true,
      });
    if (path === "/api/discover") return response({ cards: [movie], complete: true });
    if (path.startsWith("/api/meta/movie/"))
      return response({ item: movie, episodes: [], recommendations: [], seasons: [] });
    if (path === "/api/streams" && init?.method === "POST")
      return response({ id: "direct-job", streams: [{ id: "direct-source", delivery: "direct" }], done: true, direct_play: true });
    throw new Error(`unexpected ${path}`);
  });
  const api = new RemoteTvApi("https://example.test", store(), fetcher);
  api.profile = "1";
  const searched = await api.search("harbor");
  expect(searched.rows[0].cards[0]).toEqual(movie);
  const discovered = await api.discover({ type: "movie", catalog: "iptv:10:movie" });
  expect(discovered.cards[0]).toEqual(movie);
  await api.detail(searched.rows[0].cards[0]);
  const detailUrl = new URL(String(fetcher.mock.calls[2][0]));
  expect(detailUrl.searchParams.get("provider_id")).toBe("iptv");
  expect(JSON.parse(detailUrl.searchParams.get("metadata_origin")!)).toEqual(origin);
  expect(JSON.parse(detailUrl.searchParams.get("card")!)).toMatchObject({
    identity: movie.identity,
    provider_id: "iptv:10",
    direct_play: true,
  });

  const publish = vi.fn();
  expect(await api.sources(movie, publish, new AbortController().signal)).toEqual([
    { id: "direct-source", delivery: "direct" },
  ]);
  const streamBody = JSON.parse(String((fetcher.mock.calls[3] as unknown as [string, RequestInit])[1].body));
  expect(streamBody).toMatchObject({
    type: "movie",
    id: "iptv:10:movie:1",
    metadata_provider_id: "iptv",
    metadata_origin: origin,
  });
  expect(streamBody.card).toMatchObject({ direct_play: true, metadata_origin: origin });
  expect(publish.mock.calls[0][1]).toMatchObject({
    automatic_source_ids: ["direct-source"],
    best_match_fully_matches: true,
    best_match_id: "direct-source",
  });

  const episodePublish = vi.fn();
  expect(await api.sources(episode, episodePublish, new AbortController().signal)).toEqual([
    { id: "direct-source", delivery: "direct" },
  ]);
  const episodeBody = JSON.parse(String((fetcher.mock.calls[4] as unknown as [string, RequestInit])[1].body));
  expect(episodeBody).toMatchObject({
    type: "series",
    id: "iptv:10:series:77:1:2",
    series_id: "iptv:10:series:77",
    season: 1,
    episode: 2,
    metadata_provider_id: "iptv",
    metadata_origin: origin,
  });
  expect(fetcher).toHaveBeenCalledTimes(5);
});

it("notifies the update host on client_update_required with the server wording", async () => {
  const fetcher = vi.fn(async () =>
    response(
      {
        error: "Update VIPTV to use this server's current playback and catalog APIs.",
        error_code: "client_update_required",
      },
      409,
    ),
  );
  const api = new RemoteTvApi("https://example.test", store(), fetcher);
  const required = vi.fn();
  api.onClientUpdateRequired = required;
  await expect(api.call("/api/bootstrap")).rejects.toMatchObject({
    status: 409,
    code: "client_update_required",
    message: "Update VIPTV to use this server's current catalog and playback APIs.",
  });
  expect(required).toHaveBeenCalledOnce();
});

it("keeps an ordinary conflict apart from a client update requirement", async () => {
  const fetcher = vi.fn(async () =>
    response({ error: "conflict", error_code: "profile_policy_changed" }, 409),
  );
  const api = new RemoteTvApi("https://example.test", store(), fetcher);
  const required = vi.fn();
  api.onClientUpdateRequired = required;
  await expect(api.call("/api/bootstrap")).rejects.toMatchObject({ status: 409, code: "profile_policy_changed" });
  expect(required).not.toHaveBeenCalled();
});
