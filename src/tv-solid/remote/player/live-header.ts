import { liveTitle } from "../live/title";
import { timeOfDay } from "../time";
import type { Card, Channel, Program } from "../types";

function isGenericLiveText(value: string | null | undefined): boolean {
  const trimmed = value?.trim() ?? "";
  return !trimmed || /^live(\s+tv)?$/i.test(trimmed);
}

/** Smart live player header and static timeline state: never repeats "LIVE" + "Live TV" + channel name. */
export function liveHeaderInfo(
  card: Card | undefined,
  channel: Channel | undefined,
  program: Program | undefined,
  now = Date.now(),
): { headline: string; subline: string; progress: number; endsText: string } {
  const channelName = liveTitle(channel?.card.title ?? card?.title);
  const rawProgram = program?.title?.trim() || "";
  const rawSubtitle = card?.subtitle?.trim() || "";
  const programName = !isGenericLiveText(rawProgram) && rawProgram !== channelName
    ? liveTitle(rawProgram)
    : !isGenericLiveText(rawSubtitle) && rawSubtitle !== channelName
      ? liveTitle(rawSubtitle)
      : "";
  const groupName = channel?.group_name?.trim() ?? "";
  const cleanGroup = groupName && !/^all$/i.test(groupName) && groupName !== channelName ? groupName : "";
  const hasWindow = !!program && program.end_millis > program.start_millis &&
    now >= program.start_millis && now <= program.end_millis;
  const timeSpan = hasWindow
    ? `${timeOfDay(program!.start_millis)} – ${timeOfDay(program!.end_millis)}`
    : "";
  const progress = hasWindow
    ? Math.max(0.03, Math.min(1, (now - program!.start_millis) / (program!.end_millis - program!.start_millis)))
    : 1;
  const endsText = hasWindow ? `Ends ${timeOfDay(program!.end_millis)}` : "";

  if (programName) {
    const channelPart = [channel?.number ? String(channel.number) : undefined, channelName].filter(Boolean).join(" · ");
    const subline = [channelPart, timeSpan].filter(Boolean).join("  ·  ");
    return { headline: programName, subline, progress, endsText };
  }
  const subline = [channel?.number ? `Ch. ${channel.number}` : undefined, cleanGroup].filter(Boolean).join("  ·  ");
  return { headline: channelName, subline, progress, endsText };
}
