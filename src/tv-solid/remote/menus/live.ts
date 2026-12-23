import { segment } from "../api";
import type { Channel } from "../types";
import type { DialogActions, ScopedRequest } from "../feature-ports";
import type { PlayIntent } from "../source-picker/intent-types";

export function createLiveMenu(options: {
  request: ScopedRequest; path: (path: string) => string;
  dialogs: Pick<DialogActions, "open" | "close">; play: PlayIntent;
  favoriteChanged?: (id: string, favorite: boolean) => void;
}) {
  const {request: call, play: playIntent} = options;
  const {open: openOverlay, close: closeOverlay} = options.dialogs;
  return (channel: Channel) => {
    const saved = channel.favorite === true;
    openOverlay({
      kind: "choices",
      title: channel.card.title,
      items: [
        {
          id: "play",
          label: "Watch live",
          run: () => playIntent(channel.card, false, false, channel.id),
        },
        ...(Number(channel.source_count ?? 0) > 1
          ? [{
              id: "sources",
              label: `Sources (${channel.source_count})`,
              loads: true,
              run: async () => {
                await playIntent(channel.card, true, false, channel.id);
              },
            }]
          : []),
        {
          id: "favorite",
          label: saved ? "Remove from favourites" : "Add to favourites",
          run: async () => {
            const result = await call<{ channel_ids: string[] }>(
              options.path(`/live/${segment(channel.id)}/favorite`),
              saved ? "DELETE" : "PUT",
              {},
            );
            options.favoriteChanged?.(channel.id, result.channel_ids.includes(channel.id));
            closeOverlay();
          },
        },
      ],
    });
  };
}
