# LIVE-TV-001 — Native TV live guide and surfing

Status: **accepted**. Owner, 2026-12-10
([design#271](https://github.com/viptv-org/design/issues/271)): "we want to
mimic the native tv feel … example guides and stuff"; after the renders: "the
guide i like a mostly but only the a-grid-tv-guide-with-guide.png
a-grid-tv-banner-with-guide.png and the phone one." Source revision: app
`8cced0e1` (`edge`), `features/live/TvLiveScreen.kt`, `LiveGuide.kt`,
`features/player/TvPlayerScreen.kt`, `TvPlayerControls.kt`.

This spec covers the TV grid guide, the TV channel banner with surfing, number
entry and last channel, and the phone grid guide. There is no mini guide.
Channel names and detail lines are the clean name and **[City], [ST]** /
category / event detail of the channel directory; **LIVE** and **NEW** are the
guide's own flags.

## References

Patterns checked through public pages; no product's branding or art is reused.

| Pattern | Seen in | Source |
|---|---|---|
| Time grid: channel column (number, logo, name), 30-minute columns, a now line, programmes sized by duration | Cable/satellite boxes, Sling, Plex, YouTube TV, TiviMate | [Sling grid](https://techcrunch.com/2017/05/31/sling-tv-becomes-more-like-old-tv-with-the-addition-of-a-traditional-guide/), [Plex grid](https://www.engadget.com/2018/06/13/plex-tv-grid/), [YouTube TV guide](https://blog.youtube/news-and-events/youtube-tv-live-guide-and-library/) |
| The guide opens on the playing channel and current time; one key returns to playback; playback keeps running in a preview | Apple HIG, Plex, TiviMate | [HIG live-viewing apps](https://developer.apple.com/design/human-interface-guidelines/live-viewing-apps) |
| Category filters across the top, with Favourites and Recents | YouTube TV, Sling, Google TV Live tab | [Google TV help](https://support.google.com/googletv/answer/11167990) |
| **Jump to live** on mobile | YouTube TV mobile | [9to5Google 2026](https://9to5google.com/2026/01/11/youtube-tv-live-guide-redesign-2/) |
| Confirm the destination before the stream loads; Channel Up/Down, 0–9 and Last | Apple HIG, Channels DVR, Samsung TV Plus | [Channels remote docs](https://getchannels.com/docs/apps/remote-control/advanced/) |

## Data

- **Channel number** is the provider's own number (Xtream `num`, M3U
  `tvg-chno`) when it sends one, otherwise the list position (`ordinal + 1`)
  ([backend#421](https://github.com/viptv-org/backend/issues/421)). It shows
  before the logo wherever a channel is listed and is what number entry tunes.
- **Guide.** The backend serves programmes from the provider's daily
  `xmltv.php` (about 35 h ahead), with `get_short_epg` only as a fallback
  ([backend#423](https://github.com/viptv-org/backend/issues/423)). The app
  asks for the guides of the visible rows, plus one screen above and below,
  in one batched request when scrolling settles; a guide that arrives later
  replaces the Live blocks in place without moving focus.

## Today

The TV Live screen is a list with a detail panel, or a time grid when a
visible row has a guide; guides load one channel at a time
([app#1331](https://github.com/viptv-org/app/issues/1331)). The player treats
a channel like a title: no channel up/down, banner, number entry or last
channel.

## Shared rules

- **No empty cell, ever.** A row draws, left to right across the time window,
  its programmes and a **● Live · [detail]** block (red dot, **Live**, the
  channel's detail line: **Sports**, **Anchorage, AK**, **Fairview vs Dawson
  Creek (Home) · Wed 10:00 PM**) in every gap: before the first programme,
  between programmes and after the last. A row with no programme in view is
  one Live block across the window. An empty event slot reads **Nothing
  scheduled** without the dot. **Program information unavailable** never
  appears.
- A gap under 3 minutes is not drawn: the block before it runs to the next
  start, and its times still read the guide's own times.
- A block that started before the window starts with **‹**. A programme
  flagged live or new carries a **LIVE** / **NEW** badge after its title.
- **Now:** a 2-wide `#FF5A4E` line through the grid with the time in a red
  tag on the ruler; the ruler starts with **Today**. The block on now is
  `raised`, later blocks `surface`, the focused block filled `text.primary`
  with dark text.
- The grid scrolls right as far as the furthest programme end among the
  loaded rows, and left to the current half hour.
- **Live blocks are focusable.** OK or a tap on a block on now (programme or
  Live) tunes the channel; on a later programme it shows its details.

## TV grid guide

The TV Live page is the web/desktop Live page at TV scale (owner,
2026-12-15, [design#285](https://github.com/viptv-org/design/issues/285)):
the same controls, selected-channel panel and grid, with the remote's focus
rules below. Render reference: the browser Live page at 1920 × 1080.

- **Controls:** **Search channels** (`components.md` §4, Live's channel
  search), then one row with **Group: [group] ▾**, **Favourites** and
  **Organize** (FILTER-CHIP-001). **Group** opens the TV choice list with
  **All**, **Recent** and the provider's groups; Recent lists the last 20
  channels, newest first. A chosen group never falls back to All.
- **Selected-channel panel:** the guide line for the focused channel (the
  programme, or **No programme guide for this channel**), then a 16:9 tile
  on the left and, to its right, **[number] · [name]** with the quality
  badge, and **Watch**, **Favourite channel** and **Full guide** (`copy.md`
  §Live). The panel follows the focused row. The tile plays the playing
  channel with **● Playing · [number] [name]**; nothing plays → the focused
  channel's logo on `surface`.
- **Grid:** a **Channel** header over the channel column (number, logo,
  clean name with the quality badge under it; the playing channel's number
  in `#9AC7FF`), and a ruler of about 2.5 h in 30-minute columns. Blocks show
  the title with the start time under it. The selected row draws a 2.5 ring
  in the accent around both its channel cell and its block. The grid runs to the
  screen's bottom edge, cutting off the next row; there is no empty band
  under the last row.
- **Opens** from the Live tab and from the Guide key or Back while a channel
  plays full screen, on the playing channel's row at the current half hour,
  playback continuing in the tile. OK on the tile or on the playing
  channel's block on now returns to full screen.
- **Back climbs one level:** in the grid it stops the preview, scrolls to the
  first row and focuses **Group**; on the panel it focuses **Group**; on the
  controls it focuses the Live tab; on the navigation it is unchanged.
- **Focus:** Down from the Live tab lands on **Group**, never in the grid.
  Left from **Group** reaches **Search channels**. Down from the controls
  lands on **Watch**; Left/Right walk the panel's actions; Down from the
  panel enters the grid's first row. Up/Down move rows and keep the focused
  time; Left/Right move between blocks, scrolling the window; Left at the
  current half hour focuses the channel cell, where OK tunes it. Up from the
  first row and from the panel reaches **Group**, and Up from the controls
  reaches the Live tab. Channel Up/Down page the rows.

## TV channel banner and surfing

Render: `a-grid-tv-banner-with-guide.png`.

- **Banner:** a bottom scrim; the number (display) above the logo on the
  left; then **[name] [detail]**, the programme title, **[start]** bar
  **[end]  [n] min left**, and **Next [time]   [programme]** when the guide
  knows it. On the right the clock and, after a channel change, the pill
  **↺ Last [number] [name]**. A channel with nothing on now shows
  **● Live · [detail]** as the title, no bar or times, and **Next** if a later
  programme is known.
- The banner shows on every channel change and on OK while playing, and
  hides 4 s after the last key.
- **Surfing.** While a channel plays with no overlay, Channel Up/Down (D-pad
  Up/Down on remotes without channel keys) move through the group the
  channel was started from, wrapping at the ends. The banner draws the new
  channel in the same frame; the stream starts once no key has arrived for
  400 ms, so holding Up walks the banner without opening a stream per channel.
- **Unplayable channel.** A channel with no playable source keeps the player
  and the stream already playing; its banner reads **Can't play this channel**
  in place of the bar or the Live line. Channel Up/Down continue from it, Last
  returns to the stream still playing, and OK on that banner opens its sources.
- **Last channel.** The Last/Previous key, or D-pad Left while playing live
  with no overlay, returns to the previous channel.
- **Number entry.** Digits (remote 0–9; keyboard on desktop and web) open a
  box with the digits and dashes for the rest (**377–**) and the channel that
  number would tune. It tunes 1.5 s after the last digit, on OK, or at the
  fourth digit; a number with no channel reads **No channel [n]** and tunes
  nothing. Back clears it.

## Phone grid guide

Phone Live is the web/desktop Live page laid out for a phone (owner,
2026-12-19, [app#1605](https://github.com/viptv-org/app/issues/1605)): the
same controls, selected-channel panel and grid as [TV grid
guide](#tv-grid-guide), at phone size and for touch. Render references: 390 ×
844 and 844 × 390 against the browser Live page at 1280 × 800.

- **Controls:** **Search channels** across the page, then the chip row
  **Group: [group] ▾**, **Favourites** and **Organize** (and **Source** while
  a second source exists). **Group** opens a phone sheet with **All**,
  **Recent** and the provider's groups. A chosen group never falls back to
  All, and the chip reads the new group in the frame it is picked.
- **Selected-channel panel:** a 16:9 tile, 132 wide, on the left; to its
  right **[number] · [name]** with the quality badge, the guide line (the
  programme, or **No programme guide for this channel**) and the time line
  (`copy.md` §Live). Under them **Watch**, **Full guide** and the
  **Favourite channel** star (icon-only, its label as the accessible name),
  plus **Sources ([n])** for a channel with several streams. The tile plays
  the playing channel with **● Playing · [number] [name]**, or **● Playing**
  alone on the landscape strip's tile; nothing plays →
  the selected channel's logo on `surface`. **Full guide** hides the panel
  and **Show preview** brings it back.
- **Landscape:** the search field (260 wide) and the chip row share one
  line, and the panel collapses to one 48-tall strip above the grid: an
  80-wide tile, the channel and guide lines, then **Watch**, the star and
  **Full guide**. The grid keeps the rest of the height.
- **Grid:** a **Channel** header over a sticky channel column 56 wide (64
  in landscape): the logo (40 × 24) with the number under it. Each row's
  name sits in a strip above its programmes ([app#1629](https://github.com/viptv-org/app/issues/1629),
  owner 2026-12-21, variant B): the clean name (12, semibold), then the
  quality badge, the favourite star and the group in `tertiary`. The name
  wraps and never truncates, so every name reads in full without tapping
  or playing anything. The strip stays put while the timeline scrolls
  sideways. Under it the blocks are 48 tall; a row is the strip plus the
  blocks, with 4 gaps, and grows by a line when the name wraps. The playing
  channel's number is `#9AC7FF`. The ruler, the blocks and the now line
  scroll sideways; the now line crosses the blocks, not the strips. Blocks
  are the TV blocks: title with the start time under it.
- **Tapping:** the column tile and the strip are one target with the row: a
  tap there or on a block selects that row and the panel follows in the
  same frame. The selected row is ringed (`accent`) around its tile, strip
  and blocks, and its chosen block is ringed too; keyboard focus rings the
  row in `text`. A later programme shows in the panel with **Starts at
  [time]**. A second tap on the selected row's tile or strip, or on its
  block on now, plays it; **Watch** plays the selected channel.
- **Scrolling (proposed):** while two rows fit under the controls and the
  panel, those stay put and only the list scrolls. With less room (a larger
  text size, a short window, the cast mini player) the controls and the
  panel scroll away with the list as one page, and come back when the list
  is at its top. The ruler then stays at the top of the page; it scrolls
  away too only when no whole row fits under it. While the keyboard is up,
  or once the list is scrolled under the panel, one row is enough. With the
  panel away, a tap on a row leaves the page where it is and the ring alone
  shows the selection. At every text size a whole channel row can be
  reached and no button ends behind a docked bar; where a row is taller
  than the page, it can fill the page.
- **Jump to now** floats at the bottom, above the bottom nav's fade, while the
  now line is out of view and scrolls back to the current half hour. The
  last row scrolls clear of it.

## Acceptance

- MSG Sportsnet 2 (no guide) shows **● Live · Sports** across the whole
  window on TV and phone; its banner has no bar or times. A favourite MSG
  Sportsnet 2 reads in full in its phone name strip, followed by **FHD**
  and the star, at 360 × 800, 390 × 844 and 844 × 390.
- A Live block too narrow for its detail reads **● Live** alone, with no
  separator.
- BBC World News, whose first programme starts at 2:45, shows **● Live ·
  [detail]** from the window start to 2:45 on a 2:54 render, then **BBC
  World News**.
- A channel whose last programme ends at 3:00 shows a Live block from 3:00 to
  the window end.
- An empty event slot shows **Nothing scheduled** without the dot.
- NESN shows **Outside the Fame 2:30 – 3:00** under the now line and **PWHL
  Hockey : Seattle Torrent at San Jose Sea Lions** with **LIVE** after it.
- Scrolling the TV guide or the phone guide sends one guide request per
  settle, for the visible rows.
- Pressing Channel Up five times quickly from 3625 shows five banners and
  opens one stream, for the fifth channel.
- Typing 3, 7, 7, 8 tunes **3778 NESN** at the fourth digit; 9999 shows
  **No channel 9999**.
- Left after tuning 3778 from 3625 returns to 3625 with **Last 3778 NESN**.
- Back while 3625 plays opens the guide focused on 3625 at the current half
  hour with 3625 in the preview.
- On **Group: Sports**, scrolled 40 rows down, Back stops the preview,
  shows the first row and focuses **Group: Sports**; Back again focuses the
  Live tab; Back again does what Back on the navigation does.
- Down from the Live tab focuses **Group**; Down again focuses **Watch**;
  Down again enters the grid's first row.
- Up from the first row focuses **Group**; Up again focuses the Live tab.
  Left from **Group** focuses **Search channels**.
- **Full guide** on the panel opens the focused channel's guide; **Watch**
  plays it full screen.
- At 1920 × 1080 the TV Live page reads the same as the browser Live page:
  controls, panel and grid in the same places, with a **Channel** header and
  about 2.5 h across.
- At 1920 × 1080 the grid's last visible row is cut by the screen's bottom
  edge, with no empty band under it.

- Phone, 390 × 844 and 844 × 390: **Group: Sports** picked from the sheet
  reads **Group: Sports** at once and stays when the next page arrives; a
  tap on NESN's row shows **3778 · NESN** and **Outside the Fame** in the
  panel in the same frame; **Watch** plays NESN; every visible row shows its
  name in full in its strip, including **ESPN Deportes Plus Alternate Feed**
  and **NBC Sports Boston Celtics Overflow 4K**; scrolled 2 h ahead, every
  strip stays where it was; **Jump to now** returns the ruler to the
  current half hour.
- Phone, 390 × 844, 360 × 640, 852 × 393 and 640 × 360, text sizes 1.0 to
  2.0, with and without the cast mini player: scrolling reaches a whole
  channel row, **Watch** and **Full guide** above the docked bars, and the
  last row above **Jump to now**; Back from another page returns to the same
  rows with the panel as it was. On 390 × 844 at 1.0 the controls, the
  panel and the ruler never move.

## Unknown

- Fire TV's basic remote has no Guide, channel or number keys: Back opens the
  guide, D-pad Up/Down surf and Left recalls; to be checked on the TV
  emulator once built.
- M3U and XMLTV-URL guides were not measured.
