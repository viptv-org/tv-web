# DOWNLOADS-001 — Download episodes, seasons and series for offline playback

Status: **proposed**, owner request
([app#1185](https://github.com/viptv-org/app/issues/1185), storage limit and
expiry in [design#241](https://github.com/viptv-org/design/issues/241)). The
details sheet, source choice, download-mode source list, downloaded-source badge,
completed-row source line and subtitle setting record the shipped UI at app
`d217c817` ([app#1196](https://github.com/viptv-org/app/pull/1196)).
Android phone and tablet first; desktop when `platformDownloads()` returns an
engine there. Web, iOS and TV show no download control, page or setting: a
platform without downloads leaves them absent, never disabled.

The shared contract is `downloads/Downloads.kt` in the app
(`DownloadState`, `DownloadItem`, `DownloadStorage`, `DownloadSettings`,
`Downloads`); the core PR owns it and this spec names its fields.

## Starting a download

| Where | Action | Downloads |
|---|---|---|
| Episode row (Details, every layout with downloads) | download control | that episode |
| Movie page, beside **Play** | **Download** | the movie |
| Series page actions | **Download season** | every released episode of the selected season |
| | **Download next 3** / **5** / **10** | that many released episodes from the next unwatched one |
| | **Download series** | every released episode |

A bulk action skips episodes already queued, downloading or downloaded. The
pressed control shows its new state in the same frame
([instant feedback](../../viptv-design-system/components.md#9-feedback)): the
row turns **Queued** before any network call.

## Choosing a source

An episode control or a movie's download action opens its menu on long-press or
right-click; the accessibility action invokes **Choose source…** directly. Before
a download exists the menu holds **Download** and **Choose source…**; after it,
the item menu has **Change source**, and the accessibility action becomes
**Change source**. The menu is titled `S1 E3 · [title]` (the movie title for a
movie). On a Downloads page row the control menu also has **Download details**.
**Choose source…** and **Change source** open the [download-mode source
list](#download-mode-source-list) for that episode or movie; a pick downloads it,
replacing the current source when one exists, and closes the list. When the list
is opened from the Downloads page, a pick and Back both return to Downloads,
where the new progress shows; a list opened from a title's Details page returns
to Details. A failed
switch keeps the old file and shows `Couldn't switch source: [reason]` on the row
and in the sheet.

A series' **Download** menu adds **Choose source…** when it has a next unwatched
released episode. The picker opens for that episode; picking a release downloads
that episode and then opens **Download more from this release?** with the release
line `[provider] · [quality]` and **Next 3**, **Next 5**, **Next 10**, **Rest of
season** and **Not now**. A count or **Rest of season** downloads those episodes
of that season from the same release; **Not now** or closing dismisses. A pick
for a single movie or episode asks nothing.

## Source choice

A download uses the Best match ranking
([SRC-BEST-MATCH-001](source-best-match.md)) restricted to sources this device
plays **directly**; a source that needs the playback gateway is not
downloadable. Within that set: HTTP (debrid or direct) before torrent, nothing
above the quality cap, and the smaller file between equal ranks. A torrent is
used only when the device torrent runtime can write the whole file to storage.
The chosen release is remembered through source memory (binge group, source
fingerprint), so later episodes of the series take the same release.

The URL comes from playback admission with `"purpose":"download"`: no lease,
no Continue Watching or viewing side effects. An expired provider URL is
recovered by re-discovering the same release (fingerprint, then label and
size) and resuming with an HTTP `Range` request.

## Language check

When the file is saved, its tracks and the add-on subtitles fetched with it are
checked against the profile. The download passes with audio or full-dialogue
subtitles the profile
[understands](source-best-match.md#can-be-followed). Signs and songs tracks do
not count as dialogue. A track without a language, or a file whose tracks can't
be read, is unknown and passes.

- **Chosen by Best match:** a failing download is replaced by the next source,
  at most twice and with at most 5 GB of replacements in total. The first file
  stays playable until a replacement passes, and is not swapped while it plays;
  a replacement that also fails is deleted. When none passes, the first file
  stays. A replacement never removes another download to make room; without
  space it is given up.
- **Picked by the viewer:** never replaced. Further episodes downloaded from a
  release the viewer picked count as picked while that release serves them.
- **Saved before this check:** never replaced or deleted.

A failing file that stays shows `No [English] subtitles` in danger, under the
source line on its Downloads page row and under the title in **Download
details**. While a replacement is on its way, both read
`No [English] subtitles. Trying another source.` The file plays as before, and
**Change source** offers another. The line goes once the file passes, for
example when add-on subtitles arrive.

A release that failed is not remembered for later episodes and is not picked
again for the same title. For other episodes of the series, Best match downloads
from its release group only when no other source is left.

Where the format allows it, the tracks are read from the start of the remote
file first, so a failing source is skipped before it is downloaded.

A subtitle add-on that fails or answers late has not answered yet; it never
counts as "no subtitles":

- No source is skipped because of it, and the file is saved as usual.
- A saved file that passes without it is not held up. For any other file, the
  add-ons that did not answer are asked again after 5, 15 and 30 seconds. Until
  then the file shows no message and is not replaced; other downloads go on.
- After about a minute the file is judged as if the add-on had no subtitles.
  The wait counts once per download: its replacements are judged after one
  request each.
- The add-on is asked again when the app starts, when the connection returns
  and when the profile changes. Subtitles that arrive then are saved, the
  message goes, and a replacement still on its way is ended and deleted.

## Download-mode source list

The source picker serves downloads in the same drawer, sheet and panel geometry
as the play picker
([SRC-DRAWER-001](source-drawer.md#download-mode-and-downloaded-sources)), with
the heading and pane title **Choose a source to download** and no per-row menu.
Picking an allowed row downloads the title (or replaces its source) and closes
the list. Rows of the title that are already downloaded or downloading are
disabled, except the source of an incomplete download, which can be picked to
fetch it again ([DL-INCOMPLETE-001](incomplete-download.md)); blocked rows are
dimmed, disabled and show their reason:

| Blocked row | Reason |
|---|---|
| Torrent source | `Torrent sources can't be saved to this device.` |
| HLS, M3U8, DASH or MPD delivery | `Needs the server to convert it, so it can't be saved to this device.` |
| The same without an account | `Only streams, so it can't be saved to this device.` |

A blocked row never carries the **Best match** mark in this list. When the best
match is blocked, the mark is on the first row in ranking order that can be
saved and passes the
[hard filters](source-best-match.md#hard-filters-autoplay-and-grouping), also
when that row is under **All sources**; with no such row there is no mark. The
groups stay as ranked, and a filter does not move the mark.

In both play and download mode, a completed download's source is pinned first
under the **DOWNLOADED** group header (displayed uppercase as a group label),
keeping its **Best match** flag when it has one. Its row carries the
**Downloaded** badge (beside the provider or first on the tag line,
[SRC-ROW-BADGES-001](../../viptv-design-system/components.md#6-cards-and-tiles))
and the line `On this device · [2.0] GB` (`On this device` when the size is
unknown; `Incomplete · ends at [1:48:00]` for an incomplete download), above the
add-on's own text and tags. In play mode the row stays selectable and plays the
local copy. A row downloading that title shows a progress ring and `[42]%` with accessible name
**Downloading [42]%**.

## States

`DownloadState`, as a row shows it:

| State | Control (episode row) | Downloads page line |
|---|---|---|
| none | download icon | — |
| `Queued` | ring, no fill | `Queued` |
| `Resolving` | spinning ring | `Finding a source` |
| `Downloading` | ring filled to progress | `[42]% · [1.1] of [2.6] GB` (`[1.1] GB` while the total is unknown) |
| `Paused` | ring at progress, pause glyph | `Paused · [42]%` |
| `WaitingForNetwork` | ring at progress, pause glyph | `Waiting for Wi‑Fi` (Wi‑Fi only on) or `Waiting for a connection` |
| `WaitingForSpace` | ring at progress, pause glyph | `Storage limit reached` |
| `Completed` | check | the source line `[provider] · [1080p] · [2.4] GB` when the provider is known (otherwise `[1080p] · [2.4] GB`, adding `· Kept` when kept), or `Watched · deletes in [23 h]` (`Watched · kept`); **Kept** sits above the source line when kept |
| `Failed` | alert icon | `Couldn't download` · the `failure` text |

A tap on the control:

- none: starts the download.
- `Failed`: retries it (offline, opens its menu).
- active (`Queued` to `WaitingForSpace`): a menu with **Pause** (or
  **Resume**), **Change source** and **Cancel download**. Cancel removes the
  partial file.
- `Completed`: a menu with **Play**, **Keep** (**Don't keep** while `keep` is
  on), **Change source** and **Delete download**.

Each item menu also has **Download details** on a Downloads page row.
Long-press or right-click opens the control menu; **Pause**, **Resume**, **Try
again** and **Change source** are disabled offline with **Needs a connection**.
The Downloads page rows carry the same actions as buttons and menu items.

## Downloads page

Reached from **Downloads** in the [Profile menu](#profile-menu), from the
**Downloads** entry at the top of **My List**, from the offline banner and page
state, and by the offline cold start. No bottom bar tab or rail item leads to
it. Title **Downloads**.

- The page keeps the tab-page shell: on phone the header reads **Downloads**
  with the avatar, and the bottom bar shows with no tab current; on tablet
  and desktop the rail shows with no item current.
- Back returns to the page that opened it. As the offline cold-start landing
  it is the first page, so Back acts as it does on Home.

- The profile's own downloads come first. What else the page lists depends on
  the profile: [Whose downloads the page shows](#whose-downloads-the-page-shows).
- Above the list a storage bar: used download bytes against the limit, with
  `[12.4] GB of [50] GB used · [31] GB free on this device` (`[12.4] GB used ·
  [31] GB free on this device` with **No limit**).
- Movies first, then series; each series groups its seasons, each season its
  episodes in order. A row: still or poster, `S1 E3 · [title]`, the state
  line, the control. A group header shows the series, its download count and
  total size, and **Delete** for the group (accessible name **Delete
  [series]**), which asks first: **Delete [series]?** · `This deletes [6]
  downloads and frees [8.4] GB on this device.` · **Cancel** · **Delete**.
- **Delete watched** in the header deletes every watched download that is not kept and
  shows **Deleted [N] watched downloads**. It is absent when
  none qualifies. It never touches another profile's downloads.
- **Delete all** beside it asks first. It is absent when the page lists no
  download. On phone the two buttons sit under the storage bar.
- Tapping a row opens its [Download details sheet](#download-details-sheet); the
  control on the row opens its menu. A row whose source has a provider shows
  `[provider] · [quality]`; a completed row adds `· [size]`
  (`Torrentio · 1080p · 2.4 GB`), and its state line then omits the repeated
  quality and size. A failed source switch keeps the old file and adds
  `Couldn't switch source: [reason]` in danger.
- A completed file that turned out to end too early reads `Incomplete · ends at
  [1:48:00]` and offers **Download again** (proposed,
  [DL-INCOMPLETE-001](incomplete-download.md)).
- Empty: **No downloads yet** · `Download episodes from a title's page to
  watch them without a connection.` · **Browse** (to Home; absent offline).

## Whose downloads the page shows

| | Adult profile | Kids profile |
|---|---|---|
| Its own downloads | listed first, every action | listed, every action |
| Other profiles' downloads on this server | listed below, each profile under its name, **Delete** only | not listed, and nothing says there are any |
| Downloads from another server | one line with their size, **Delete** only | not shown |
| Storage bar | every download on the device | its own downloads |
| **Removed [N] old downloads to make space** | every profile's | its own |
| **Delete all** | every profile's on this server | its own |

- A profile counts as adult only when the device knows it isn't a kids profile
  and it has no limit. While that isn't known, the page shows what a kids
  profile sees.
- Another profile's section is headed by the profile's name (**Another profile**
  when it isn't known) over `[4] downloads · [8.1] GB`. Its rows show the still,
  the title and the state line, then **Delete**, with the accessible name
  **Delete [S1 E3 · title]**. They open no details sheet and offer no **Play**: a
  download plays only on the profile that made it.
- **Delete** on such a row asks first: **Delete [title]?** (an episode:
  **Delete [series] · [S1 E3] · [title]?**) · `This deletes it from [Mika]'s
  downloads and frees [1.4] GB on this device.` · **Cancel** · **Delete**. On
  another profile's series the line reads `This deletes [6] of [Mika]'s downloads
  and frees [8.4] GB on this device.` Without a known name both say `another
  profile's downloads`; with nothing on the device yet both leave out the size.
- The row, or the whole series, goes in the frame of the confirming press. Focus
  that was on its **Delete** moves to the next row's, or to the previous one after
  the last. A download still running stops first. It is gone from the profile
  that made it as well.
- **Delete all** opens **Delete all downloads?** · `This deletes [N] downloads
  from all profiles and frees [8] GB on this device.` (without **from all
  profiles** when no other profile has any) · **Cancel** · **Delete**. Kept
  downloads and downloads still running go too. Downloads from another server
  stay.
- Downloads from another server show at the end of the list as `[6] GB used by
  downloads from another server` with **Delete**, which opens **Delete downloads
  from another server?** · `This deletes [N] downloads and frees [6] GB on this
  device. They won't be there when you go back to that server.` · **Cancel** ·
  **Delete**. No title, profile or server is named.
- **No downloads yet** shows only when the page has neither the profile's own
  downloads nor another profile's.

## One server, one profile

A download, the progress watched offline that hasn't been sent, and the waiting
next episode belong to the profile that made them on the server it was signed in
to.

- Signed in to another server, none of them is listed, played or sent, even
  when a profile there has the same number. A download still running stops.
- The files stay. Back on the first server they are listed again, a stopped
  download goes on where it was, and the progress is sent. For a watched title the
  expiry starts again at that moment.
- While another server is signed in, its files are never deleted by expiry or to
  make space. They count towards the storage limit.
- A server is recognised by the id it reports. A server that reports none is
  recognised by its address. Downloads filed under an address move to the id the
  first time that address reports one, so a later change of address keeps them.
- Downloads saved before the app kept the server belong to the server that is
  signed in at the next start, or else to the first one signed in afterwards.
- Local mode counts as a server of its own. There the device asks its own
  add-ons for the source and the subtitles
  ([DL-WITHOUT-ACCOUNT-001](#download-without-an-account)).
- Recent searches, recent channels, remembered sources and the page to reopen are
  forgotten when another server signs a profile in.

## Download without an account

**DL-WITHOUT-ACCOUNT-001.** Download, Download next, Smart downloads and add-on
subtitles work the same without an account. The device asks its own add-ons,
ranks their sources as it does for Play and saves a source with a plain address.

- A source that only streams is skipped. In the source list its row is blocked
  with the reason above.
- A saved file that turns out to be a playlist or a web page is deleted and the
  next source is tried. This also holds with an account.
- When no source is left the download fails with its reason. It never stays
  **Queued** without one.
- Downloads left **Queued** by an app version that couldn't do this start by
  themselves.

## Download details sheet

Tapping one of the profile's own Downloads page rows, or **Download details** in its control menu,
opens the **Download details** sheet (bottom sheet on phone, centred otherwise;
Back, Escape, the scrim and its **Close** × dismiss). Opening a finished
download asks the app to probe its tracks when they are missing.

- Header: the series title when it is an episode, above `S1 E3 · [title]` (a
  movie's title), and the `failure` line when present.
- The source's own label and detail text, verbatim, when it has them.
- Facts, each only when known: **Provider**, **Quality** (`[1080p]`), **Size**
  (`[2.4] GB`), **Format** (`MKV`, uppercase).
- **Audio** and **Subtitles**, each row naming its track (`English`,
  `English · Commentary`; **Unknown language** when unnamed) with **Embedded**
  or **Add-on** at the end. An empty section reads `Listed when the download
  finishes.` before completion, **Checking tracks…** while a finished download
  has no listed tracks, then **No audio tracks found.** or **No subtitles.**
- A pinned footer below the scrolling content: **Play** (completed), **Change
  source**, **Keep** / **Don't keep** (completed), **Delete** (danger).
  **Play**, **Change source** and **Delete** close the sheet. Offline, **Change
  source** is disabled with **Needs a connection** and the sheet shows
  **Changing sources needs a connection.**

## Profile menu

The avatar opens the Profile menu on phone, tablet, desktop and web: the
shared anchored popover menu (`components.md` §8) with the profile header
(avatar, **Watching as**, the profile's name), a divider, then:

| Row | Icon | Opens | Present |
|---|---|---|---|
| **Downloads** | `Lucide.Download` | the Downloads page | only where the platform has downloads |
| **Switch profile** | `Lucide.Users` | Who's watching? | always |
| **Settings** | `Lucide.Settings` | Settings | always |

| Layout | Avatar | Rows |
|---|---|---|
| Phone | 44 target, 28 avatar, right end of the tab-page header | Downloads, Switch profile, Settings |
| Tablet | bottom of the rail, under Settings (44 target, 36 avatar; 32 on a short rail) | Downloads, Switch profile, Settings |
| Desktop | bottom of the rail, under Add-ons and Settings (48 target, 32 avatar, radius 8) | Downloads where the desktop has downloads, Switch profile, Settings |
| Web | title bar, avatar with a chevron | Switch profile, Settings |
| iOS | header avatar | Switch profile, Settings |
| TV | top bar avatar | Switch profile, Settings |

- The menu opens in the frame of the tap, anchored to the avatar: below it in
  a header, beside it to the right and bottom-aligned in a rail. The trigger's
  accessible name is **Profile menu** on every layout.
- A row closes the menu and opens its page in the same frame. **Downloads**
  on the Downloads page only closes the menu.
- Escape, Back, a tap outside or a pick close the menu; focus returns to the
  avatar.
- Offline, the menu still opens; **Downloads** works, **Switch profile** opens
  the offline picker (`copy.md`, Profiles).

## Offline

- When and how the app is offline, its two messages, **Retry** and the page
  state are [OFFLINE-001](offline.md). The banner carries **Downloads** and
  hides on the Downloads page.
- A start with no network at all opens straight to Downloads.
- A downloaded title plays its local file whether online or not; nothing
  calls admission. Subtitles and audio come from the file.
- Watch progress made offline is queued on the device and sent when the app
  is back online, in order, so Continue Watching is right afterwards.
- Offline, network actions on the page are disabled with **Needs a
  connection**: **Try again**, **Resume** and **Change source**; the details
  sheet adds **Changing sources needs a connection.** **Play**, **Keep**,
  **Pause**, **Remove**, **Cancel download** and **Delete** stay enabled.

## Smart downloads

Setting **Smart downloads**: Off (default), 1, 3, 5. With N on, for a series
the profile is watching, the anchor is the last finished episode; it moves
only when an episode is finished, including on another device. The window is
the first N aired, unwatched, regular episodes after the anchor, downloaded
ones included. Finishing an episode queues the episodes in the window that
have no download and starts the watched-downloads expiry of the finished one.
When the window is not full, the next upcoming episode's air time is
remembered with the profile; at the next app opening or refresh after that
time the series is read again and a newly aired episode in the window is
queued. A re-check only queues episodes that aired after the air time was
remembered, so an episode the viewer deleted from Downloads is not brought
back. The next unwatched downloaded episode of such a series is protected
from eviction.

Turning Smart downloads off, removing the series from Continue Watching
(Undo restores it), or deleting all downloads of the series on the Downloads
page drops the remembered air time; deleting one episode does not.

A smart download whose episode aired less than 3 days ago is not Failed when
no source is found: it stays Queued and checks again after 1 h, then 3 h,
then every 6 h, persisted across app restarts, and becomes Failed with the
usual text once 3 days have passed. A download the viewer started by hand
still fails at once.

## Storage limit

Setting **Storage limit**: 10 GB, 25 GB, 50 GB (default), 100 GB, **No
limit**; never more than the device's capacity minus 2 GB, so options above it
are absent. The limit covers every profile and server on the device. Before a download starts and while it grows, the engine keeps the
total download bytes under the limit by deleting completed downloads in this
order:

1. watched episodes, oldest `watchedAtMillis` first;
2. other completed downloads, oldest `lastPlayedAtMillis` first (never played
   counts by `addedAtMillis`, as older than any played one).

Never deleted to make space: a queued or downloading item, the item playing
now, the protected smart-downloads episode, and a kept item. When nothing can
be deleted, because only these remain,
the new item stays in `WaitingForSpace` and starts by itself once space
frees (a deletion, a raised limit). The page shows above the list
**Storage limit reached** · `Raise the limit or delete downloads to continue.`
with **Raise limit** (opens the limit setting) and **Manage** (scrolls to the
largest group).

Every eviction is shown once, as a notice on the Downloads page the next time
it opens (or at once if open): **Removed [N] old downloads to make space**
(**Removed 1 old download to make space**). The removed rows are gone.

## Watched downloads expire

Setting **Delete watched downloads**: **Right after watching**, **After 1
hour**, **After 1 day** (default), **After 1 week**, **Never**. An episode is
watched (`watchedAtMillis`) when playback reaches 90 % or its credits; its
expiry (`expiresAtMillis`) counts from when the player is left. The row reads
`Watched · deletes in [23 h]` (`[45 min]`, `[6 d]`; **Right after watching**
deletes on leaving the player and shows no line). A movie follows the same
rule. A watched download opened again stays watched, with the same expiry,
below 5 % of its length
([WATCH-REOPEN-001](reopen-finished-title.md)).

## Keep

**Keep** sets `keep` on a completed download: it is never deleted
automatically, neither by expiry nor to make space, and goes only when the
viewer deletes it from its row or its group; **Delete watched** passes it
by. A kept watched
row reads `Watched · kept`, any other kept row ends `· Kept`. **Don't keep**
clears it: a watched item's expiry restarts from now, and the item is again
evictable in its turn.

## Kids profile limits

A kids profile's downloads follow its age limit, its approved and blocked
titles and its setting for titles without a rating. The server decides per
title, and the device keeps the answer.

- Once the device knows a title is no longer allowed, that title leaves the
  profile's Downloads page and doesn't play from the device. A download still
  running for it stops.
- The file stays. When the title is allowed again it is listed again without a
  new download, and a stopped download goes on where it was. For a watched
  title the expiry starts again at that moment.
- A file held back this way is never deleted by expiry or to make space. It
  counts in the storage bar.
- A download that is playing when its title stops being allowed closes, with the
  position saved and the notice **This title is no longer available on this
  profile.** It returns to the page the title was opened from, never to the
  title's own page or its source list.
- Without an answer the last one applies, also offline and after a restart. A
  title the server never answered for on a kids profile is held back until it
  does.
- Only the refused episodes of a series leave.
- A profile without a limit sees every row of its own.

The device asks when the profile opens, when its limits changed, and every 30
seconds while a download plays or transfers.

## Settings › Downloads

Under **This device** ([ACCT-SPLIT-001](account-and-profile-settings.md)),
saved on the device. A change applies at once.

| Row | Description | Values | Default |
|---|---|---|---|
| `Download on Wi‑Fi only` | `Waits for Wi‑Fi before downloading.` | switch | on |
| `Download quality` | `Highest quality to download.` | `Best`, `1080p`, `720p`, `480p` | `1080p` |
| `Storage limit` | `Old downloads are deleted to stay under it.` | `10 GB`, `25 GB`, `50 GB`, `100 GB`, `No limit` | `50 GB` |
| `Delete watched downloads` | — | as above | `After 1 day` |
| `Smart downloads` | `Keeps the next episodes of a series you're watching downloaded.` | `Off`, `1`, `3`, `5` | `Off` |
| `Download subtitles` | `Saves add-on subtitles in your language with each download.` | switch | on |

Below the rows: `[12.4] GB used by downloads · [31] GB free`. With **Download
subtitles** on, a completed download fetches the profile's add-on subtitles for
its preferred language while online and keeps them with the file.

## Failure

| Cause | `failure` text |
|---|---|
| No directly playable source | `No downloadable source found.` |
| Source failed and re-discovery found no match | `The source stopped working.` |
| Device storage full (not the limit) | `Not enough space on this device.` |
| The picked source served a [stand-in clip](stand-in-clip.md#downloads) | `This source isn't ready yet.` |
| Anything else | `Something went wrong.` |

A failed row offers **Try again** and **Remove**.

## Acceptance

1. Tapping an episode's download control shows **Queued** in that frame; it
   moves through Finding a source and a filling ring to a check.
2. **Download next 3** from S1 E4 unwatched queues E4–E6 and skips any already
   downloaded.
3. With Wi‑Fi only on and mobile data, a queued item reads `Waiting for
   Wi‑Fi` and starts when Wi‑Fi returns.
4. In airplane mode the app opens on Downloads; a completed episode plays;
   its progress reaches Continue Watching after the network returns.
5. With a 10 GB limit and 9 GB used, a 2 GB download deletes a watched episode
   first, then the least recently played completed one, and the page shows
   **Removed 1 old download to make space**.
6. When everything stored is downloading, playing, protected or kept, the new item
   reads `Storage limit reached` with **Raise limit** and **Manage**, and
   starts by itself after **Raise limit** to 25 GB.
7. With **After 1 day**, an episode finished and left reads `Watched · deletes
   in 23 h` an hour later and is gone a day later; **Keep** stops that, and
   the kept episode is never deleted to make space.
8. With Smart downloads 3, finishing E2 queues the next three released
   episodes not yet downloaded.
9. Web, iOS and TV show no download control, page, Profile menu row or
   setting.
10. On an Android phone the bottom bar holds Home, Live, Calendar and My List
    only. Tapping the header avatar opens the Profile menu in that frame with
    **Downloads**, **Switch profile** and **Settings**; **Downloads** opens the
    Downloads page with no tab current, and Back returns to the page the menu
    was opened on.
11. On an Android tablet the rail has no Downloads item; the rail avatar opens
    the same Profile menu beside it instead of going straight to Who's
    watching?, and **Switch profile** there opens Who's watching?.
12. On desktop the rail has no Downloads item and ends with the avatar, which
    opens the Profile menu; it lists **Downloads** only when the desktop has
    downloads. Escape closes it and focus returns to the avatar.
13. The **Downloads** entry atop My List, the offline banner's **Downloads**
    and the offline cold start still open the Downloads page.
14. Tapping a row opens **Download details** with the source text, facts and
    tracks; opening asks for a track probe, and a finished download with none
    reads **Checking tracks…**. **Play**, **Keep** / **Don't keep**, **Delete**
    and **Change source** sit in its footer; offline **Change source** is
    disabled with **Needs a connection** and **Changing sources needs a
    connection.** A completed row with a provider shows
    `Torrentio · 1080p · 2.4 GB`.
15. A control's long-press, right-click or accessibility action offers **Choose
    source…** before a download and **Change source** after; a pick downloads
    that title. On a series, **Choose source…** targets the next unwatched
    episode and then offers **Download more from this release?** with
    `[provider] · [quality]`, **Next 3**, **Next 5**, **Next 10**, **Rest of
    season** and **Not now**; **Rest of season** downloads that season from the
    release.
16. Download mode reads **Choose a source to download**, has no row menu,
    disables downloaded and downloading rows and dims blocked rows with their
    reason. A completed download is pinned first under **DOWNLOADED** above
    **Best matches**, keeps **Best match** if it had it, and shows the
    **Downloaded** badge and `On this device · 2.0 GB`; in play mode it stays
    selectable.
17. Settings › Downloads shows **Download subtitles** (on by default); turning
    it off stops downloading add-on subtitles.
18. English wanted, Best match saves a Japanese file with only Chinese
    subtitles and no add-on has English ones: the next source downloads while
    the first stays playable, then takes its place. With no better source, the
    first stays with `No English subtitles`.
19. The same file picked by hand stays, with `No English subtitles`. A file
    whose subtitle track has no language shows no message.
20. The file of 18, with a subtitle add-on that does not answer, shows no
    message for about a minute while the next download runs, then counts as
    failing. When the add-on answers after the next app start with English
    subtitles, they are saved, the message goes and the file is not replaced.
21. With downloads on two adult profiles and a kids profile, an adult profile
    lists its own first and the other two under their names, each row with
    **Delete** only. **Delete all** names the count and size of all three and
    clears the page of every profile.
22. On the kids profile the page, the storage bar, the notices and **Delete all**
    cover its own downloads, and nothing says there are others.
23. **Delete** on another profile's row or on a series deletes nothing until it is
    confirmed; the confirmation names the profile, the count and the size. The
    confirming press removes the rows in that frame and moves focus to the next
    row's **Delete**.
24. A title downloaded and watched offline on server A isn't listed, played or
    sent after signing in to server B with a profile of the same number. An adult
    profile there sees one line with the size. Back on A it plays and its progress
    is sent.
25. Server A moves to a new address: its downloads are still listed when it had
    reported its id before.
