import type { Detail } from "./types";

/** The server answers without recommendations when they take it too long. */
export function keepRecommendations(known: Detail | undefined, answer: Detail): Detail {
  return known?.recommendations.length && !answer.recommendations.length
    ? { ...answer, recommendations: known.recommendations }
    : answer;
}
