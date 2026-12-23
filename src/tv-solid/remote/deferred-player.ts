import {
  IDLE_SNAPSHOT,
  type OpenPlayerRequest,
  type Player,
  type PlayerCapabilities,
  type PlayerListener,
  type PlayerSnapshot,
} from "../../../vendor/video/src/types";

const UNLOADED_CAPABILITIES: PlayerCapabilities = {
  platform: "html5",
  engine: "unloaded",
  directNative: "probe-required",
  adaptiveStreaming: "probe-required",
  drm: "probe-required",
  canPause: false,
  canSeek: false,
  canSelectAudioTrack: false,
  canSelectTextTrack: false,
  canDisableTextTrack: false,
  canUseCookies: false,
  canUseUserAgent: false,
  limitations: ["The playback engine has not loaded."],
};

/** A player whose engine is fetched the first time a session opens.
 *
 * The TV UI holds one player for the life of the app, so the engine cannot be
 * created through a promise the UI has to await before it can render. Only
 * `open()` pays the load. Presentation, track and lifecycle commands that
 * arrive before a session exists have nothing to act on, so they resolve
 * without fetching an engine. Reading state never throws: until the engine
 * arrives the snapshot is idle and the capabilities offer nothing.
 */
export class DeferredPlayer implements Player {
  private engine?: Player;
  private pending?: Promise<Player>;
  private pendingControl?: { operation: number; playing?: boolean };
  private detach?: () => void;
  private latest: PlayerSnapshot = IDLE_SNAPSHOT;
  private operation = 0;
  private disposed = false;
  private readonly listeners = new Set<PlayerListener>();

  constructor(private readonly create: () => Promise<Player>) {}

  /** Resolve the engine once. A failed load is retried by the next command. */
  load(): Promise<Player> {
    if (this.disposed) return Promise.reject(new DOMException('Player disposed', 'AbortError'));
    this.pending ??= this.create().then(
      async (engine) => {
        if (this.disposed) {
          await engine.dispose();
          throw new DOMException('Player disposed', 'AbortError');
        }
        this.engine = engine;
        this.detach = engine.subscribe((snapshot) => {
          this.latest = snapshot;
          for (const listener of [...this.listeners]) listener(snapshot);
        });
        this.latest = engine.snapshot;
        return engine;
      },
      (cause) => {
        this.pending = undefined;
        throw cause;
      },
    );
    return this.pending;
  }

  /**
   * Fetch the engine before a session needs it.
   *
   * The engine chunk is the largest thing between pressing Play and the first
   * frame. Warming it at the first moment the user could plausibly press Play
   * takes that wait out of the play path. A failed warm is not an error: the
   * next command retries the load, exactly as a failed `load()` does.
   */
  prewarm(): void {
    if (this.disposed) return;
    void this.load().catch(() => {
      /* the next command retries the load */
    });
  }

  get capabilities(): PlayerCapabilities {
    return this.engine?.capabilities ?? UNLOADED_CAPABILITIES;
  }

  get snapshot(): PlayerSnapshot {
    return this.latest;
  }

  subscribe(listener: PlayerListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async open(request: OpenPlayerRequest) {
    const operation = ++this.operation;
    const pendingControl: { operation: number; playing?: boolean } = { operation };
    this.pendingControl = pendingControl;
    let engine: Player;
    try {
      engine = await this.load();
    } finally {
      if (this.pendingControl === pendingControl) this.pendingControl = undefined;
    }
    if (operation !== this.operation) return;
    await engine.open(pendingControl.playing === undefined
      ? request
      : { ...request, paused: !pendingControl.playing });
  }

  async play() {
    if (this.pendingControl) { this.pendingControl.playing = true; return; }
    await this.engine?.play();
  }

  async pause() {
    if (this.pendingControl) { this.pendingControl.playing = false; return; }
    await this.engine?.pause();
  }

  async seek(positionSeconds: number) {
    await this.engine?.seek(positionSeconds);
  }

  async selectAudioTrack(trackId: string) {
    await this.engine?.selectAudioTrack(trackId);
  }

  async selectTextTrack(trackId: string | null) {
    await this.engine?.selectTextTrack(trackId);
  }

  async stop() {
    this.operation++;
    this.pendingControl = undefined;
    await this.engine?.stop();
  }

  async dispose() {
    this.operation++;
    this.pendingControl = undefined;
    this.disposed = true;
    this.detach?.();
    this.detach = undefined;
    this.listeners.clear();
    await this.engine?.dispose();
    this.engine = undefined;
    this.pending = undefined;
  }

  async loadTextTracks() {
    await this.engine?.loadTextTracks?.();
  }

  async loadAudioTracks() {
    await this.engine?.loadAudioTracks?.();
  }

  async selectQuality(id: string) {
    await this.engine?.selectQuality?.(id);
  }

  async setVolume(level: number) {
    await this.engine?.setVolume?.(level);
  }

  async setMuted(muted: boolean) {
    await this.engine?.setMuted?.(muted);
  }

  async setPictureMode(mode: "fit" | "fill") {
    await this.engine?.setPictureMode?.(mode);
  }

  /** A preview decodes media, which needs the engine; an unopened session has none. */
  async preview(positionSeconds: number): Promise<Blob | null> {
    return (await this.engine?.preview?.(positionSeconds)) ?? null;
  }
}
