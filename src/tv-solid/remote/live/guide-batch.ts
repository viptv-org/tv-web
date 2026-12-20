import type { Guide, Program } from "../types";

export interface BatchGuide {
  channel_id?: string;
  programs?: Program[];
  view?: Guide["view"];
}

export type BatchGuidesResponse = {
  guides?: BatchGuide[] | Record<string, BatchGuide>;
};

const WINDOW_MILLIS = 7_200_000;

export function parseBatchGuides(
  response: BatchGuidesResponse,
  windowStartMillis: number,
  nowMillis = Date.now(),
): Record<string, Guide> {
  const raw = response.guides;
  const entries: [string | undefined, BatchGuide][] = Array.isArray(raw)
    ? raw.map((guide) => [guide?.channel_id, guide])
    : Object.entries(raw ?? {}).map(([id, guide]) => [guide?.channel_id ?? id, guide]);
  const out: Record<string, Guide> = {};
  for (const [key, guide] of entries) {
    const id = key ?? guide?.channel_id;
    if (!guide || typeof guide !== "object" || typeof id !== "string" || !id) continue;
    const programs = Array.isArray(guide.programs) ? guide.programs : [];
    const view = guide.view ?? {
      current_program_id:
        programs.find((program) => program.start_millis <= nowMillis && program.end_millis > nowMillis)?.id ?? null,
      now_millis: nowMillis,
      window_start_millis: windowStartMillis,
      window_end_millis: windowStartMillis + WINDOW_MILLIS,
    };
    out[id] = { programs, view };
  }
  return out;
}
