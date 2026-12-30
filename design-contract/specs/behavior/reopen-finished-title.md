# WATCH-REOPEN-001 — Opening a finished title again

Status: **proposed** ([backend#587](https://github.com/viptv-org/backend/issues/587),
[app#1899](https://github.com/viptv-org/app/issues/1899)).
Source revision: backend `35db548` on `edge`: `server/src/engine_v3/scoped_library.rs`,
`server/src/handlers_profiles.rs`, `server/src/simkl/lifecycle.rs`; app `d068ef135`
on `edge`: `state/ControllerProgress.kt`, `DownloadEngine`. At these revisions
any position above 0 makes a finished title unfinished.

## Intent

Someone who opens a finished episode or movie by accident, or to look something
up, has not started it again. It stays finished. Someone who really watches it
again can stop and resume like the first time.

## The rule

A title is finished when playback reached 90 %, its end or its credits, or when
it was marked as watched.

1. A finished title stays finished until the new playback reaches a position of
   **5 % of its length**. 5 % itself counts as reached.
2. Below 5 % nothing about the title changes, see the table.
3. From 5 % on it is a rewatch: unfinished, with that position to resume from.
   It stays a rewatch when the viewer seeks back below 5 %.
4. The position decides, not the time spent. Jumping to the middle is a rewatch
   at once; ten minutes spent in the first 5 % are not.
5. When the file doesn't say how long it is, the length the title was finished
   with counts. From 5 % of that length it is a rewatch. From 90 % to one minute
   past it the title stays finished: that is the end being watched again. If no
   length was ever known, a rewatch starts at 3 minutes.
6. **Mark unwatched** works at once, at any position. After it the title is like
   one never finished ([WATCH-CORRECT-001](correct-a-place.md)).
7. A title that was never finished saves every position, as before.

5 % is a constant, not a setting, and the same for episodes, movies and every
platform.

| | Below 5 % | From 5 % |
|---|---|---|
| Watched badge, progress bar | badge stays, no bar | bar, no badge |
| Continue Watching | same entry, same place | this title, resumable, at the front |
| Next episode | still offered | offered again when the rewatch finishes |
| Watch count, history | unchanged | position updated; counted again when it finishes |
| Watched download | still expires at the same time | not watched, does not expire |
| Trackers | told nothing | told like any playback |
| Next start of the title | from the beginning | from the position |

What the screen shows follows the same rule in the frame the player closes. It
never shows a state that the next refresh takes back.

## Order of arrival

A device can deliver a finish late, for example after watching offline. What
happened first counts first, in whatever order the server hears of it:

- a finish, then a short open: the title is finished;
- a finish, then a rewatch: the title resumes at the rewatch position;
- a device that queues both sends both. A short open never replaces a queued
  finish.

## Acceptance

1. **WATCH-REOPEN-1:** a finished 24-minute episode is opened and left at 1:11.
   Details keeps the Watched badge, Continue Watching keeps the next episode at
   the same place, and no tracker hears of it.
2. **WATCH-REOPEN-2:** the same episode left at 1:12 shows a progress bar and
   leads Continue Watching with **Resume**, at 1:12.
3. **WATCH-REOPEN-3:** opened at 0:30 and watched on to 5:00, it becomes a
   rewatch. Seeking back to 0:20 and leaving resumes at 0:20.
4. **WATCH-REOPEN-4:** a finished movie and the last episode of a series behave
   like scenarios 1 to 3; with nothing next, the short open adds no entry.
5. **WATCH-REOPEN-5:** a finished 24-minute episode is played again in a file
   that doesn't say how long it is. Left at 1:11 or 23:00 it stays finished.
   Left at 12:00 it leads Continue Watching with **Resume**, at 12:00, and it is
   finished again when it plays to the end.
6. **WATCH-REOPEN-6:** marked as unwatched, then left at 0:30, it resumes at
   0:30. So does a title that was never finished.
7. **WATCH-REOPEN-7:** a watched download opened for a few seconds is deleted at
   the time its row named before.
8. **WATCH-REOPEN-8:** finished offline, opened again for a few seconds, then
   online: the server has the title as finished.

## Parity

| Part | State |
|---|---|
| Server: records, Continue Watching, trackers | [backend#587](https://github.com/viptv-org/backend/issues/587) |
| App: screen, downloads, offline queue | [app#1899](https://github.com/viptv-org/app/issues/1899) |
| App: a rewatch from the beginning is reported to trackers at 5 % | follow-up, [app#1904](https://github.com/viptv-org/app/issues/1904); until then with the first pause or resume, or when it finishes |
| App without a server | follow-up, [core#131](https://github.com/viptv-org/core/issues/131) |
| tv-web (webOS, Tizen, Roku) | server only; its own screen state is not checked |
