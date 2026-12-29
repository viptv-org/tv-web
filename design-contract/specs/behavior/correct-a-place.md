# WATCH-CORRECT-001 — Marking a title and setting its place

Status: **proposed** ([app#2365](https://github.com/viptv-org/app/issues/2365),
[core#158](https://github.com/viptv-org/core/issues/158)).
Source revision: backend `edge`, `server/src/engine_v3/library.rs` (`correct`)
and `server/src/engine_v3/continuation.rs`; app `5013437fe` on `edge`,
`state/ControllerLibrary.kt` and `features/history`. At this revision a title
can be corrected only with an account.

## Intent

Someone who saw a title elsewhere, or finished it by mistake, can say so. The
app then treats the title as if that had happened in the player. It works the
same with and without an account.

## Where

- **Mark watched** or **Mark unwatched**: the title menu of a movie or a single
  episode, and History. The words and their order are in
  [copy.md](../../viptv-design-system/copy.md#home).
- **Resume at…**: History, for a title whose length is known.

## The rule

| | Mark watched | Mark unwatched | Resume at… |
|---|---|---|---|
| Place | the end | the beginning | the one entered |
| Watched badge, progress bar | badge, no bar | neither | bar, no badge |
| Continue Watching, episode | the next episode; without one, the entry reads **Watched** | this episode, from the beginning | this episode, resumable |
| Continue Watching, movie | leaves | leaves | resumable |
| Times watched | one more, unless it was already watched | one fewer, unless it was not | as for the state it ends in |
| Next start of the title | from the beginning | from the beginning | from the place entered |

1. A place at 90 % of the length or later marks the title watched. A place past
   the end is refused.
2. **Mark unwatched** doesn't bring back the place the title had before it was
   watched. Only a change that was not saved does that.
3. The corrected title is the newest in History. Its row keeps its place while
   History is open and stands first the next time the page is read.
4. A series stands in Continue Watching at the furthest episode played or
   marked. Correcting an earlier episode doesn't move it, unless that episode is
   left with a place to resume.
5. **A title removed from Continue Watching stays removed when it is corrected.**
   Marking isn't playing. It returns when it is played again, and a series also
   when an episode comes out after the removal. A title that has already returned
   stays when it is corrected.
6. A title of an add-on that was removed can still be corrected in History.
7. A title whose length isn't known can be marked either way. It has no
   **Resume at…**.

## Feedback

The control answers in the frame it is pressed: the menu row, the History row
and every card of the title show the new state at once. Continue Watching
follows as soon as the change is saved, without leaving the page.

A change that was not saved puts the former state back and says why in place
([REFUSED-WRITE-001](../../viptv-design-system/components.md#9-feedback)), also
when the device itself could not store it.

## Acceptance

Each scenario holds with an account and without one, and after the app was
closed and opened again.

1. **WATCH-CORRECT-1:** a half-watched episode is marked as watched from its
   title menu. Its card shows **Watched** in the same frame, and Continue
   Watching offers the next episode.
2. **WATCH-CORRECT-2:** that next episode, never played, is marked as watched
   from its Continue Watching card. The one after it takes its place.
3. **WATCH-CORRECT-3:** a watched episode is marked as unwatched. Continue
   Watching offers it from the beginning. Played to 0:30 and left, it resumes at
   0:30.
4. **WATCH-CORRECT-4:** a half-watched movie is marked as watched. It leaves
   Continue Watching, and History shows it first as **Watched**. Marked as
   unwatched, it starts from the beginning.
5. **WATCH-CORRECT-5:** in History, **Resume at…** 600 for a 24-minute episode
   makes it resumable at 10:00. 1,300 marks it as watched.
6. **WATCH-CORRECT-6:** a series removed from Continue Watching is marked as
   watched, as unwatched and given a place. It stays away each time. Played
   again, it returns.
7. **WATCH-CORRECT-7:** a removed series whose next episode came out after the
   removal is back in Continue Watching. Marking an episode doesn't take it away.
8. **WATCH-CORRECT-8:** the change can't be saved. The badge, the place and
   Continue Watching are as before, and the reason stands where it was pressed.

## Parity

| Part | State |
|---|---|
| Server | done, except rule 5: marking brings a removed title back, [backend#721](https://github.com/viptv-org/backend/issues/721) |
| Engine without a server | [core#158](https://github.com/viptv-org/core/issues/158) |
| App | with an account done, except the same-frame answer in History; without one [app#2365](https://github.com/viptv-org/app/issues/2365) |
| tv-web (webOS, Tizen, Roku) | server only; not checked |
