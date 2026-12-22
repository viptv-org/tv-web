import type { Card, Source } from "../types";
import type { PreparedEpisode } from "../episode-preparation";

export interface AutomaticResume {
  tried: Source[];
  attempts: number;
}

export type PlayIntent = (card: Card, forcePicker?: boolean, restart?: boolean, channel?: string,
  replaceCurrent?: boolean, position?: number, automaticNext?: boolean, prepared?: PreparedEpisode,
  automaticResume?: AutomaticResume) => Promise<void>;
