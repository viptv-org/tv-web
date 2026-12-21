import type { Screen } from "./app-types";
import { deepLinkCard, type DeepLink } from "./deep-link";
import type { Card } from "./types";

export function createDeepLinkRouter(options: {
  clearHistory(): void;
  navigate(screen: Screen): Promise<void>;
  openDetail(card: Card): Promise<boolean>;
  play(card: Card): Promise<void>;
  detailTarget(): Card | undefined;
  search(query: string): void | Promise<void>;
}) {
  return async function route(link: DeepLink): Promise<void> {
    options.clearHistory();
    if (link.kind === "invalid") {
      await options.navigate("home");
      return;
    }
    if (link.kind === "search") {
      await options.navigate("search");
      await options.search(link.query);
      return;
    }
    await options.navigate("home");
    const card = deepLinkCard(link);
    const opened = await options.openDetail(card);
    if (!opened || !link.autoplay) return;
    await options.play(options.detailTarget() ?? card);
  };
}
