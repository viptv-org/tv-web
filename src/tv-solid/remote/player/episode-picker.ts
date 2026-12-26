import { batch, createSignal, type Accessor, type Setter } from "solid-js";
import { cardKey, type Card, type Detail } from "../types";
import type { Overlay } from "../app-types";

export const EPISODE_PANEL = { x: 1104, y: 54, w: 720, h: 972 };
export const EPISODE_CLOSE = { x: 632, y: 24, w: 56, h: 56 };
export const EPISODE_ROW_HEIGHT = 136;
export const EPISODE_HEADER_CLOSE = -2;
export const EPISODE_HEADER_SEASON = -1;
export const EPISODE_WINDOW = 5;
export type EpisodePickerStatus = "loading" | "ready" | "empty" | "failed";

export interface PlayerEpisodeRow {
  card: Card;
  coordinates: string;
  playing: boolean;
  progress: number | null;
  watched: boolean;
  upcoming: boolean;
  pending: boolean;
  error?: string;
}

export function episodeRow(card: Card, active: Card, pending: string | undefined, error: string | undefined, now: number): PlayerEpisodeRow {
  const episode = card.identity.episode;
  const coordinates = episode ? `${episode.season == null ? "" : `S${episode.season} `}E${episode.episode}` : "";
  const progress = card.progress ?? card.view?.progress ?? null;
  const watched = card.watched === true || progress === 1;
  const airTime = card.released_at_millis ?? Date.parse(card.released_at_date ?? "");
  return {
    card, coordinates, playing: cardKey(card) === cardKey(active), watched,
    progress: !watched && progress !== null && progress > 0 && progress < 1 ? progress : null,
    upcoming: card.upcoming === true || (Number.isFinite(airTime) && airTime > now),
    pending: pending === cardKey(card),
    error: error === cardKey(card) ? "Couldn't play this episode. Try again." : undefined,
  };
}

