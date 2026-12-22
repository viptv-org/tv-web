# SRC-STAND-IN-001 — A clip served instead of the title

Status: **proposed** ([app#1756](https://github.com/viptv-org/app/issues/1756)).
Source revision: app `39be6418` on `edge`: `features/player/PlayerFailurePage.kt`,
`features/player/PlayerFallbackNotice.kt`, `state/ControllerBestMatch.kt`,
`state/ControllerPlayback.kt`; backend `184401a` on `edge`. Platform keys follow
[components.md](../../viptv-design-system/components.md)
(P phone and tablet, T TV, D desktop app and web).

## Intent

When a torrent is not cached yet, add-ons answer with a short clip such as
"Your torrent is being prepared" at the address of the title. That clip is not
the title. It never plays as the title and changes nothing about it: no
position, completed mark, watch count, history or tracker event, next episode,
remembered source or finished download. The viewer gets to a source that plays,
at the position they had.

## Detection contract

The length of the opened file decides, as soon as the player knows it: before
the first frame counts, before any progress is written and before the end of the
file can mean anything.

1. **Never a stand-in:** Live, an unknown length, a file longer than 150 s, and
   a title whose own runtime is less than 4 times the file's length.
2. **Up to 150 s, a stand-in when** one of these holds:
   - the title's saved length or resume position is at least 4 times the file's
     length;
   - the source is marked as not cached, unless the runtime is unknown and the
     declared size fits the file's length (under 20 Mbps).
3. **Up to 35 s, also a stand-in when** one of these holds, except for specials
   (season 0):
   - the runtime is at least 4 times the file's length;
   - the usual length of the season's other episodes is at least 4 times the
     file's length;
   - the declared size would need more than 200 Mbps at that length, which no
     video disc reaches.
4. With none of these, the file plays normally.

The server applies the same rule, without the marker and size evidence it does
not have, to every progress write and player event. It answers as usual and
stores nothing, so clients without their own detection are covered too.

| Add-on | Status clips |
|---|---|
| Torrentio, StremThru, Jackettio | 30 s |
| MediaFusion | 20 to 30 s |
| Comet | 8 s |
| AIOStreams | 120 s |

150 s covers every clip above and stays below a 3-minute episode. Weaker
evidence only counts up to 35 s because a runtime can belong to the series
rather than the episode, and a season can hold one short episode.

"Marked as not cached" means the add-on's own label: `[RD download]`,
`[RD⬇️]`, `⏳`, `[Uncached]` or `Not Cached`.

## What the viewer sees

The clip is never drawn as the title, and its length and position never reach
the timeline.

- **Source chosen automatically:** the existing
  [fallback](source-best-match.md#fallback) notice with the reason
  **This source isn't ready yet**, then the next source, at the viewer's
  position. It counts as one of the session's attempts.
- **Source picked by the viewer:** the player's failure page
  ([components.md §10](../../viptv-design-system/components.md#10-player-controls))
  in the frame the length is known:
  - headline **This source isn't ready yet**;
  - **[Source] is still preparing this video. Try again in a few minutes, or
    choose another source.** With a position above 0:
    **[Source] is still preparing this video. Try again in a few minutes, or
    choose another source to continue from [time].**;
  - **Try again** (primary, first focus), **Choose another source**, **Back**.

[time] is the viewer's own position, never the clip's.

**Try again** opens the same source at the same position and shows the opening
screen in the frame of the press. **Choose another source** opens the picker
over the player; a pick starts at the same position. **Back** leaves the player
as usual. Geometry, focus order and announcements are the failure page's own.

## Automatic choice

A source marked as not cached fails the
[hard filters](source-best-match.md): it sits below every other source and is
never opened by an automatic start or a fallback. It stays in the list for the
viewer to pick.

## Downloads

A downloaded file is checked with the same rule before it counts as finished,
and a stand-in is deleted.

- Source chosen automatically: the download moves on to the next source.
- Source picked by the viewer: the row reads **Couldn't download** ·
  **This source isn't ready yet.** with **Try again** and **Remove**, and
  **Change source** in its menu.
- When a download is switching source, the old file stays.

## Acceptance

1. An episode with a saved position of 7:47 of 23:40 opens a source that serves
   a 30 s clip. Nothing is written, Next Episode does not appear, and the next
   start resumes at 7:47.
2. The same source from the beginning, with a 24-minute runtime and nothing
   saved, is recognised too.
3. After an automatic start the next source opens by itself at 7:47.
4. After a manual pick the page above appears, **Try again** and
   **Choose another source** both keep 7:47, and the source is not remembered.
5. A 3-minute episode in a season of 24-minute episodes plays, finishes and is
   marked watched. So do a 30 s special and a title with no known length.
6. A 30 s file is never stored as a finished download of a 24-minute episode.

## Parity

| Platform | Detection | State |
|---|---|---|
| P, T (Android), D (desktop app and web), iOS | client and server | yes |
| tv-web (webOS, Tizen, Roku) | server only | follow-up |
