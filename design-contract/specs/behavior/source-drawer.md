# SRC-DRAWER-001 — Source drawer width, stacking over web Details and the player, no best-match hint

Status: **proposed**, owner decision 2026-10-27
([app#60](https://github.com/viptv-org/app/issues/60),
[design#24](https://github.com/viptv-org/design/issues/24)). The KMP app
(phone, tablet, desktop, web and TV) already implements it; it becomes
baseline once device evidence is recorded.
Source revision: app `f80aa91`
([app#86](https://github.com/viptv-org/app/pull/86)):
`sourceDrawerWidth` and the panel layout in
`features/sources/SourcesScreen.kt`, the web layer in
`features/sources/BrowserSourceDrawer.kt`, the TV status row in
`features/sources/TvSourcesScreen.kt`, and the Details/Sources route in
`App.kt`. The owner decided while the app was being built, so this contract
records what shipped. The evidence is desktop UI tests
(`BrowserSourceDrawerTest`, `SourceDrawerLayoutTest`) and a web-build capture
at 1440×900 with preview data. No device evidence is recorded yet.

## Intent

Give the quality badge, the provider and the add-on's own text
(SRC-ROW-TEXT-001) more room on wide desktop and web windows. Keep the title's Details visible behind the
source drawer on web, so choosing a source feels like a step inside Details
and closing it puts the viewer back where they were. Remove the hint about how
Play picks a source from every source picker: it repeats a setting and takes
space from the list.

## Drawer geometry

Platform keys follow [components.md](../../viptv-design-system/components.md)
(P phone, D desktop app and web, T TV).

| Layout | Source picker container |
|---|---|
| D (desktop app, web), window 640 wide or more | Right drawer, full height, width `min(720, 0.55 × window)`, never under 460 |
| D, window under 640 wide | The phone bottom sheet (unchanged) |
| Tablet | Right drawer, 460 (unchanged) |
| P | Bottom sheet (unchanged) |
| T | Right panel (unchanged) |

So the D drawer is 720 from a 1310-wide window up, 55 % of the window between
about 836 and 1310 (605 at 1100), and 460 from 640 to about 836. (The app's
`sourceDrawerWidth` also caps the drawer at the window width, which no drawer
layout reaches, because a window under 640 already gets the sheet.) Every
other D drawer stays 460 (`layout.desktop.drawer-width`). The scrim is the D overlay scrim (0.55). It
closes the drawer on a click and never takes keyboard focus, on any layout.

## Web: the drawer over the Details dialog

On web, a title's Details is a dialog floating above the page. Before this
change, opening the source picker from it removed the dialog. Now:

- **Entry from Details:** a source drawer opened from the dialog opens in its
  own layer **over** the dialog. Its 0.55 scrim covers the dialog and takes its pointer input. The
  dialog stays composed: same season, same scroll position, same episode list.
  Opening the drawer does not refetch the title's metadata, and episode paging
  in the dialog pauses while the drawer is open.
- **Focus:** keyboard focus starts on the drawer's × (Close). Tab keeps focus
  inside the drawer; it never reaches the dialog behind it.
- **Close:** Escape, the ×, or a click on the scrim closes only the drawer.
  Escape acts on key up, and its key down is swallowed so the dialog
  underneath does not also close. The dialog is shown unchanged and is not
  refetched. Its own Escape and dismissal work again once the drawer is
  closed, and it can open the drawer again.
- **Entry from Home** (a Continue Watching tap): the drawer opens over Home,
  as before. If the title's Details arrive while it is open, they are not
  slotted in under it. Closing the drawer opens them
  (the existing return to Details).
- **Play:** choosing a source starts playback as before. Back from the player
  returns to the drawer over the same Details dialog
  ([Back from the player](#back-from-the-player)).

The desktop app keeps its own Details page under the drawer and is unchanged
apart from the width. Phone, tablet and TV are unchanged apart from the hint.

## In the player

Status: **proposed**
([design#288](https://github.com/viptv-org/design/issues/288)). Source
revision of the behaviour it replaces: app `edge` `ad1329a0`, where
`chooseAnotherSource` in `state/ControllerPlayback.kt` calls `closePlayer()`
and opens the picker over the page the player came from. Implemented by
[app#1444](https://github.com/viptv-org/app/issues/1444) (local player) and
[app#1443](https://github.com/viptv-org/app/issues/1443) (Cast controller).

The source picker opens over the player the way **Audio & subtitles** and
**Episodes** do. The player stays on screen, keeps its lease and keeps
playing until the viewer picks a different source.

### Entry

- **Streams** in the player's controls (D right group, P tools row, T
  controls row) and **Choose another source** on the player's failure page
  and fallback notice open the picker. The player route stays `Player`; the
  page the player was opened from is not shown.
- In the web player below 1000 wide, **Streams** shows its icon alone, still
  named **Streams** (or the source), when the word doesn't fit beside the
  other controls. It is never cut to **Stre…**.
- VOD: the picker lists the sources of the title or episode that is playing.
  If the player was started from a picker in this session, its rows, provider
  and quality filters show at once, and no new discovery request is sent;
  otherwise discovery runs inside the picker with the usual
  `Finding sources` / `Still checking sources` status. The source that is
  playing stays listed through the search, including when it finds nothing
  else or fails; new rows arrive without moving the rows already shown, the
  scroll position or focus.
- Live: the picker lists the playing channel's sources from the Live source
  path, never stream add-on discovery. A channel with one source lists that
  row alone.
- The source that is playing is marked **Playing** on its row, with the
  selected-row accent border (3 on D, the focus-ready accent on P and T). On
  T it takes the focus when the picker opens; if it is not in the list, the
  first row does.

### Container

| Layout | In-player picker |
|---|---|
| D (desktop app, web), window 640 wide or more | The source drawer above (`min(720, 0.55 × window)`, never under 460), full height of the player |
| D under 640, P portrait | The phone bottom sheet |
| P landscape | Full-height source end sheet, 0.82 × the window width |
| Tablet | Right drawer, 460 |
| T | Right panel, 820, over the 0.6 scrim |

The scrim covers the picture and the control layer; it takes pointer input
and closes the picker on a click or tap. In fullscreen the picker opens
inside the fullscreen player and fullscreen stays on. Motion is §8's.

### Playback while it is open

- Playback carries on behind the scrim: picture, sound, position and
  Continue Watching progress keep moving, and the lease is held. Live stays
  on the live stream. A paused player stays paused.
- The control layer stays shown under the scrim (the open-panel rule) and
  hides on its normal idle timer only after the picker closes.
- Player keys do nothing while it is open: on web Space, arrows, `F` and `M`
  act on the picker; on T the remote's media keys act on the player only
  after the picker closes.

### Focus, Back and Escape

- Web: focus starts on the ×, and Tab stays inside the picker. The desktop
  app is pointer-only (DESK-PLAYBACK-2026-10-03).
- T: focus starts on the playing row (above). Back closes the panel.
- Escape (key up, its key down swallowed), Back (system, browser or remote),
  the × and a scrim click close only the picker. Playback is untouched: no
  reopen, no seek, no lease change, fullscreen unchanged. Focus returns to
  **Streams** on web and T (to **Choose another source** when the picker came
  from the failure page). Back from the player afterwards follows the
  player's normal exit.

### Picking a source

- **The playing source:** the picker closes in that frame and playback
  continues; nothing reopens.
- **Another source:** the picker closes in the frame of the pick, and the
  player replaces the stream in place, following DESK-PLAYBACK-2026-10-03:
  the outgoing stream's picture and sound stop and its lease is released
  first, then the replacement prepares with the player's opening state
  (`Starting playback`, T `Opening stream…`) over an empty picture. VOD opens
  at the position shown when the pick was made, which is also saved as
  Continue Watching progress. Live opens at the live edge. The player's
  title, episode, Back target and Up Next stay the same.
- **A paused player:** if the viewer had paused, another source, **Try again**
  and an automatic next source open paused too. A pause made by the failure,
  the end of the title or a visit to Settings does not count: the source plays.
- The replacement becomes the playing source: reopening the picker marks it
  **Playing** and keeps the provider and quality filters the viewer left.
- **The replacement fails:** the player stays open and empty (no previous
  picture, sound, duration or tracks) and shows the player's failure page,
  **This source stopped working**, with **Try [next source]** /
  **Choose another source** / **Back**. **Choose another source** reopens the
  in-player picker with the failed row still listed. **Back** exits the
  player as usual.
- A failed discovery with no other rows or an empty search keeps the playing
  source listed; the picker's failed or torrent-only state shows beside it.
  Closing it returns to the stream that is still playing.

### Cast controller (PLAY-CAST-001)

**Streams** and **Choose another source** on the expanded Cast controller
open the same picker over the controller (phone bottom sheet or landscape end
sheet, web drawer), with the same listing (Live: the channel's sources) and
the source playing on the TV marked **Playing**. The controller stays
expanded underneath and the TV keeps playing. Closing the picker returns to
the controller. A pick casts that source to the TV and the controller shows
**Preparing on TV**; it never starts local playback, whatever state the
previous cast was in. Only **Play here** moves playback to this device.

### VOD and Live parity

VOD titles, episodes and multi-source Live channels follow every rule above.
The differences are only the listing (title sources or channel sources) and
the opening position (shown position or live edge).

## No best-match hint

No layout shows a hint about how Play picks a source. The footer line
`Play always starts the best match. Change this in Settings › Playback.`
(desktop board: `Change it in`) and the TV idle line
`Play always starts the best match. Change how it’s chosen in Settings › Playback.`
are removed; the list takes their space.

TV keeps a status line under the list, with a spinner, only while it is
working:

- `Finding sources` while nothing has arrived yet;
- `Still checking sources` once sources have arrived but discovery is still
  in flight;
- `Opening stream…`, or the current opening stage, while a chosen stream
  opens.

An idle TV picker, the no-sources state and the torrent-only state have no
status line. Phone, D and TV share the discovery status
(`Finding sources` / `Still checking sources`) in
[SRC-OVERFLOW-001](../../viptv-design-system/components.md#6-cards-and-tiles);
TV adds `Opening stream…`. Source revision: app `9ddb5a0` (the merge of
[app#452](https://github.com/viptv-org/app/pull/452)),
`features/sources/TvSourcesScreen.kt`.

## The list belongs to one title

Status: **proposed**, owner report 2026-12-22
([app#1757](https://github.com/viptv-org/app/issues/1757)). Applies to every
layout, to play and download mode, and to the picker over the player.

- The line under the heading names the title the list is for, before the
  discovery status or summary. An episode carries its season and episode:
  `Severance · S1 E11 · Finding sources`. Until Details load, the title is the
  one on the card that was opened.
- The rows are always that title's. When the title changes (another episode
  row, the next episode, a downloaded copy, **Play here** after Cast), the rows
  of the previous one are dropped, never shown or started, and opening the list
  searches for the new title.
- Progress is saved only on the episode whose source is playing.

## Download mode and downloaded sources

Status: **proposed**, shipped at app `d217c817`
([app#1196](https://github.com/viptv-org/app/pull/1196)). The source picker also
serves downloads ([DOWNLOADS-001](downloads.md#download-mode-source-list));
geometry, focus and dismissal are unchanged.

- Opened with **Choose source…**, **Change source** or the series follow-up
  ([downloads.md](downloads.md#choosing-a-source)), it is titled **Choose a
  source to download** and has no per-row menu. Picking an allowed row downloads
  the title (or replaces its source) and closes the picker.
- In both play and download mode a completed download is pinned first under the
  **DOWNLOADED** header, keeping **Best match** when it had it, with the
  **Downloaded** badge ([SRC-ROW-BADGES-001](../../viptv-design-system/components.md#6-cards-and-tiles))
  and `On this device · [size]`
  (`On this device` without a known size). The rest of the list keeps **Best
  matches** and **All sources**. In play mode the downloaded row stays selectable
  and plays the local copy. A row downloading that title shows a progress ring and
  `[42]%`, named **Downloading [42]%**.
- In download mode downloaded and downloading rows are disabled. Blocked rows are
  dimmed, disabled and carry their reason: `Torrent sources can't be saved to this
  device.` for a torrent, or `Needs the server to convert it, so it can't be saved
  to this device.` for HLS, M3U8, DASH or MPD delivery. The **Best match** mark
  is on the best row that can be saved
  ([downloads.md](downloads.md#download-mode-source-list)).

## Back from the player

Status: **proposed**, owner report 2026-12-15
([app#1492](https://github.com/viptv-org/app/issues/1492)). Applies to phone,
tablet, desktop, web and TV, and to every way VOD playback starts: Continue
Watching, Details **Play**, an episode pick, a downloaded copy, a remembered
source, a best-match start, the next episode and **Play here** after Cast.

Back from the player walks, in order:

1. **The source picker** for the playing episode or movie, when it was shown
   for this start, even only for the [best-match grace](source-best-match.md#start).
   It shows the rows it had, with the downloaded copy pinned, and starts
   nothing on its own. When that list was not fully searched, the page
   searches on arrival with the rows it kept in place, keeping the scroll
   position and focus while new rows arrive; offline the kept rows stay and
   no failure is shown. A fully searched list opens without a new search. A
   row found again keeps its place and focus under its fresh grant; rows not
   found again leave when the search finishes, except the one that was
   played.
2. **That title's Details** with its episode list (season of the playing
   episode), so another episode can be picked without playing this one. When
   the picker was never shown, Back from the player lands here first. Details
   load while the player plays; if they have not arrived, this step is
   skipped.
3. **The page playback started from** (Home, Continue Watching, Library,
   Search, Downloads…).

Each Back responds in the frame it is pressed. The in-player picker
([In the player](#in-the-player)) is closed by Back first and is not a step of
this path. An episode switch inside the player (Episodes, Next, the next
episode countdown) keeps steps 2 and 3 and drops step 1. Live channels skip
step 2.

A completed download of the title is an instant best match: Play, Resume or an
episode pick opens the picker with the downloaded row pinned, and the copy
starts by itself after the 1.5 s grace, in **Best match** and **Always ask**
alike. Back, a pick or a drag during the grace cancels the start. **Choose
source**, download mode and a start with no connection skip the picker (the
last plays the copy at once). Starting it from the Downloads page, or
switching to it inside the player, plays it at once.

## Copy

Strings live in [copy.md](../../viptv-design-system/copy.md): the TV status
line above, the retired hint, the row marker **Playing** for the source
the player or the TV is playing, and the download-mode strings
([Downloads](../../viptv-design-system/copy.md#downloads)).

## Accessibility

The drawer is a pane titled `Choose a source`. The scrim is not focusable and
is not announced. On web, assistive technology and keyboard focus stay in the
drawer while it is open, and return to the Details dialog when it closes, or
to the player's **Streams** when it was opened in the player. The playing
row's accessible description ends with `Playing`.

## Superseded

These canvas boards stay as exported until the canvas re-exports them:

- `D3Sources`, `D3SourcesEmpty`, `D3SourcesTorrent` and the desktop
  component sheet `CmpDesk3` draw the source drawer 460 wide;
- `D3Sources` also shows the footer
  `Play always starts the best match. Change it in Settings › Playback.`;
- `M3Sources` shows
  `Play always starts the best match. Change this in Settings › Playback.`
  under the list;
- `Tv3Sources` shows the idle line
  `Play always starts the best match. Change how it’s chosen in Settings › Playback.`;
- `Tv3SourcesLoading` shows `Checking add-ons · 2 of 3 done · 4 sources so far`.
  The app shows `Finding sources` / `Still checking sources` (no done count).

No board shows the drawer over the web Details dialog.

## Acceptance

1. **SRC-DRAWER-01:** on desktop and web the source drawer is 720 wide at
   1440 and 2560, 605 at 1100 and 460 at 800.
   It sits at the right edge, full height. Under 640 wide it is the phone
   bottom sheet. The tablet drawer is 460 at 1280×800; the phone sheet and TV
   panel are unchanged.
2. **SRC-DRAWER-02:** a long release line that wraps in the 460 drawer takes
   visibly fewer lines in the 720 drawer at 1440.
3. **SRC-DRAWER-03:** web, 1440×900. Open a series' Details, scroll to season
   2, and choose a source for an episode. The drawer opens over the dimmed
   dialog, focus is on the ×, and no metadata request is sent. Repeated Tab
   keeps focus inside the drawer.
4. **SRC-DRAWER-04:** from SRC-DRAWER-03, Escape closes only the drawer. The
   dialog shows season 2 at the same scroll position, no metadata request is
   sent, and the route is Details. Escape pressed straight after the drawer
   opens behaves the same.
5. **SRC-DRAWER-05:** from SRC-DRAWER-03, a click on the scrim over an episode
   row closes only the drawer. It does not activate that episode and sends no
   second source request. The × does the same, and the dialog can open the
   drawer again.
6. **SRC-DRAWER-06:** web, from Home, a Continue Watching tap opens the drawer
   over Home, with no Details dialog under it. Closing it opens the title's
   Details.
7. **SRC-DRAWER-07:** web, choose a source from the drawer over Details, then
   Back from the player. The drawer is shown over the same Details dialog.
8. **SRC-DRAWER-08 (failure):** web, over Details, discovery fails or returns
   no sources. The drawer shows its existing error or empty state over the
   dialog, and closing it returns to the unchanged dialog.
9. **SRC-DRAWER-09:** no `Play always starts the best match` text at
   390×844, 1024×768, 1440×900, tablet 1280×800 or TV 1920×1080.
10. **SRC-DRAWER-10:** TV shows `Finding sources` while nothing has arrived,
    `Still checking sources` once sources have arrived but discovery is
    still in flight, and `Opening stream…` while a stream opens. Idle, the
    status line is absent and the list fills its space.
11. **SRC-DRAWER-11 (entry):** web 1440×900, desktop 1280×800, tablet
    1280×800, phone 390×844 and 844×390, TV 1920×1080. Play a movie at 12:00
    and open **Streams**. The picker opens over the player in the container
    of its layout, the route is still `Player`, Details is not shown, the
    picture and sound keep playing and the clock keeps moving. The playing
    row reads **Playing**; on TV it has focus, on web the × has it.
12. **SRC-DRAWER-12 (cancel):** from SRC-DRAWER-11, each of Escape, the ×, a
    scrim click and Back closes only the picker. Playback is at the position
    it had reached, no open or lease request is sent, fullscreen is as it
    was, and focus is on **Streams** (web, TV).
13. **SRC-DRAWER-13 (same source):** from SRC-DRAWER-11, choose the
    **Playing** row. The picker closes and playback continues without a
    reopen.
14. **SRC-DRAWER-14 (replace, VOD):** from SRC-DRAWER-11, choose another
    source at 12:30. The picker closes in that frame, the old picture and
    sound stop before the new source prepares, and the new source plays from
    12:30 on the same player. Back exits the player as it would have before
    the switch. Reopening **Streams** marks the new row **Playing** with the
    same filters.
15. **SRC-DRAWER-15 (replace, Live):** play a channel with three sources and
    open **Streams**. The picker lists those three (no add-on discovery
    runs), the playing one marked. Choosing another plays it at the live edge
    on the same player.
16. **SRC-DRAWER-16 (failure):** choose a source that fails to open. The
    player stays open and empty and shows **This source stopped working**;
    **Choose another source** reopens the in-player picker, and a working
    pick plays in place.
17. **SRC-DRAWER-17 (failed discovery):** in a player started from Continue
    Watching, open **Streams** while add-on discovery fails. The picker shows
    **Couldn't load sources.** with **Try again**; closing it returns to the
    stream that is still playing.
18. **SRC-DRAWER-18 (Cast):** cast a VOD title and a Live channel. **Streams**
    on the expanded controller opens the picker over it; closing returns to
    the expanded controller; a pick, including one made before the first
    frame or after **This source can't play on [device].**, plays on the TV
    and never in the local player.
19. **SRC-DRAWER-19 (download from Home):** phone 390×844, desktop 1440×900,
    web and TV 1920×1080. An episode is downloaded; tap it in Continue
    Watching. The picker shows with the downloaded row pinned, and the copy
    plays by itself after about 1.5 s. Back shows the picker; Back shows the
    episode's Details with its episode list; Back shows Home.
20. **SRC-DRAWER-20 (no picker shown):** with **Best match**, Continue
    Watching a streamed episode: Back from the player shows its Details, then
    Home. The same holds for the next episode and for **Play here** after
    Cast.
21. **SRC-DRAWER-21 (grace cancelled):** in SRC-DRAWER-19, Back during the
    grace closes the picker onto Details and nothing plays.
22. **SRC-DRAWER-22 (one title):** phone 390×844, desktop 1440×900 and TV
    1920×1080. Episode 11 is downloaded. Open episode 10's list, play a source
    and start episode 11 from the player. Back shows Details; a tap on episode
    11 opens a list named `S1 E11` with episode 11's sources only, and a pick
    plays episode 11.

## Unknowns

- No board draws the picker over the player; the containers above reuse the
  existing drawer, sheet and panel.
- Whether a phone held in landscape should use the end sheet (proposed) or
  the bottom sheet is an owner call open on design#288.

- No device evidence yet (web browsers on real hardware, desktop app windows,
  Android TV).
- SRC-DRAWER-07 and SRC-DRAWER-08 follow from the shipped route and drawer
  code; app#86's tests do not cover them.
- Canvas boards for the wider drawer, the drawer over the web Details dialog
  and the TV picker without the hint are still needed.
- The native desktop app disables Tab navigation
  ([DESK-PLAYBACK-2026-10-03](../../viptv-design-system/decisions.md#desktop-pointer-and-playback-corrections-desk-playback-2026-10-03));
  the focus rules above apply to web.