export function createEpisodePicker(options: {
  card: Accessor<Card | undefined>;
  lease: Accessor<string | undefined>;
  selected: Accessor<number>;
  select: Setter<number>;
  current: Accessor<Overlay | undefined>;
  open: (value: Overlay) => void;
  close: () => void;
  detail: (card: Card, cursor: string, signal: AbortSignal) => Promise<Detail>;
  play: (card: Card, signal: AbortSignal) => Promise<boolean | undefined>;
  now?: () => number;
}) {
  const [details, setDetails] = createSignal<Detail>();
  const [rows, setRows] = createSignal<Card[]>([]);
  const [status, setStatus] = createSignal<EpisodePickerStatus>("loading");
  const [pending, setPending] = createSignal<string>();
  const [error, setError] = createSignal<string>();
  const [upcoming, setUpcoming] = createSignal<string>();
  const [season, setSeason] = createSignal(0);
  const [cursor, setCursor] = createSignal<string>();
  const [pagePending, setPagePending] = createSignal(false);
  let loadedLease: string | undefined;
  let lastEpisode = "";
  let metadata: AbortController | undefined;
  let switching: AbortController | undefined;
  let panel: Extract<Overlay, {kind: "episodes"}> | undefined;
  let active: Card;
  const seasons = () => details()?.seasons ?? [];
  const now = () => options.now?.() ?? Date.now();

  function showRows(answer: Detail, index: number, append: boolean) {
    setDetails(answer);
    const selectedSeason = answer.seasons[index];
    const episodes = answer.episodes.filter(card => !selectedSeason || card.identity.episode?.season === selectedSeason.season);
    const next = append ? [...rows(), ...episodes.filter(card => !rows().some(previous => cardKey(previous) === cardKey(card)))] : episodes;
    setRows(next);
    setStatus(next.length ? "ready" : "empty");
    const after = answer.next_cursor ?? undefined;
    const limit = selectedSeason ? selectedSeason.offset + selectedSeason.episode_count : undefined;
    setCursor(after && (limit === undefined || !/^\d+$/.test(after) || Number(after) < limit) ? after : undefined);
  }

  async function load(index?: number, append = false) {
    if (append && (pagePending() || !cursor())) return;
    metadata?.abort();
    const controller = metadata = new AbortController();
    const origin = panel;
    const current = () => panel === origin && options.current() === origin && metadata === controller && !controller.signal.aborted;
    if (append) setPagePending(true);
    else { setStatus("loading"); setRows([]); setCursor(undefined); }
    try {
      const offset = append ? cursor()! : index === undefined ? "0" : String(seasons()[index]?.offset ?? 0);
      let answer = await options.detail(active, offset, controller.signal);
      if (!current()) return;
      const currentSeason = active.identity.episode?.season;
      const target = index ?? Math.max(0, answer.seasons.findIndex(item => item.season === currentSeason));
      const bounds = answer.seasons[target];
      if (index === undefined && bounds && !answer.episodes.some(card => cardKey(card) === cardKey(active))) {
        const seen = new Set([offset]);
        const end = bounds.offset + bounds.episode_count;
        if (String(bounds.offset) !== offset) {
          answer = await options.detail(active, String(bounds.offset), controller.signal);
          if (!current()) return;
          seen.add(String(bounds.offset));
        }
        const loaded = [...answer.episodes];
        const doNotPass = Math.min(64, Math.ceil(bounds.episode_count / 24) + 1);
        while (!loaded.some(card => cardKey(card) === cardKey(active)) && seen.size < doNotPass) {
          const after = answer.next_cursor ?? undefined;
          if (!after || seen.has(after) || /^\d+$/.test(after) && Number(after) >= end) break;
          seen.add(after);
          const following = await options.detail(active, after, controller.signal);
          if (!current()) return;
          loaded.push(...following.episodes.filter(card => !loaded.some(existing => cardKey(existing) === cardKey(card))));
          answer = { ...following, episodes: loaded };
        }
      }
      const previousFocus = options.selected();
      batch(() => {
        setSeason(target);
        showRows(answer, target, append);
        if (append) return;
        const remembered = rows().findIndex(card => cardKey(card) === lastEpisode);
        const playing = rows().findIndex(card => cardKey(card) === cardKey(active));
        const at = remembered >= 0 ? remembered : playing >= 0 ? playing : 0;
        if (status() !== "ready" || previousFocus === EPISODE_HEADER_SEASON) {
          options.select(previousFocus === EPISODE_HEADER_SEASON ? EPISODE_HEADER_SEASON : EPISODE_HEADER_CLOSE);
        } else options.select(at);
      });
    } catch {
      if (!current()) return;
      if (!append) { setStatus("failed"); options.select(0); }
      else setCursor(undefined);
    } finally {
      if (metadata === controller) { metadata = undefined; setPagePending(false); }
    }
  }

  function cancelSwitch() {
    const current = switching;
    if (!current) return false;
    switching = undefined;
    const row = rows().findIndex(card => cardKey(card) === pending());
    current.abort();
    setPending(undefined);
    if (row >= 0) options.select(row);
    return true;
  }
  function close() {
    cancelSwitch();
    metadata?.abort();
    metadata = undefined;
    options.close();
  }
  function move(dx: number, dy: number) {
    const at = options.selected();
    if (at === EPISODE_HEADER_SEASON && dx && !switching) {
      const next = Math.max(0, Math.min(seasons().length - 1, season() + dx));
      if (next !== season()) { setSeason(next); void load(next); }
      return;
    }
    if (!dy) return;
    const first = seasons().length > 1 ? EPISODE_HEADER_SEASON : EPISODE_HEADER_CLOSE;
    if (at === 0 && dy < 0) { options.select(first); return; }
    if (at === EPISODE_HEADER_SEASON && dy < 0) { options.select(EPISODE_HEADER_CLOSE); return; }
    if (at === EPISODE_HEADER_CLOSE && dy > 0 && seasons().length > 1) { options.select(EPISODE_HEADER_SEASON); return; }
    if (at < 0 && dy > 0 && (rows().length || status() === "failed")) { options.select(0); return; }
    if (at < 0 || !rows().length) return;
    const next = Math.max(0, Math.min(rows().length - 1, at + dy));
    options.select(next);
    lastEpisode = cardKey(rows()[next]);
    if (dy > 0 && next >= rows().length - 2) void load(season(), true);
  }
  async function activate() {
    const at = options.selected();
    if (at === EPISODE_HEADER_CLOSE) { close(); return; }
    if (at === EPISODE_HEADER_SEASON) return;
    if (status() === "failed") { void load(seasons().length ? season() : undefined); return; }
    const card = rows()[at];
    if (!card || switching) return;
    const key = lastEpisode = cardKey(card);
    const row = episodeRow(card, active, pending(), error(), now());
    if (row.playing) { close(); return; }
    if (row.upcoming) { setUpcoming(key); return; }
    const controller = switching = new AbortController();
    const origin = panel;
    setPending(key); setError(undefined); setUpcoming(undefined);
    try {
      const played = await options.play(card, controller.signal);
      if (switching !== controller || panel !== origin || controller.signal.aborted) return;
      if (played) { switching = undefined; close(); }
      else if (played === false) setError(key);
    } catch {
      if (switching === controller && panel === origin && !controller.signal.aborted) setError(key);
    } finally {
      if (switching === controller) { switching = undefined; setPending(undefined); }
    }
  }

  function open() {
    const card = options.card(), lease = options.lease();
    if (!card || !lease) return;
    active = card;
    if (loadedLease !== lease) {
      loadedLease = lease; setDetails(undefined); setRows([]); setError(undefined); setUpcoming(undefined); lastEpisode = "";
    }
    panel = {
      kind: "episodes", title: "Episodes",
      get series() { return details()?.item.title ?? (active.parent_identity ? "" : active.title); },
      get loadStatus() { return status(); },
      get rows() {
        return rows().map(card => {
          const row = episodeRow(card, active, pending(), error(), now());
          return row.upcoming && upcoming() === cardKey(card) ? { ...row, error: "This episode isn't out yet." } : row;
        });
      },
      get season() { return seasons().length > 1 ? seasons()[season()]?.season : undefined; },
      get hasSeasons() { return seasons().length > 1; },
      move, activate, close, back: cancelSwitch,
    };
    options.open(panel);
    if (rows().length) {
      const remembered = rows().findIndex(card => cardKey(card) === lastEpisode);
      options.select(Math.max(0, remembered >= 0 ? remembered : rows().findIndex(card => cardKey(card) === cardKey(active))));
    } else {
      options.select(EPISODE_HEADER_CLOSE);
      void load();
    }
  }
  return { open, close };
}
