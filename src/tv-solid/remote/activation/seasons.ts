import { batch, type Accessor, type Setter } from "solid-js";
import type { RemoteTvApi } from "../api";
import type { Detail } from "../types";
import type { Overlay } from "../app-types";
import { seasonLabel } from "../seasons";
import { keepRecommendations } from "../known-recommendations";
import type { NavigationFocus } from "../navigation/focus";
import type { LandingScene } from "../landing-scene";

export function createSeasonPicker(options: {
  current: Accessor<Detail | undefined>; adopt: Setter<Detail | undefined>; season: {current: Accessor<number>; set: Setter<number>; asked: {current: Accessor<number | undefined>; set: Setter<number | undefined>}};
  focus: NavigationFocus; choice: Setter<number>; loading: Setter<boolean>; rememberedEpisode: () => number; restart: () => AbortSignal; landing: Pick<LandingScene, "begin">;
  request: RemoteTvApi["detail"]; open: (overlay: Overlay) => void; close: (restore?: boolean) => void;
}) {
  const {current: detail, adopt: setDetail, choice: setChoice, loading: setLoading, restart: restartPaging, open: openOverlay, close: closeOverlay} = options;
  const {current: seasonIndex, set: setSeasonIndex, asked} = options.season;
  const {setColumn, setZone} = options.focus;
  return () => {
    const value = detail();
    if (!value?.seasons.length) return;
    openOverlay({ kind: "choices", title: "Seasons", items: value.seasons.map((season, index) => ({
      id: String(season.season), label: seasonLabel(season.season),
      value: `${season.episode_count} episode${season.episode_count === 1 ? "" : "s"}`,
      loads: true,
      run: async () => {
        closeOverlay(false);
        if (index === asked.current()) return;
        if (index === seasonIndex() && asked.current() === undefined) { setColumn(options.rememberedEpisode());setZone("episodes");return; }
        const signal = restartPaging();
        setLoading(true);
        asked.set(index);
        const arrival = options.landing.begin(signal, true);
        try {
          const next = await options.request(value.item, String(season.offset), signal);
          if (signal.aborted) return;
          batch(() => {
            setDetail(shown => keepRecommendations(shown, next));setSeasonIndex(index);
            arrival.land(() => { setColumn(0);setZone("episodes"); });
          });
        } finally {
          arrival.end();
          asked.set(current => current === index ? undefined : current);
          if (!signal.aborted) setLoading(false);
        }
      },
    })) });
    setChoice(asked.current() ?? seasonIndex());
  };
}
