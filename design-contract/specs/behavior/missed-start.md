# PLAY-START-MISSED-001 — A start or skip that can't reach its place

Status: **proposed** ([app#2194](https://github.com/viptv-org/app/issues/2194)).
Source revision: app `2de66e2e9` on `edge`: `player/PlaybackPlace.kt`,
`state/ControllerProgress.kt`, `features/player/PlayerNoticePill.kt`. At this
revision the saved place is already kept as described; the notice is missing.

## Intent

Some films can't be opened in the middle: the file has no index, or the server
refuses to send a part of it. The film still plays, the viewer learns why it
begins at the beginning, and the place they had reached isn't lost.

## A start that lands at the beginning

A start with a saved place has missed it when the picture runs more than 30 s
before that place. When it runs at the beginning instead, the
[player notice pill](../../viptv-design-system/components.md#9-feedback) says:

> **Couldn't continue from [14:02]. Playing from the beginning.**

- It shows once per start, when the position moves. A player that is still
  opening may report 0 for a moment; that shows nothing.
- It doesn't show when the viewer chose **Watch from the beginning**, when the
  title has no saved place, or for Live.
- Playback isn't interrupted and nothing takes focus.
- It is the same for a stream and a download, with and without an account, on
  every platform.

## The saved place

Continue Watching, Details and the next start keep the old place while the film
plays on from the beginning, however long that is. The new place takes over when

- the viewer skips, in either direction, by a button, a key or the timeline;
- the viewer chooses **Watch from the beginning**; or
- playback comes within 30 s of the old place.

An automatic skip, such as an intro, doesn't count as the viewer's own. Reaching
the end without having passed the old place doesn't mark the title as watched.

Time spent watching alone doesn't replace the place: a film that begins again
unnoticed would otherwise erase it.

## A skip that can't be reached

Playback goes on from where it was before the skip. The timeline returns there
in the same moment, and the player says **The stream could not seek there.** for
5 s. The saved place stays as it was before the skip. The failure page doesn't
appear, unless the film can't go on from there either.

## Acceptance

1. A film that can't be opened at 14:02 starts at the beginning, with the notice.
2. The same film left after 10 minutes of watching: Continue Watching still shows
   14:02, with and without an account.
3. The same film, the viewer skips to 20:00 and leaves at 21:00: Continue
   Watching shows 21:00.
4. The same film, watched up to 13:40: the place is saved from there on.
5. **Watch from the beginning**: no notice, and the new place is saved at once.
6. A skip at 30:00 to a place that can't be reached: the film goes on at 30:00,
   says so, and leaving there saves 30:00.
7. A film that opens at 14:02 shows no notice, also on a slow connection.
8. At every text size the notice wraps and is never cut. It stays clear of the
   title, the transport and the timeline on phone portrait and landscape, tablet,
   TV, desktop and web.
