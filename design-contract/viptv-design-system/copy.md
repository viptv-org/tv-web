# UI copy

These are the exact strings used on the screens. Text in `[brackets]` is a placeholder or proposed value, not final copy. Sentence case everywhere except eyebrows (uppercase) and product names.

## TV presentation and subtitle timing

Proposed scope and availability are defined by
[TV-PRESENTATION-114](../docs/platforms/TV_PRESENTATION_REFINEMENT.md) and
[PLAY-SUBTITLE-SYNC-001](../specs/behavior/subtitle-synchronization.md).

- Normal detail loading uses skeletons without a visible Loading label. Source
  preparation uses the title/clearlogo and progress, with **Press Back to cancel**
  under the status line until the first frame (TV only; see the player opening screen).
  Actual failures retain the existing error/retry copy.
- TV-web Home/Details reserve the slot of a logo the card names while its pixels
  load; the ordinary title fallback appears only when that logo is absent or fails.
  A title already shown stays until a logo that arrives later is drawn (proposed).
  [TV-PRESENTATION-133](../docs/platforms/TV_PRESENTATION_REFINEMENT.md#tv-presentation-133--coherent-branding-and-preview-composition)
  changes no visible strings or skeleton/shimmer copy.
- Entries/titles: **Find provider subtitles**, **Off**, **Subtitle sync**, **Audio
  sync**. Value: one decimal, positive = later. States: **Original timing**,
  **Checking sync…**, **Applying timing…**, **Synced [signed value] s**
  (**Synced +1.4 s**), **Already in sync** (confirmed zero only), **Couldn’t find
  a reliable match**, **Automatic timing unavailable**, **Manual [signed value]
  s** (**Manual −0.3 s**). Manual subtitle helper: **Auto paused**. Show the applied
  value once. Only statuses without a value show **Applied: [signed value] s** below
  them, retaining the last confirmed value during pending or failed requests.
- Actions: **Earlier**, **Later**, **Auto**, **Reset**, **Undo**, **Close**;
  hint **100 ms per press · Hold to adjust faster**. Accessible Earlier/Later
  names: **Subtitles earlier by 100 ms** / **Subtitles later by 100 ms** (use
  **Audio** in Audio sync).
- Availability/errors: **Select subtitles first**, **Subtitle timing unavailable
  for this track**, **Audio timing unavailable here**, **Couldn't apply timing.
  Try again.** Experimental opt-in helper: **Auto-sync is experimental.**
  Auto defaults on only for a qualified route. Match the reason to the failure:
  - Unsupported audio: **Can’t check timing with this audio. Adjust it manually.**
  - Unsupported subtitles: **Auto-sync isn’t available for these subtitles.**
  - Analysis failure: **Couldn’t check timing. Try again.**

## Names

- **My List** is the saved-titles list, everywhere (the nav tab, page title, menu item and toasts). Do not use "Library" or "Watchlist".
- **Continue Watching** is the in-progress list: the second segment of My List, and the Home shelf ("Continue watching" as a shelf heading).
- **Watch on TV** is the phone-to-TV remote, proposed for Android phone and tablet ([AND-038](../docs/platforms/ANDROID_DESIGN.md#and-038--android-phone-and-tablet-vizio-remote-2026-11-02)); it is not built yet. No layout has an **On TV** rail item or a Settings row for it today; a TV signs in with **Settings › Account › Add a device** (`components.md` §11 keeps the design).
- Search placeholder: **"Search movies and series"** (desktop and web show no keyboard-shortcut hint).
- Android TV native input: **"Results"**, **"Done"**, **"Unlock"**, **"Cancel"**. The device owns IME action labels; the app shows no custom keyboard or jump-to-results hint.
- Android TV episode jump (AND-EPISODE-JUMP-001): chip **"Episode #"**; dialog **"Jump to episode"**; field **"Episode number"**; actions **"Go"**, **"Cancel"**; invalid input **"Episode not found in this season."**
- Android completed episode (AND-EPISODE-WATCHED-001): visible and accessible badge **"Watched"**.
- Episode filler labels ([EPISODE-FILLER-001](../specs/behavior/episode-filler-labels.md)): tag **"Filler"** or **"Mixed"** on the episode still; spoken **"Filler episode"** or **"Mixed canon and filler episode"**. Settings › About credit: **"Filler data: AnimeFillerList."**

Continue Watching card of a series (proposed, CW-SERIES-CARD-001):

- The title is the series, never the episode. While an episode can be resumed or played next, the line under it is **`S1 E2 · The Long Way Round`**: season, episode and the episode's name, on every layout. Without a name, or when the name is the series' own, it is **`S1 E2`**. An episode with no season reads **`E7 · The Long Way Round`**.
- The line has no time left; the progress bar shows how far the episode is.
- The card reads the same straight after playback, after a refresh and after a restart, with an account or without one.
- A finished episode has no name on its line; see the caught-up card below.

Continue Watching card, caught up (a series the profile has finished as far as it is released):

- Phone, tablet, desktop, web: **`S3 E4 · Watched`** under the title, then **`S3 E5 · Nov 4`** on its own line; **`S3 E5 coming soon`** while the next episode has no air date. With nothing announced: **`S3 E4 · Watched`** alone.
- TV: **`S3 E4`** then **`S3 E5 · Nov 4`** (or **`S3 E5 coming soon`**) on the card's one meta line, the corner check saying watched. With nothing announced: **`S3 E4`** and the check.
- An episode with no season reads **`E4`**. The air date is the month and day, in the device's locale and never the year (**`4 nov.`** in French).
- Pressed, when the server can't say which episode is next: Details opens with the notice **"Couldn't find the next episode."** (proposed). Offline without a downloaded next episode, Details opens without a notice: the offline banner already says why. A show with nothing left to watch, or a next episode that isn't out yet, opens Details without a notice.
- Spoken as drawn: "Show, S3 E4 · Watched, S3 E5 · Nov 4" on phone, tablet, desktop and web; "Show, S3 E4, Watched, S3 E5 · Nov 4" on TV.

Details episode selector, air date and upcoming (EPISODE-AIR-DATE-001):

- A released episode shows its air date under the caption: month, day and year in the device's locale (**`Mar 4, 2026`**, French **`4 mars 2026`**).
- A planned episode shows **`Upcoming · Airs Mar 11`** under the caption; with no announced date it shows **`Upcoming`** alone. The upcoming air date is month and day only, no year.
- An episode with no date that is not upcoming shows no date; the row stays the same height whether or not a date exists.
- Opening an upcoming episode explains **`This episode isn't out yet.`** instead of fetching sources.

Title detail Starring line:

- The detail hero reads **`Starring [names]`** — up to three top-billed cast names, comma-separated, in billing order — on one muted line under the description. A title with no cast names shows no Starring line.

Responsive player picture mode (WEB-PLAYER-FIT-001): visible toggle **"Fit"** / **"Fill"**, the word alone with no icon; accessible actions **"Fill video"** / **"Fit video"**.

Player Audio & subtitles panel ([PLAY-TRACKS-001](../specs/behavior/player-audio-subtitles-panel.md)):

- Panel title **Audio & subtitles**; accessible pane name **Audio and subtitles**; the × is **Close track selection**.
- Audio column heading **Audio**, collapsed to **Default audio** with zero or one track. An audio row's primary line is the track's name or language (**Japanese**), else **Audio track [n]**; its secondary line is the language when a name is shown and the channel layout (**Mono** · **Stereo** · **5.1** · **7.1** · **[n] channels**), e.g. **Commentary** / **English · Stereo**.
- Subtitles column heading **Subtitles**; **Off** first, then **Embedded tracks**
  and **Provider subtitles**. Empty embedded group: **No embedded subtitle tracks**.
  Provider language headings (**English**, **Croatian**) expand individually
  selectable server-labelled releases and their source (**OpenSubtitles v3**).
  Embedded names/languages remain distinct (**Signs & Songs** / **English**);
  neither known reads **Subtitle [n]**.
- Discovery: **Finding subtitles…**, **No provider subtitles found**, **Couldn't
  find subtitles. Try again.**, **Try again**. Selection failure: **Couldn't
  select this track. Try again.**
- Inline settings rows share the Settings page copy: **Show subtitles** (**Always** · **When audio isn’t [language]** with the note **Signs & songs on dubs** under it in the choice dialog · **Never**), **Language** (**Default** when none), **Size** (**Small** · **Medium** · **Large**), **Background** (**None** · **Box**), **Text colour** (**White** · **Yellow** · **Blue** · **Green**), **Edge style** (**Outline** · **Shadow** · **None**), **Position** (**Bottom** · **Raised** · **High**).
- The **Subtitles & audio** page and TV add **Extra large** to **Size** and give **Background** as **None** · **25%** · **50%** · **75%** · **100%**. A text colour outside the four reads **Custom**. Where a shadow can't be drawn with a box, the line under **Edge style** is **No shadow with a background here.**
- TV column heading **Subtitle style**; its rows read **[setting]  [value]**, and an opened row's heading is the setting's name.
- The footer link stays **Subtitles & audio settings**.

Playback settings/episodes/recovery ([PLAY-CONTROLS-001](../specs/behavior/player-playback-controls.md)):

- Settings groups: **Language**, **Appearance**, **Synchronization**. Language
  rows: **Preferred audio**, **Subtitle language**, **Show subtitles**. Sample:
  **This is how your subtitles look.** Preference: **Automatic subtitle timing**,
  **Adjusts matching subtitles while you watch. Manual changes take priority.**,
  **On** / **Off**. Without playback: **Open a video to adjust timing.**
  Save failure: **Couldn't save this setting. Try again.**
- Episode panel: **Episodes**, **S[s] E[e]** / **E[e]**, **Playing**, **Watched**,
  **Upcoming**, **No episodes available**, **Couldn't load episodes. Try again.**,
  **Couldn't play this episode. Try again.**, **Try again**. Close accessible name:
  **Close episodes**. Upcoming: **This episode isn't out yet.**
- Desktop local failure: **Can't play this source on this device.**, **Try again**,
  **Choose source**. Roku: **Fix missing sound**, **Fixing sound…**, **Cancel**,
  **Switched to compatible audio**, **Couldn't restore sound. Try again or choose a
  source.** with **Try again** / **Choose source**.

Next-episode end panel (PLAY-NEXT-AUTOPLAY-001):
- TV: eyebrow **"Next episode"**; primary **"Next episode in [N]"** while counting, otherwise **"Play next episode"**; secondary **"Keep watching credits"**; caption **"[Series] · Credits"**.
- No footnote on TV or phone: the countdown shows on the primary action only.
- Phone, desktop and web: eyebrow **"Up next"**; primary **"Next episode in [N]"** while counting, otherwise **"Next episode"**; secondary **"Watch credits"**. No footnote.
- Picture in picture on iPhone and iPad ([PLAY-PIP-001](../specs/behavior/ios-picture-in-picture.md)): button **"Enter picture in picture"** / **"Exit picture in picture"** (accessible names, as on the web); in the player while the window shows **"Playing in picture in picture"**, with **"These subtitles can’t show in the window"** while a provider subtitle is selected.
- Android picture-in-picture window action: **"Next episode"**, while a next episode is known. On a device that allows only 3 actions it shows while up next is open, in place of **"Forward 10 seconds"**.
- Still watching: **"Are you still watching [Series]?"** (**"Are you still watching?"** without a series name), the next episode as **"Up next · S[s] E[e] · [Episode title]"**, actions **"Continue watching"** and **"Back to the show"**.
- Settings › Playback: **"Ask if I’m still watching"**, described as **"Stops autoplay after this many episodes or 90 minutes without input."**, values **"Off"**, **"After 2 episodes"**, **"After 3 episodes"** (default), **"After 5 episodes"**.
- Settings › Playback: **"Autoplay next episode"**, described as **"Plays the next episode after a 3-second countdown. Applies to this device."** The phone group heading is **"Next episode"**. The `Next episode button` row reads **"Shows during the credits"**, without "Nothing ever plays on its own". **"Skip intros and recaps automatically"**, described as **"Skips them when you play into them. Seek into one to watch it."**, and **"Skip credits and outros automatically"**, described as **"Jumps to any scene after them. At the end of an episode, Up next takes over."**

Source groups (proposed, SRC-BEST-MATCH-001): source list group headers **"Best matches"** and **"All sources"**, displayed uppercase as group labels and announced as headings, with the pinned **"Downloaded"** group above them for a source already on the device ([DOWNLOADS-001](../specs/behavior/downloads.md#download-mode-source-list)). The row marker stays **"Best match"**.

Source row (proposed, SRC-ROW-TEXT-001): the row shows the add-on's own text as returned, so it has no copy of its own. The tag chips read **"Dubbed"**, **"Multi audio"**, **"HDR"**, **"Dolby Vision"**, **"Remux"**, **"3D"** and **"CAM"**, in that order, each only on a whole-word match in the add-on text. The size reads the add-on's own size text (**"6.68 GB"**). The strings **"Audio not listed"**, **"Subs not listed"**, **"Audio [languages]"**, **"Subs [languages]"**, **"Season pack"** and **"10-bit"** are retired: no source row shows them.

Source row menu (proposed, SRC-ROW-MENU-001): **"Play this source"**, **"Source details"**, **"Configure [add-on]"**, **"Hide this add-on's sources"**, **"Cancel"**. **Configure** names the add-on the source came from (**"Configure Torrentio"**); a source whose add-on reports no name reads **"Configure this add-on"**. Hiding leaves **"No matching sources. Choose another provider or quality."** where the hidden rows were.

Source picker title line (proposed, [SRC-DRAWER-001](../specs/behavior/source-drawer.md#the-list-belongs-to-one-title)): the line under **"Choose a source"** and **"Choose a source to download"** starts with the title, and for an episode its season and episode: **`[series] · S1 E11 · [status or summary]`**.

Source picker status (proposed, [SRC-DRAWER-001](../specs/behavior/source-drawer.md#no-best-match-hint)): no layout shows a hint about how Play picks a source. **"Play always starts the best match. Change … in Settings › Playback."** is retired on phone, tablet, desktop/web and TV. The TV status line under the list reads **"Finding sources"** while nothing has arrived, **"Still checking sources"** once sources have arrived but discovery is still in flight, and **"Opening stream…"** (or the current opening stage) while a stream opens. It is hidden otherwise.

Phone title source-summary row (AND-043): accessible name **"Choose source"**. With a best source it reads a quality badge — **"Auto"** when the source reports no quality — then **`[provider] · [N sources]`**, singular **`1 source`**. A settled discovery with no rows reads **"No sources found"**; a failed or timed-out discovery with no rows reads **"Sources unavailable"**.

Pull-to-refresh (proposed, [REFRESH-PULL-001](../specs/behavior/pull-to-refresh.md#copy)): no copy. The indicator has no label, and no toast or error reports the result. An expired session shows the existing **"Session expired. Sign in again."** on sign-in.

App update prompt (proposed, [AND-APP-UPDATE-001](../specs/behavior/app-updates.md#update-prompt)): a check never downloads. It offers **"Update available"** · **"VIPTV [versionName] is available. The download is [size]."** with **"Update"** · **"Later"**. **Update** turns it into **"Downloading update"** with **"[done] of [size]"** and **"[N]%"** and **"Hide"** · **"Cancel"**; a failed download reads **"Couldn't download the update"** with **"Couldn't download the update. Check your connection and try again."** or **"The download was damaged. Try again to download it again."** and **"Try again"** · **"Later"**. Before the first check About reads **"Not checked yet"** once, with **"Check for updates"**. An available update reads **"VIPTV [versionName] is available · [size]"** with **"Download update"**, and **"Cancel download"** while it downloads. A check that gets no answer reads **"You're offline. Connect to the internet to check for updates."** on an Android device without a network, otherwise **"Couldn't check for updates. Check your connection and try again."**; an answer that is no usable feed reads **"Couldn't check for updates. Try again later."**. The sign-in and startup screens carry the same action and, once the viewer checked or an update waits, the same status line ([Sign-in and startup screens](../specs/behavior/app-updates.md#sign-in-and-startup-screens)).

App update screens (proposed, [AND-APP-UPDATE-001](../specs/behavior/app-updates.md#updating-screen)): choosing **Install** covers the app with the Updating screen. Title **"Updating VIPTV to [versionName]…"**; while the APK is written into Android's installer session the body reads **"Writing the update."** and the progress reads **"[N]%"**; once the session is committed and Android has not asked for confirmation the body reads **"Installing the update."** with an indeterminate bar; once Android reports its confirmation request the body reads **"Confirm the update in the dialog Android is showing."** with the bar indeterminate. The line under it reads **"VIPTV restarts by itself when the update is installed."** on Android 9 and older, or **"VIPTV closes when the update is installed. Open it again from the notification or your apps."** where Android 10 and newer block the reopen (the system notification **"VIPTV updated"** · **"Tap to open VIPTV [versionName]."** brings it back), and **"VIPTV closes when the update is installed. Open it again from your apps."** on TV, whose notification panel does not list it. Holding "Display over other apps" lets it reopen like Android 9. The permission step is the same screen: **"Allow updates"**, **"Allow VIPTV to install apps in the screen that opens, then come back to finish the update."**, **"The update continues by itself when you come back."**, **"Open settings"** · **"Later"** (Fire TV without that screen: the settings path and **"Try again"** · **"Later"**). Once, on Android TV 10 and newer without "Display over other apps", the next step reads **"Let VIPTV reopen after updates"**, **"In the screen that opens, find VIPTV and turn it on, then come back. VIPTV then opens by itself after each update."**, **"The update continues when you come back."**, **"Open settings"** · **"Skip"**. Coming back without the install permission changes the title to **"Updates aren't allowed yet"**. While the system screen still covers a step whose setting was just turned on, it reads **"Turned on"**, **"Go back to continue the update."**, **"VIPTV can install its updates."** or **"VIPTV opens by itself after each update."**, **"Continue"** · **"Later"**. An install Android rejects comes back on the prompt as **"Couldn't update VIPTV"**, **"Android didn't install the update."**, **"Try again"** · **"Later"**. After the relaunch **"Updated to [versionName]"** sits at the bottom for six seconds. Desktop (proposed, [Desktop](../specs/behavior/app-updates.md#desktop)) has no permission or reopen step; the body reads **"Installing the update."** then **"Starting the new version…"** on a Linux user install or a writable macOS app, **"Checking the update."** then **"Enter your password in the system dialog to install the update."** for a `.deb`, **"VIPTV closes while Windows installs the update."** with **"VIPTV opens again when the update is installed."** on Windows, and **"Drag VIPTV into Applications in the window that opened."** with **"Quit VIPTV and open it again once it is copied."** for a macOS app it can't replace. Failures read **"VIPTV couldn't install the update."**, **"The system installer didn't install the update."**, **"Windows didn't install the update."** or **"macOS couldn't open the update."**. A Linux build that doesn't start is rolled back with **"VIPTV [versionName] didn't start, so VIPTV [current] is back."** for six seconds.

Server-required update (proposed, [AND-APP-UPDATE-001](../specs/behavior/app-updates.md)): a `client_update_required` answer raises a notice titled **"Update required"** reading **"Update VIPTV to use this server's current catalog and playback APIs."** with **"Update"** · **"Not now"**; **Update** checks for the update on Android and desktop, where the notice then reads **"Checking for updates…"** with **"Not now"**, or, with **"Try again"** · **"Not now"**, **"No newer version of VIPTV is available yet. Try again later."** or the line of a failed check; it reloads the page on the web, and iOS, which has no in-app delivery path, shows **"Not now"** alone.

Filter bar and chip lists (FILTER-CHIP-001, `components.md` §2): a chip reads **"[Title]: [value]"** — "Genre: Any", "Genre: Comedy", "Sort: Popular", "Type: All", "Quality: All", "Source: All sources", "Catalog: Popular" — and an unset required chip reads **"[Title]: Required"**. The row ends with **"Clear"** (an × icon and the word) while any filter is set. A list's search field is **"Search [title]"** ("Search genre", "Search catalogs", "Search lists", "Search sources") and a text filter's field is **"Enter [title]"**; pointer layouts add **"Press Enter to apply"**. Rows read **"Current"** on a single choice's pick, **"· unavailable"** on an option that cannot be picked, and the clearing row is **"Any"**, or the control's own **"All"** / **"All sources"**. An empty search says **"No matches for [text]"**. The sheet's accessible close label is "Close".

## Empty states

| Where | Copy |
|---|---|
| My List | Your list is empty. Add titles with the + button. · **Browse Home** |
| My List, no matches | No matching titles. Try changing or clearing the filters. · **Clear filters** |
| My List, results still arriving | **Loading matching titles…** · Results update as metadata becomes available. |
| My List, first read failed | **Couldn’t load My List** · the message the request read · **Try again** |
| History | Nothing watched yet. (TV: **Nothing watched yet** · Titles you play show up here. · **Browse Home**) |
| History, first read failed | **Couldn’t load history** · the message the request read · **Try again** |
| Continue Watching | Nothing in progress. Titles you start watching appear here. |
| Continue Watching, first read failed | **Couldn’t load Continue Watching** · the message the request read, otherwise **Check the connection and try again.** · **Try again** |
| Home, no catalogs | **No catalogs are available.** · Add or enable a catalog add-on in Settings. · **Open settings** |
| Home, catalogs with no titles | **No titles yet** · Your catalogs answered with nothing for this profile. · **Try again** |
| Home, first read failed | **Couldn’t load Home** · the message the request read · **Try again** |
| Home, an action failed | never a page state: the failure stays on the control that acted, as §9 rule 5 of [components.md](components.md#9-feedback) says |
| Calendar, nothing scheduled | Nothing is scheduled in these dates. · **Manage integrations** |
| Calendar, no source | The calendar needs series in My List. · **Manage integrations** |
| Calendar, empty day | None of your shows air this day. (All shows: No releases for this day.) |
| Calendar, first read failed | **Couldn’t load the calendar** · the message the request read · **Try again** |
| Discover, no catalogs | No catalogs are available. Add or enable a catalog add-on in Settings. |
| Discover, required filter | Choose the required filters to browse this catalog. |
| Discover, no titles | No titles yet, and no action: nothing is filtered |
| Discover, a filter leaves nothing | **Nothing matches these filters** · [Catalog] has no [noun] matching “[filter]”. · **Remove “[filter]”** |
| Discover, several filters leave nothing | **Nothing matches these filters** · [Catalog] has no [noun] with all [n] filters. Removing the newest one usually helps. · **Remove “[newest filter]”** · **Clear all filters** |
| Discover, first read failed | **Couldn’t load [catalog]** · the message the request read, otherwise **Check the connection and try again.** · **Try again** |
| Search, no results | No matching titles |
| Search, no query | **Recent** · **Clear** · **Trending searches** |
| Search, provider failed | **This search provider could not respond. Try again.** · **Try again** |
| Any request, timed out on a reachable server (OFFLINE-001) | **Your server took too long to answer. Try again.** |
| Search, some results unavailable | **Some search results are unavailable. Try again.** · **Try again** |
| Live, no source (LIVE-EMPTY-001) | Eyebrow **LIVE TV** · **Live TV isn't set up yet.** · **Add an IPTV connection with Xtream or M3U, or install a live add-on. Channels, the guide and favourites appear here.** · **Set up live TV** · **Add-ons** |
| Live, no source, locked kids profile (LIVE-EMPTY-001, proposed) | **Switch to an adult profile to set up live TV.** |
| Live, no source, member on a server without `manage_integrations` (LIVE-EMPTY-001) | **Only the household owner can set up live TV.** |
| Live, what this viewer may change could not be read (LIVE-EMPTY-001, PART-RETRY-001, proposed) | **Could not load what you can change here.** · **Try again** (pending **Loading…**) |
| Live organizer, stream health could not be read (PART-RETRY-001, proposed) | **Could not load stream health.** · **Try again** (pending **Loading…**), never **Idle** |
| Live organizer, known stream health could not be refreshed (proposed) | the last numbers stay · **Could not refresh stream health.** · **Refresh status** (pending **Refreshing…**) |
| Live, no channels (LIVE-EMPTY-001) | **No channels came back.** · the server's own human reason when it sent one, otherwise **This source is set up, but it isn't sending channels.** · **Try again** · **Source integrations** |
| Live, first request failed (LIVE-EMPTY-001) | **Could not load Live TV.** · the message the request read, otherwise **Something went wrong. Try again.** · **Try again** · **Source integrations** |
| Live, first request timed out on a reachable server (LIVE-EMPTY-001, OFFLINE-001) | **Could not load Live TV.** · **Your server is taking longer than usual to load Live TV. Try again.** · **Try again** · **Source integrations** |
| Live, empty category | No channels here yet. Choose another category. (TV / desktop: "…another filter.") |
| Live search, phone | No channels match your search. |
| Live search, desktop / TV | No channels match your search. |
| Sources, finding | Finding sources. Sources appear here as they arrive. |
| Sources, provider pending | Still checking [provider] |
| Sources, provider empty | No playable sources from [provider] |
| Sources, provider unsupported (proposed, SRC-TORRENT-GATEWAY-001) | [provider] returned formats this app cannot play. Choose another source. |
| Sources, unsupported API format (proposed, SRC-TORRENT-GATEWAY-001) | This source format is not supported. Choose another source. |
| Sources, in-progress label before rows | Finding sources |
| Sources, in-progress label after rows | Still checking sources |
| Sources, none | No sources available. Check your add-ons in Settings. |
| Sources, filtered out | No matching sources. Choose another provider or quality. |
| Sources, failed | **Couldn't load sources.** · the message the request read, otherwise **Something went wrong. Try again.** · **Try again** |
| Live details, no guide | No guide information. You can still watch this channel. |
| Local mode, no addons | Install an addon to start browsing. |

Live, no source ([LIVE-EMPTY-001](../specs/behavior/live-empty-state.md)) replaces
three app strings that were never in this file: **"No channels are available for
this profile."**, the **"Manage add-ons"** button and the **"All channels"**
button in that state. The filtered Live line and its **"All channels"** button
stay for a filtered page. Live with no channels never says "No channels" while
the request is still open, and its loading form has no copy at all. Every
account session with `manage_integrations`, member or owner, gets **Set up live
TV**, **Add-ons** and the no-channels **Source integrations** secondary; only a
locked kids profile reads its who line, and the member line is kept for servers
that omit the capability (proposed,
[design#287](https://github.com/viptv-org/design/issues/287)). The app still
ships the owner-only gate of
[viptv-org/app#492](https://github.com/viptv-org/app/pull/492). A first Live
request that fails with no page is a failure, not an empty answer: it reads
**Could not load Live TV.** and the message the request read, never **No
channels came back.**
([viptv-org/app#541](https://github.com/viptv-org/app/issues/541)).

A search result area's failure line sits under the heading of the provider that
failed, and under the scope row when no provider returned anything. Its **Try
again** re-runs the query the viewer already typed, for every provider, so
nothing has to be retyped
([viptv-org/app#821](https://github.com/viptv-org/app/pull/822)). A failure line
repeats once per failed provider and never replaces the results that loaded.

## Home

**Premiere (proposed).** On TV and wide Home, omit the eyebrow. Use
**Play**, **My List** with plus or check and **More info** as the
accessible name of the round info action. Keep the save action's accessible
name, failure and pending states. Other layouts retain the following rules.

Desktop and web draw the hero's eyebrow: **Featured**, and **Featured · [N] of
[M]** while the carousel carries more than one slide. Phone, tablet and TV draw
no eyebrow. The Continue Watching hover preview replaces the eyebrow with the
shelf's own heading — **Continue watching** when the snapshot sends none — and
plays the hovered title.

- **Hero actions:** **Play**, **More info** (tablet, desktop, web and TV), and the
  save control. On phone it reads **My List**, and **Saving…** while the write
  runs. Tablet, desktop, web and TV draw it icon-only: an accessible
  **Add to My List**, or **Remove from My List** once the title is saved. The
  spinner a write swaps in carries no name.
- **Shelf headings:** a row's heading is the title its provider sent. Continue
  Watching, My List and every Home row that comes from a catalog end in a **See
  all** card (proposed,
  [design#405](https://github.com/viptv-org/design/issues/405)): a catalog row
  loads up to 60 titles, then the card; a shorter list shows it after its last
  title, unless the row already holds everything. A row that ends in the card
  keeps a **See all** link at the end of its heading on phone, tablet, desktop and
  web; TV draws the card only. The card reads the arrow, **See all**, the row's
  title and a caption — **“[N] titles in progress”** on Continue Watching,
  **“[N] titles saved”** on My List, **“Everything in progress”** while a later
  page is still unsent, and **“Browse and filter”** on a catalog row, which never
  shows a count. Its accessible name is **See all [row]**, with **, [N] titles**
  appended when the row knows the count. The card opens Browse on that row's list
  with that list's filters, and Back returns to it. A shelf's arrows are named
  **Next items** and **Previous items** and are drawn on tablet, desktop and web.
- **Card preview** (the pointer's hover on desktop and web): its three circles are
  named **Resume** or **Play** (Resume when the title has a position),
  **Add to My List** or **Remove from My List**, and **More info**; a save in
  flight reads **Saving…** in place of the save name.
- **Card menu** (⋯, right-click, long-press, TV hold OK), in order: **Resume
  previous episode** for a Continue Watching episode that has a position,
  otherwise **Resume** (a title with a position) or **Play**; **Choose source**;
  **Mark watched** or **Mark unwatched**; **Watch from the beginning**;
  **Add to My List** or **In My List**, with **Saving…** while the write runs;
  **Remove from Continue Watching** or **Remove from My List** (danger, above a
  divider); **More info**; **Cancel**. Choose source, Mark watched and Watch from
  the beginning appear only on a movie or a single episode; Remove from Continue
  Watching appears only where the menu was opened from that shelf.
- **Rows that fail or come back empty are not drawn:** no heading, no gap, no
  retry ([viptv-org/app#14](https://github.com/viptv-org/app/issues/14)). A row
  whose request is still open keeps its skeleton, and a skeleton that resolves
  empty or failed disappears without moving the row above it. The freshness lane
  and the next Home rebuild retry a failed row, and it appears once it loads.
  When every row is empty or failed, Home draws the page state block from Empty
  states above.

## Live

Live preview (LIVE-PREVIEW-001): the preview frames the programme the guide picked by the clock, not by the selection. Phone's status line reads **"start – end · [N] min left"** while it is on air; before it starts it reads **"Starts at [time] · [N] min"**, where [N] is the programme's own length, and after it ends **"Ended"**. TV and the desktop preview keep their **"start – end"** line and append **" · [N] min left"** while it is on air, **" · [N] min"** before it starts and **" · Ended"** after it ends.

- **Preview:** the channel line reads **"[number] · [channel]"** (**101 · BBC One HD**), then the programme's title, then the description on TV and the desktop; phone stops after the status line. Tablet, desktop and the browser draw **Watch** (play icon) as the primary beside it and **Full guide** (grid icon) when the channel has a guide that day; the guide replaces the preview and a **Show preview** text button brings it back. Phone Live's panel carries **Watch**, **Full guide** and the favourite star.
- **Favourite:** one control, one wording. **Favourite channel** saves it, **Remove favourite channel** removes it, and **Saving…** replaces the label while the write is in flight. A failed save puts the label back and draws the existing inline failure with **Retry** beside it. The phone channel rows' star carries the same two labels as its accessible name, and the filter chip is **Favourites**.
- **TV preview:** the same star action under the programme, with the server's own line above it and **Retry** (rotate icon) on the button itself once the save has failed; the artwork tile beside it is one focus stop reading **OK to watch** (play icon) over the picture.
- **Channel rows** (phone, tablet, desktop): the programme on now, then **"[start]–[end]"** beside the progress bar, then **"Next: [programme] [time]"** when the guide knows what follows. The row's thumbnail carries the channel number under its artwork.
- **Live guide and surfing ([LIVE-TV-001](../specs/behavior/live-native-tv.md)):** a channel, or a gap in a row, without a programme reads **Live · [detail]** (**Live · Sports**) after a red dot; an empty event slot reads **Nothing scheduled**; the grid ruler starts with **Today**; the guide preview reads **Playing · [number] [channel]**; the TV and phone panels' guide line reads **No programme guide for this channel** when the channel has none; the TV banner adds **Next [time]   [programme]** when the guide knows it and **Last [number] [channel]** after a channel change, and reads **Can't play this channel** for a channel with no playable source; number entry shows the digits with dashes left (**377–**) and **No channel [n]** for a number with no channel; the phone grid has **Jump to now**.
- **Favourites with nothing to show:** **No favourite channels from [source].**, **No favourite channels from this source.** when the server named no source, or **Loading favourite channels…** while the first read is still open, with the **All channels** action.
- **Channel search:** the field's placeholder and its accessible name are **Search channels**; the server matches channel names only. **Clear search** empties it and asks for the whole directory again, keeping the chosen source and group. A term that matches nothing draws **No channels match your search.** (the §Empty states row) with **Clear search** as its action, and the chip row stays on the page.

## Calendar

- **Chip row:** **Type: All** (default), **Type: TV**, **Type: Anime** or **Type: Movies**; **Shows: Your shows** (default) or **Shows: All**; then the month bar: **‹**, the month and year in the device's locale (**October 2026**; French **octobre 2026**), **›** and **Today**. The arrows have no visible text, and assistive technology reads them as **Previous month** and **Next month**. They are disabled at the 12-month ends. One row filters first on tablet, desktop, web and TV. Phone pins the month bar above the filters and puts **Clear** with the filters. With the month grid, the arrows sit in the grid header around the month label, beside **All month**. A server without month support shows the week actions **Previous week**, **This week** and **Next week**, then the week's range (**Nov 6, 2026 – Nov 12, 2026**).
- **Day strip:** phone cells read the weekday's short form (**Mon**) over the day's number (**13**), with a dot under a day that has releases; wider layouts read **Today**, **Tomorrow** or the weekday's full name (**Friday**), shortened to the short form when the name does not fit its column. The phone's group heading repeats the day: **Today** beside **Nov 6, 2026**.
- **Release row:** the time (**8:00 PM**, or the 24-hour form on a 24-hour device), the title, then **"S[season] E[episode] · [episode title]"** (**S4 E3 · Negotiating with Tigers**), and the badge **Your show** when the release comes from the profile's own list (My List or Continue Watching).
- **Airing status:** the row's last fact, drawn as the pill on phone and as the word at the row's end on tablet, desktop, web and TV. A release that has aired reads **Out now**. One that has not reads its distance from the shared calendar clock — **in 45m** under an hour, **in 6h 40m** under a day, **in 3d 2h** beyond it: the two largest non-zero units, seconds never shown, and anything under a minute reading **in 1m**. An all-day release counts from the start of its day. The word follows the clock, so a row that reaches its air time changes from the countdown to **Out now** while it is on screen.
- **Row action:** once the release has aired, **Find S3 E3** for an episode or **Find sources** for a movie; before it airs the row has no action.
- **TV preview:** the title, **Your show**, the description, and one action — **View details** (info icon) when there is nothing to play, otherwise the row's own action label with the play icon — and, when the release did not come from the profile's own list, **Data from Simkl** under it.
- **Fallback:** when nothing from the viewer's list airs in the visible week, **Nothing from your list this week — showing all releases.** sits above the list, which then shows every public release.

## My List

- The **History** row above the grid reads **History** over **Everything you've played**, with a chevron, and opens [History](#history).

## History

The page My List's **History** row opens, on phone, tablet, desktop, web and TV.

- The title is **History** on every layout, with the header action **Clear** on phone and **Clear history** on tablet, desktop, web and TV; TV adds **Everything watched on this profile, newest first.** under it. The action is disabled while the list is empty or a read is in flight.
- Clearing: **Clear history?** — "This removes viewing history for this profile." — **Clear** / **Cancel**.
- Day headings: **Today**, **Yesterday**, the weekday's name (**Tuesday**), **Last week** for the 7–13 days before, then the date with its month, day and year in the device's locale (**Dec 13, 2025**; French **13 déc. 2025**).
- Row caption (an episode's rows proposed, CW-SERIES-CARD-001): the title, then **[descriptor] · [state]**. An episode's title is its show, with **`S1 E2 · The Long Way Round`** under it as in Continue Watching and the state on its own line below. While the show isn't known, the episode's name is the title and the line is **`S1 E2 · Watched`**. An episode with no season reads **`E7`**. A title's descriptor is its kind (**Movie**, **Series**), and the state is **Watched**, **In progress**, **Unwatched** or **Watched · Rewatch in progress**. A completion-only import whose watch date is unknown adds **Imported — date unknown**, and TV ends the row with **[N]% watched** while the title is part way through. A place whose length isn't known (proposed, PROGRESS-UNKNOWN-001) reads **In progress** as well, without the percentage.
- Row actions: the ⋯ is **History actions** and holds **View details**, **Mark watched** / **Mark unwatched** and **Resume at…**. TV puts the last two on the bar under the list, beside the focused row's title in quotes. **Resume at…** opens **Resume at (seconds)** with the field of the same name, **Up to [N] seconds.** and **Save position** / **Cancel**.
- Without an account the page has the same rows and actions (proposed, [WATCH-CORRECT-001](../specs/behavior/correct-a-place.md)). The empty and failed reads are in [Empty states](#empty-states).

## Details

A title's page (`components.md` §6). Phone and tablet switch sections with the tabs **Episodes**, **More like this** and **Details**; desktop and web stack **Episodes** and **More like this**; TV shelves them under the hero.

- Hero actions: **Play**, or **Resume** while the profile is part way through, with the episode named: **Resume S1 E3**, **Play S1 E3**. The restart beside it is **Play from the beginning** (the title menu's same action is **Watch from the beginning**); on TV it always shows its label beside the icon. A part way episode's progress line reads **14m left**, or **Almost done** under 1 minute. The play trigger's accessible name while it starts is **Starting playback**.
- A saved place whose length isn't known (proposed, PROGRESS-UNKNOWN-001): the title is offered with **Resume** like any other, but Continue Watching cards, episode rows and Details leave out the progress bar and the time left, on every layout. An episode's card keeps its season, episode and name, a movie's card has no caption; on TV, where every card carries a caption (`components.md`, TV captions), it shows the year and the runtime, **2024 · 1h 44m**. Never an empty bar, a full bar or **0s left**.
- **Shared TV override (TV-RESUME-135):** use **Resume at 24:18** or **Resume at 1:24:18** from the authoritative saved position. Omit remaining-time text from Continue Watching captions and Details; retain typed episode coordinates and progress bars. No saved position uses **Play** (with the existing episode context). A legacy server without an exact clock may retain **Resume**, never an estimated timestamp. See [TV-RESUME-135](../docs/platforms/TV_PRESENTATION_REFINEMENT.md#tv-resume-135--authoritative-saved-time). Other clients retain their recorded adoption status.
- Above the actions, the same line on every layout: the kind (**Series**) on phone, tablet and desktop, the year, the runtime (**44m**, **1h 40m**), genres joined **Drama / Mystery**, the rating **★ 8.0**, then presentation badges (**4K**, **HDR**) and a certification such as **TV-MA**. The Starring line under the description has its own entry above.
- Episode list: a row's caption is `[number]. [title]`, the phone row adds its runtime (**44m**, **1h 4m**) and **14m left** for the episode being continued, and the episode being played from this page reads **Now playing**. Air dates and upcoming rows are in the [Details episode selector](#names) entry above. The season picker reads **Season 1**, **Specials** for season 0 and **Other episodes** for unnumbered episodes; a season's count is **6 episodes** or **1 episode**. TV's chip reads **Season 1**, or **Episodes** when the title has one season, and its jump chip **Episode #**.
- A series without any episodes (proposed): on a tablet **No episodes found.**, in the middle of the half where the episodes would be. If the title didn't load, that half shows the failure with **Try again** instead. The other layouts have no empty half and leave the episode list out.
- Details tab facts: the label column reads **Season** / **Seasons**, **Episode** / **Episodes**, **Votes** and **Also known as**.
- Source row under Play: **Auto** while the best source has no quality, then `[provider] · [N sources]` (**1 source** in the singular); a settled search with no rows reads **No sources found** and a failed one **Sources unavailable**. Its accessible name is **Choose source**. TV's source button is **Best match**.
- My List: **My List** under the phone control, **Add to My List** / **Remove from My List** as the control's accessible name and the tablet, web and TV label, **Saving…** while the write runs, and on failure the line **Could not save this change. Try again.** with **Retry**, or **Could not save this change. Your server did not allow this.** after a refusal.
- Failures and cover: **This title couldn’t load** with **The provider didn’t return this title’s details.**, **Try again** and **Go back**; **Loading title details** while it reads. TV's dialog is **Title options**, and **No trailer is available for this title.** is its body. The web dialog's close action is **Close details (Esc)** and its pane name **Title details**; TV's season selector closes with **Close seasons** and the picker **Choose season**.
- Signed out: **Sign in**, **Sign in to watch**, and **Already using VIPTV on a TV? Sign in here with the same account.**

## Toasts, notices and loading

- Added to My List
- Removed from My List (**Undo**, §9 toast)
- Removed from Continue Watching (**Undo**, §9 toast)
- **Could not put this title back in My List.** / **Could not put this title back in Continue Watching.** (a failed **Undo**, §9 toast; the rest of the line and **Retry** as under [Errors](#errors))
- Could not save your profile. Please try again. (error, Dismiss)
- [VIPTV could not start.] (startup error, Try again)
- The stream could not seek there. (in the player for 5 s when a skip can't be reached; playback goes on from before the skip, [PLAY-START-MISSED-001](../specs/behavior/missed-start.md))
- Couldn't continue from [14:02]. Playing from the beginning. (player notice when a start misses its saved place, proposed, [PLAY-START-MISSED-001](../specs/behavior/missed-start.md))
- Still loading, slower than usual. / This device needs a little longer. (player notice after 10 s of waiting, proposed, [PLAY-LONG-WAIT-001](../specs/behavior/long-wait.md))
- Closed after 30 minutes paused / Closed after 30 minutes without activity (Home notice after an idle player closes: the first when it was paused, the second when it was buffering, before its first frame or on a failure; [PLAY-IDLE-CLOSE-001](../specs/behavior/idle-player-close.md))
- Error-slate notice ([SRC-ERROR-SLATE-001](../specs/behavior/error-slate-detect.md)): **This source might not be working.** Then **[Add-on] handed back this video. Its settings may need a new key.** (no provider name: **This source's settings may need a new key.**) with **Configure source** and **Choose another source**.
- **TV Web opening (proposed).** Keep the episode caption below the clearlogo. The artwork slot contains no episode text.
- Preparing playback…
- Player opening screen (proposed, [SRC-BEST-MATCH-001](../specs/behavior/source-best-match.md) and [components §9](components.md#9-feedback)): the muted title art fills left to right with real startup progress before the first frame and the status line under it names the stage. It reuses the existing lines — **Finding sources**, **Still checking sources**, **Opening [provider] [quality]…** — and never shows a percentage or a byte counter. On TV (app TV layout and tv-web), which has no visible close control, the line **Press Back to cancel** sits under the status line until the first frame; phone, desktop and web keep their visible close control and show no such line.
- Loading more titles… / Loading more channels… / Loading more channels… [120] of [860]
- Paging footer: a finished list reads **"You’ve reached the end."**; a later page that fails reads **"Couldn’t load more"** with a **Retry** button.
- Still checking [2] addons
- Partial add-on failure (ADDON-FAILURE-001): a Browse/Discover page that loaded shows this above the grid and a Details page near the metadata, only when some results loaded — **`[Add-on] didn't respond`** (two add-ons: **`[Add-on] and [Add-on] didn't respond`**; more: **`[Add-on] and [N] more didn't respond`**) with the action **Manage add-ons** opening Settings › Add-ons. It never replaces or hides the results that loaded.
- Offline ([OFFLINE-001](../specs/behavior/offline.md)): **You're offline. Downloads still play.** (no network) · **Can't reach your server. Downloads still play.** (network up, server down); on layouts without Downloads the banner reads **You're offline.** / **Can't reach your server.** · page state **You're offline** / **Can't reach your server** with "This page needs your server. Your downloads still play." · **Retry** (pending **Checking…**) · **Downloads** · **Change server** (server down only, not in the browser) · notice for a played title without a download **Needs a connection**.
- Pending labels (on the acted element, never a toast; §1 button state): **Saving…** · **Removing…** · **Installing…** · **Connecting…** · **Checking…** · **Signing in…** · the play-trigger **Starting playback** (accessible name). The failure line that follows a revert is the existing inline error, with **Retry** where it can help, not a toast. The exceptions have no control left to stand beside: a failed **Undo**, and a choice in the player whose answer comes after its panel or the player closed ([components §9](components.md#9-feedback)).

## Errors

- The username or password is incorrect.
- Incorrect PIN. Try again.
- Enter a 4–8 digit parent PIN
- Enter a name to continue.
- Enter a value for this required filter.
- Enter an HTTPS manifest URL.
- That does not look like an addon URL.
- This addon is already installed.
- A change that was not saved (REFUSED-WRITE-001, proposed; [components §9](components.md#9-feedback), rule 5). Every line starts with what failed, for example **Could not save this change.** or, on a settings row, **Could not save this setting.** Titles: **Could not remove this title from Continue Watching.** · **Could not mark this title watched.** · **Could not mark this title unwatched.** · **Could not set where this title resumes.** In the player: **Could not save this track choice to the profile.** · **Couldn't save this setting.** (a subtitle setting) Add-ons: **Could not install this add-on.** · **Could not change this add-on.** · **Could not remove this add-on.** Source integrations: **Could not remove this source.** Playback gateways: **Could not change this gateway.** · **Could not delete this gateway.** · **Could not check this gateway.** Profiles: **Could not add this profile.** · **Could not delete this profile.** IPTV connections: **Could not check this connection.** · **Could not sync this connection.** · **Could not remove this connection.** Devices: **Could not sign out of all devices.**
  - No answer: `[What failed]` **Try again.** with **Retry**.
  - Refused: `[What failed]` and the server's reason, or **Your server did not allow this.** when it gives none. A reason with its own sentence, such as **Only the server owner can do this.**, **Incorrect PIN. Try again.** or what is wrong with a login, stands alone. No **Retry**.
  - Changed on another device, with **Retry**: **Settings were changed on another device. Retry to save your choice.** · **Your add-ons were changed on another device. Retry to turn this one on.** (or **off**) · **Your sources were changed on another device. Retry to remove this one.** · in the source form, which keeps its own Save: **Your sources were changed on another device. Save again to keep your changes.** · watch activity: **This add-on's watch activity scope changed. Check it, then try again.**
- This source could not be played / The selected source did not become ready in time.
- Playback failure page: **This source stopped working**; `[Source] didn’t respond. Choose another source.` (`to continue from [time]` when playback had a position above 0); **Try [next source]**, **Choose another source**, **Back**.
- Slow device (proposed, [PLAY-LONG-WAIT-001](../specs/behavior/long-wait.md)): **This device couldn't show the video** · `This device had trouble playing the video. Try again, or choose a source in lower quality.` (`to continue from [time]` when playback had a position above 0) · **Try again**, **Choose another source**, **Back**.
- Download that can't be played (proposed, same spec): **This download stopped working** · `The file on this device didn't play. Try again, or choose another source.` (`to continue from [time]` when playback had a position above 0) · **Try again**, **Choose another source**, **Back**. Before a stream takes over: **This download could not play. Trying the next best source…**
- Download that ends too early (proposed, [DL-INCOMPLETE-001](../specs/behavior/incomplete-download.md)), without a connection: **This download is incomplete** · `The file on this device ends at [1:48:00]. Download it again when you're connected.` · **Choose another source**, **Back**. With one, a stream takes over: **This download is incomplete. Continuing from a stream…** When no stream is found, the page reads `The file on this device ends at [1:48:00]. Download it again, or choose another source.`
- Stand-in clip (proposed, [SRC-STAND-IN-001](../specs/behavior/stand-in-clip.md)): **This source isn't ready yet** · `[Source] is still preparing this video. Try again in a few minutes, or choose another source.` (`to continue from [time]` when the viewer had a position above 0) · **Try again**, **Choose another source**, **Back**. After an automatic start: **This source isn't ready yet. Trying the next best source…**
- Playback could not be restored
- The TV could not complete this request.
- VIPTV receiver is unavailable (HTTP [status]). The TV was not launched.
- VIPTV receiver did not serve its app bundle. The TV was not launched.
- Could not check the VIPTV receiver. Check your connection and try again.
- The TV accepted the launch request. Check its screen to confirm VIPTV opened.
- This code expired. (sign-in code; TV pairing offers **Try again**, phone and desktop **New code**)

## Native playback failure reasons (SRC-TORRENT-NATIVE-001)

These strings replace the generic native startup explanation only when a
platform reports the corresponding observed fact to shared Rust. Unknown
failures use `native_playback_failed`. A deadline is not proof of absent peers
or seeders. Raw engine/player text, hashes, URLs, paths and credentials are never
presentation inputs. Existing recovery actions and geometry remain as specified
in [the native contract](../specs/behavior/torrent-native-android.md).

| Observed reason | Exact copy |
|---|---|
| `native_playback_failed` | The selected source could not start on this device. Try another source or retry playback. |
| `native_acquisition_timeout` | This device took too long to prepare the selected source. Try another source or retry playback. |
| `native_metadata_timeout` | No torrent metadata arrived from peers before the startup deadline. Check DHT/network access or choose another source. |
| `native_session_timeout` | The device timed out creating its torrent network session. Check network access and retry playback. |
| `native_cache_preparation_timeout` | The device timed out preparing local torrent storage. Check free space and retry after the previous stream has stopped. |
| `native_initialization_timeout` | Torrent metadata arrived, but the local torrent engine did not initialize in time. Retry playback or check device storage. |
| `native_loopback_timeout` | The torrent initialized, but the local playback endpoint did not open in time. Retry playback. |
| `native_session_unavailable` | The device could not create its torrent network session. Check network access and retry playback. |
| `native_initialization_failed` | Torrent metadata arrived, but initializing its local storage or torrent engine failed. Check device storage or choose another source. |
| `native_loopback_unavailable` | The torrent initialized, but its local playback endpoint could not be opened. Retry playback. |
| `native_retirement_pending` | The previous torrent is still closing. Wait a moment and retry playback. |
| `native_dns_unavailable` | The device could not resolve the playback server address. Check DNS or your network connection. |
| `native_tls_failed` | The secure connection to the playback server failed. Check the device clock and server certificate. |
| `native_connection_failed` | The device could not establish a network connection to the playback server. Check that the server is running and reachable. |
| `native_control_timeout` | The playback server did not respond before the request deadline. Check server health and your connection. |
| `native_payload_limit` | The device's playback cache has no room for this stream. Stop another stream, choose another source or retry playback. |
| `native_storage_unavailable` | This device could not reserve storage for playback. Free some space, choose another source or retry playback. |
| `native_cache_unavailable` | The device's playback cache is unavailable. Choose another source or retry playback. |
| `native_metadata_invalid` | This source has invalid or unsupported torrent file information. Choose another source. |
| `native_file_unavailable` | The exact file selected by this source is missing or does not match its file information. Refresh the sources or choose another source. |
| `native_authorization_expired` | This playback session has expired. Start playback again to reconnect. |
| `native_network_unavailable` | This device could not connect to the selected source. Check your connection, choose another source or retry playback. |
| `native_codec_unsupported` | This device cannot decode the selected source's audio or video format. Choose another source or retry playback. |

Native failure messages append a blank line and `Diagnostic: <observed reason>`
using only the validated closed code in the table. This is visible in the existing
recovery dialog and can be quoted when reporting a failure.

## Player

Controls and states on every platform (`components.md` §10). Phone, tablet and web show the picture mode toggle **Fit** / **Fill** (see the [picture mode](#names) entry above), and the track panel's strings are in the [Audio & subtitles](#names) entry above.

- Transport: **Play** / **Pause**, **Forward 10 seconds**, **Back 10 seconds**, **Mute or unmute**, **Volume**, **Enter fullscreen** / **Exit fullscreen**, **Hide controls** / **Show controls**, **Lock** / **Unlock controls**, **Close playback**, **Episodes** with **Close episodes**, the track panel button **Audio & subtitles**, and **Streams**, which opens the source picker over the player. In that picker the row being played reads **Playing** ([SRC-DRAWER-001](../specs/behavior/source-drawer.md#in-the-player)).
- Timeline: the position and duration labels read `[12:48]` / `[52:10]`, TV adds **Ends at 8:42**, the slider's accessible label is **Playback position**, TV's timeline description begins **Position.**, and TV's frame preview is **Seek preview**.
- Skip prompts: **Skip intro**, **Skip recap**, **Skip credits**. After an automatic skip: **Skipped intro**, **Skipped recap**, **Skipped credits** with **Undo** ([auto-skip-segments.md](../specs/behavior/auto-skip-segments.md)). At the end of an episode the panel is **Up next** with **Watch credits** or **Keep watching credits** and **Play next episode**, and with autoplay on the action counts down **Next episode in [N]** from 3 (its own contract and timing are in [next-episode-autoplay.md](../specs/behavior/next-episode-autoplay.md)). Neither panel has a footnote.
- Loading and failure: **Starting playback** while an output opens; **This source stopped working** with the failure line and **Try [next source]** / **Choose another source** / **Back** are in the [Errors](#errors) list above; **This source might not be working.** with **Next source** or **Choose another source** on the fallback notice; **This device can’t decode this stream.** when the device cannot decode the stream, and TV's **This TV can’t decode this stream. Choose another source — the 4K Dolby Vision releases are not supported by this device’s decoder.** The player's title line reads the playable's title, or **Playback** when it has none.
- Tracks: discovery and selection failures appear on the affected group/row.
  Exact panel, empty, pending and error strings are recorded in the
  [Audio & subtitles](#names) entry above.

## Dialogs

| Dialog | Title | Actions |
|---|---|---|
| Sign out | Sign out of VIPTV on this phone? (tablet, desktop and web: "Sign out of VIPTV on this device?"; TV: "Sign out of this TV?") | "Your profiles and progress stay on your account." · Sign out (danger) · Cancel |
| Change connection, local mode | Change connection? | "Your local library and progress stay on this device. You'll choose a server or local mode next." (TV: "Your local library and progress stay on this TV. You'll choose a server or local mode next.") · Change connection (danger) · Cancel |
| Sign out of all devices | Sign out of all devices? | "Every device, including this one, will need to sign in again. Your profiles, lists and history stay on your account." · Cancel · Sign out of all devices (danger) |
| Sign out all other devices (proposed) | Sign out all other devices? | "Every device except this one will need to sign in again. Your profiles, lists and history stay on your account." · Cancel · Sign out other devices (danger) |
| Rename device (proposed) | Rename device | **Device name** · "Only shown in your account's device list." · Cancel · Save |
| Device panel (TV, proposed) | [device name] | Both metadata lines · Rename · Sign out (danger, other devices only) · Cancel |
| Sign out a device | Sign out [device name]? | "This device will need to sign in again. Your profiles, lists and history stay on your account." · Cancel · Sign out (danger) |
| Change username | Change your username? | "You'll sign in as @[new username] from now on. Devices already signed in stay signed in." · Cancel · Change username |
| New recovery code | Make a new recovery code? | "Your current recovery code stops working as soon as the new one is made. The new code is shown only once." · Cancel · Make new code |
| Turn off 2FA | Turn off two-factor authentication? | "Signing in with your password will no longer ask for a code." · Cancel · Turn off (danger) |
| Remove passkey | Remove [name]? | "You won't be able to sign in with this passkey any more. Remove it from your password manager or device too." · Cancel · Remove (danger) |
| Passkey-only on | Turn on passkey-only sign-in? | "Your password will be deleted and password sign-in will stop on every device. If you lose all of your passkeys, only your recovery code can get you back in." · **I have my recovery code saved** (required) · **Make a new recovery code** · Cancel · Turn on |
| Delete account | Delete account | "This deletes [name]'s account, its profiles, their history, My List, add-ons and paired devices. It cannot be undone." · Cancel · Delete account (danger) |
| Delete profile | Delete profile | "Delete [name]? This permanently removes this profile's watch history, favorites and preferences." Cancel · Delete profile (danger) |
| Delete all downloads (proposed) | Delete all downloads? | "This deletes [N] downloads from all profiles and frees [8] GB on this device." (no other profile's: "This deletes [N] downloads and frees [8] GB on this device."; one: "1 download") · Cancel · Delete (danger) |
| Delete another profile's download (proposed) | Delete [title]? (an episode: "Delete [series] · [S1 E3] · [title]?") | "This deletes it from [name]'s downloads and frees [1.4] GB on this device." (name not known: "from another profile's downloads"; nothing on the device yet: without "and frees …") · Cancel · Delete (danger) |
| Delete a series' downloads (proposed) | Delete [series]? | "This deletes [N] downloads and frees [8.4] GB on this device." (one: "1 download"; another profile's: "[N] of [name]'s downloads", or "[N] of another profile's downloads"; nothing on the device yet: without "and frees …") · Cancel · Delete (danger) |
| Delete another server's downloads (proposed) | Delete downloads from another server? | "This deletes [N] downloads and frees [6] GB on this device. They won't be there when you go back to that server." · Cancel · Delete (danger) |
| Remove from My List | Remove from My List? | "“{title}” leaves this list. Watched history is preserved." · Cancel · Remove (danger) · then the §9 toast with **Undo** |
| Remove from Continue Watching | Remove from Continue Watching? | "“{title}” leaves this list. Watched history is preserved." · Cancel · Remove (danger) · then the §9 toast with **Undo** |
| Remove addon | Remove [Addon]? | "Its catalogs leave this device." (local mode) · Cancel · Remove (danger) |
| Manage addon (TV) | Manage [Addon] | Enable / Disable · Move up (disabled on the first add-on) · Move down (disabled on the last) · Reconfigure (only when the add-on is configurable) · Remove add-on (danger) · Cancel. A move keeps the panel open with focus on the move action, or on the other one at an end; Back returns focus to the moved add-on. A failed change keeps the panel open with its line and no **Retry**, because the button that was pressed is still under the remote; when removing fails, the line and **Retry** stand under the add-on's row |
| TV source hold menu ([TV-PLAY-DELIVERY-001](../specs/behavior/source-best-match.md#verified-tv-delivery--tv-play-delivery-001), proposed) | Play source | **Direct play** (“Try the original stream if this device can play it.”) · **Play with gateway** (“Server delivery · transcodes when needed”) · **Cancel**. The footer reads “The gateway may convert incompatible audio or video.” |
| Add-on actions (tv-web, proposed: [tv-web#216](https://github.com/viptv-org/tv-web/pull/216)) | [Addon] | Enable for this profile / Disable for this profile (only when the add-on is enabled for the account) · Move up (not on the first add-on) · Move down (not on the last) · Remove add-on, which opens "Remove [Addon]?" with Cancel · Remove. Move and Remove appear only to a session that can manage add-ons. A move closes the drawer and keeps focus on the moved add-on. A failed move restores the previous order and shows the notice "Couldn’t save the add-on order.", or the server's refusal line when the server refuses (for example the parent PIN line on a locked kids profile) |
| Reconfigure add-on (TV, configurable add-ons only) | Reconfigure [Addon] | "Scan this code with a phone or computer camera to change [Addon]'s settings." · the configure address in text · "This code expires in 5 minutes." · New code · Close. A link the server refuses reads "Couldn't get the configure link." with the server's own line when it sent one, · Try again · Close |
| Parent PIN | Enter parent PIN (TV sign-out: "Enter parent PIN to sign out") | "Enter the parent PIN to continue." (TV: "Use your remote or a connected keyboard.") · Done · Cancel |
| Watch on TV (Android phone and tablet, proposed) | Watch on TV | "Connect to a Vizio SmartCast TV on the same network." |
| Watch on TV, browser (proposed, not implemented) | Watch on TV | "TV pairing is available in a VIPTV desktop app with SmartCast support…" · Close |
| App update (Android, desktop) | Update available · Downloading update · Update ready · Update required · Couldn't download the update · Couldn't update VIPTV | See the [app updates contract](../specs/behavior/app-updates.md) for descriptions · Update · Hide · Cancel · Install · Later · Try again |
| Updating screen (Android, desktop; proposed) | Updating VIPTV to [version]… · Allow updates · Updates aren't allowed yet · Let VIPTV reopen after updates · Turned on | A full-screen cover rather than a dialog; copy, states and failure flow in [app-updates.md](../specs/behavior/app-updates.md#updating-screen) · Open settings · Try again · Continue · Skip · Later |

## Sign-in and entry

The entry surfaces: Connect and the sign-in choice, the password panels, TV pairing, device pairing, the device-approval page, the profile picker and the startup screen. A **bold** string is a control that is drawn or an accessible name; a quoted string is body copy or a status line.

The shared account lockout line, on every `429` from the shared account lockout bucket (password sign-in, device sign-in, password step-up, the sign-in code step and the step-up code step), reads **"Too many attempts. Wait 1 minute and try again."** when `Retry-After` is 60 seconds or less, or **"Too many attempts. Wait [n] minutes and try again."** when longer, with `n = ceil(Retry-After / 60)` (minimum 1). Change password's rate-limit line follows the same rule.

### Connect and the sign-in choice

- Browser (`ConnectScreen`): heading **Welcome back**, "Sign in to your VIPTV server.", the fields **Username** and **Password** with **Show password** / **Hide password**, **Sign in** (**Signing in…** while it runs), **Create account**, **Use recovery code** and, on local builds, **Use this device without an account**.
- A connection that cannot offer the method the viewer chose says so on that method's own screen with **Use a password instead**: browser "Browser sign-in is not available on this connection yet.", another device "Device approval is not available on this connection yet.". Desktop without pairing reads "Device sign-in requires a server connection." with **All sign-in options**.
- Phone and tablet (`MobileSignIn`), desktop and web (`DesktopSignIn`): heading **Sign in to VIPTV** over "Pick whichever is easiest. They all reach the same account.", then **Continue in browser** · "Approve this sign-in through your server", **Use a password**, **Use another device** · "Scan a code and approve this sign-in", **Create account** · "Open your server’s web sign-in page", and on local builds **Use without an account** · "Everything stays on this device". Under the choices, where the app updates itself, **Check for updates** (proposed, [AND-APP-UPDATE-001](../specs/behavior/app-updates.md#sign-in-and-startup-screens)). **All sign-in options** returns from a step.
- Password panels: heading **Sign in with a password** (TV: eyebrow **Use a password** over **Sign in with your password**) with the fields **Username** and **Password**, **Show password** / **Hide password**, **Sign in** (**Signing in…** while it runs), **Forgot password?** (inactive with "Enter your server address first." while no address is set), **Use another server** (desktop: **Hide server address** while the field is open), and on TV "Typing with a remote is slow. Scanning a code with your phone is quicker.".
- TV welcome (`TvWelcome`): the wordmark over "Your shows, channels and progress. All in one place.", **Sign in** and, on local builds, **Use without an account**, with **Check for updates** (proposed) under them; local builds read "Your addons and playback stay on this device. No account, profiles, or sync." under the actions.
- TV choice (`TvSignInChoice`): heading **Sign in to VIPTV**, **Use your phone** · "Scan a QR code — quickest", **Use a browser** · "Go to a web address and type a code", **Use a password**, local builds **Use without an account** · "Everything stays on this TV", and beside the artwork "All of these reach the same VIPTV account. You can add more ways to sign in later from your phone or computer.".
- **Use without an account** that can't start (LOCAL-START-001, proposed) opens nothing and says what failed on this device. It never names a server:
  - No secure storage, or a locked one: "Secure storage for add-on addresses is unavailable on this device. Unlock it or turn it on, then try again."
  - The app's data can't be opened, read or written, a full disk included: "Could not open VIPTV's data on this device. Check for free space and try again."
  - The line stands where the sign-in errors stand: under the heading on phone, tablet and desktop, under the actions on the TV welcome screen, and above the text beside the artwork on the TV choice. The choices stay as they are, focus stays on **Use without an account**, and pressing it again is the retry.
  - The password, pairing and create account forms leave the line out and show only their own errors: it says nothing about signing in to a server.
  - A start of the app that had remembered local mode ends on the sign-in screen with the same line and still remembers it.
  - Nothing is kept from a first start that failed: no profile and no add-on. The next one that works is a first start again, with the profile steps and the default add-on. A device that lost its default add-on to such a failure gets it once at its next start; an add-on somebody removed doesn't come back.

- After **Change server** ([CHANGE-SERVER-001](../specs/behavior/change-server.md), proposed), on phone, tablet, desktop and TV: heading **Sign in to another server** over "You stay signed in to [server] until another server has signed you in." ("your server" when its address isn't known; from local mode "Your profiles and progress stay on this device. Nothing changes until another server has signed you in."), followed by "Your downloads stay on this device for when you come back." where the app has downloads. The last row is **Back to [server]**, **Back to this device** or **Back to your server**. TV reads "this TV" for "this device". From a kids profile **Create account** and **Use without an account** are absent, here and after **Sign out** or an expired session ([KIDS-SIGN-IN-001](../specs/behavior/change-server.md#kids-profiles)). Where the app updates itself, **Check for updates** (proposed) follows the last row; on TV it is under the text beside the artwork.

### Create account and recovery

The browser's sign-up and recovery forms state each field's rule as a hint under the field while the value follows it, and replace that hint with an inline error line (components.md §4) once it breaks:

- **Create account** (`BrowserAccountForm`): heading **Create your account**, "Create an account on this server. You’ll receive a recovery code to keep somewhere safe.", the fields **Username**, **Display name**, **Password** and **Confirm password**, **Create account**, and **Back to sign in**.
- **Recover account**: heading **Recover your account**, "Use the recovery code you saved when creating your account. This changes your password and signs out existing devices." and, with [ACCT-SEC-001](../specs/behavior/account-and-profile-settings.md#recovery-after-lost-methods), "This also turns off two-factor authentication and removes your passkeys.", the fields **Username**, **Recovery code**, **New password** and **Confirm password**, **Recover account**, and **Back to sign in**.
- **Username**: hint "Letters, numbers, or . _ - @. Up to 80 characters."; errors "Use letters, numbers, or . _ - @ only." and "Use at most 80 characters.".
- **Display name**: hint "Up to 80 characters."; error "Use at most 80 characters.".
- **Password** (sign-up) and **New password** (recovery): hint "At least 12 characters."; errors "Use at least 12 characters." and "Use at most 256 characters.".
- **Recovery code**: hint "The code you saved when creating your account."; error "Use at most 256 characters.".
- **Confirm password**: "Passwords do not match." while the two differ, with no hint of its own.
- While a rule is broken the submit action stays disabled and the field that broke it carries the danger border and its error line, the same shape as the change-password form's "At least 12 characters.".

### Account setup ([SETUP-001](../specs/behavior/account-setup.md), proposed)

- **Create account** on phone, tablet, desktop and web opens the Create account form above in the app. On TV it offers **Use your phone** ("Scan this code with your phone to create your account. This TV signs in when you're done.", the address in text) and **Use the remote**.
- **Save your recovery code**: "You need this code to get back into your account if you forget your password. It's shown only once." · the code · **Copy** · **I saved my recovery code** · **Continue**. When the app can't go on: the reason, **Retry sign-in** · **Change server** (session over, or in the browser: **Return to sign in**).
- **Name your profile**: "This is the name on your profile in Who's watching?" · **Name** · **Next**. Name errors "Enter a name." and "Use at most 80 characters.".
- **Choose an avatar** (setup and Add a profile): the picker with **Done** and **Skip**. **Skip** keeps the default avatar.
- A taken username reads "That username is unavailable. Choose another." on the Username field.
- A member who can't add profiles sees "Ask the account owner to add profiles." under **Who's watching?** instead of an **Add a profile** tile.

### Two-factor code and passkeys ([ACCT-SEC-001](../specs/behavior/account-and-profile-settings.md#sign-in-with-two-factor-authentication), proposed)

- Code step on every password panel: **Enter your code** · "Open your authenticator app and enter the 6-digit code for VIPTV." · **Authentication code** · **Verify** (**Verifying…**) · **Use recovery code** · **Back to sign in** · "That code is not correct. Try again." · "Too many incorrect codes. Sign in again." · "This sign-in timed out. Enter your password again." · "Too many attempts. Wait 1 minute and try again." / "Too many attempts. Wait [n] minutes and try again." · "Could not check your code. Try again." · TV, in place of **Use recovery code**: "Lost your authenticator? Recover your account on your phone or computer."
- Passkey sign-in (web, Android phone and tablet): **or** · **Sign in with a passkey** (**Waiting for passkey…**) · "This passkey isn't registered on this server." · "Could not sign in with that passkey. Try again." · "This server doesn't support passkeys yet." · Android "There's no passkey for this server on this device." · "Turn on a password manager in Android settings to use passkeys."
- Passkey-only account, password refused: where passkeys work "This account signs in with a passkey." · other phone, tablet and desktop apps "This account signs in with a passkey. Use Continue in browser or Use another device." · TV "This account signs in with a passkey. Sign in with your phone instead."

### Web boot page

The web app's boot page draws these before Compose does, on `color.bg` with `color.text.body` text, centred:

- **Getting VIPTV ready…** while the app loads; accessible name **Starting VIPTV**.
- **VIPTV could not start.** with **Try again** (reloads) when the app fails before its first frame.
- **VIPTV needs a newer browser. On iPhone or iPad, update to iOS 18.2 or later. On other devices, use the latest Chrome, Edge, Firefox or Safari.** with no action, when the browser lacks WebAssembly GC or exception handling. The app never loads.
- **VIPTV stopped responding.** with **Reload** when, after the first frame, the app hits a WebAssembly crash or loses its WebGL context. Other errors after the first frame show nothing.

### TV pairing

The TV pairs by QR code or by a browser, both halves on one screen:

- **Scan with your phone** · "Point your camera at the code. You’ll finish on your phone and this TV signs in by itself." over the QR code; with no code yet, "Request a sign-in code, then scan it with your phone." over the empty code tile.
- **Use any browser** with the numbered steps **1 Go to** [viptv.syek.tech/device] and **2 Enter this code** [AB12CD34EF], "Code expires in [m:ss]" beside **New code**. **Use another server** replaces the server. Before a code arrives the empty code tile reads **Sign-in code**, the browser address **Your server** (**Creating a code…** while it is requested) and the code slot **No code** (**Waiting…** while it is requested).
- The status line under the board reads "Creating your sign-in code…" while a code is requested, "Request a sign-in code to continue." with none, and "Waiting for you to sign in…" while the code waits. An expired code reads "This code expired." and the action becomes **Try again**.

### Device pairing (phone, desktop and web)

- **Use another device** over "Scan this code with another device, or go to [address] and enter the code. Sign in there and approve this device.", the QR code, **Code** [AB12CD34EF] with "Expires in [m:ss]", and **New code** · **Use another server**. The status reads "Creating a sign-in code…" or "Waiting for approval…". Before a code arrives the QR tile reads **No code**, the code reads **—** (**Creating…** while it is requested), and the address falls back to "your server’s device sign-in page" (**your server** beside the browser action).
- Browser variant (**Continue in browser**): heading **Finish signing in in your browser**; with no code, "Create a sign-in link, then approve this device in your browser." and **Create a new code**; with a code, "We opened [address]. This window connects by itself when you’re done." or, when it did not open, "Approve this device at [address]. This window connects by itself when you’re done.", beside **Open browser again** and **Copy link**. A browser that cannot open reads "Could not open your browser. Copy the link to continue.". **All sign-in options** returns.

### Device approval page (/device)

- **Checking your session...** while the account session restores.
- Code step: **Enter the code on your TV** · "You'll find it on your TV under Sign in.", the **Device code** field and **Continue** (enabled at eight digits), then **Enter a different code**. A signed-in phone reads "Signed in as [username] - " with **Not you?**, and **Scan the code on your TV** opens its camera where the device has one.
- Confirm step: **Sign in to this TV?** · "Only continue if the code matches the one on your TV." over the device's name and its code in groups of four, with **Waiting for approval** or **Approved** beside it, then **Sign in the TV** · **Deny**.
- Done: **Device signed in** · "It can now pick its profile." · **Add another device**. Denied: **Denied** · "That device will not be signed in." · **Add another device**.
- A page without a session reads **Sign in to continue** · "Approve the TV with your VIPTV account." with **Username**, **Password** and **Sign in**; an unreachable server reads "Could not reach your server. Try again.".

### Startup screen

- The wordmark over the startup progress and **Getting VIPTV ready…**, with **Change server** (browser: **Change connection**); the screen's accessible name is **Starting VIPTV**. Every layout that shares the entry screen draws it while the saved session restores ([STARTUP-RECOVERY-001](../specs/behavior/startup-recovery.md)).
- Startup recovery ([STARTUP-RECOVERY-001](../specs/behavior/startup-recovery.md)): when the saved session can't reach the server, the reason replaces **Getting VIPTV ready…** on this screen — **"Could not reach your server. Check the connection and try again."** for a transport failure, the server's own message on a 5xx — with **Try again**, **Change server** and, where the app updates itself, **Check for updates** (proposed) under it. While the device takes long to open the saved sign-in the reason is **"Your saved sign-in is taking longer than usual to open."** (proposed), with the same actions. The browser shows the same reason and **Try again** on its sign-in form. An expired session goes to sign-in with the existing **"Session expired. Sign in again."** and offers no action.

### Server address

- The dialog is titled **Server address** with the field **HTTPS server address** and **Connect** (phone and desktop: **Continue**). Every server-address field shares one error, drawn inline under the field (components.md §4): **"Enter an HTTPS server address, without a page path."** It covers a non-HTTPS address, a page path, a query or fragment, and embedded credentials.

### Profile picker

- **Who's watching?** · **Manage profiles** · **Change server** (nobody selected) · **Done** while managing · **Add a profile** (runs the profile steps of [SETUP-001](../specs/behavior/account-setup.md): **Name your profile**, then **Choose an avatar**) · the per-profile action **Edit profile**.
- Offline (the server can't be reached and downloads still play), the picker reads **Who's watching?** with "Switching profiles needs a connection." under it. It lists the open profile, or the last one opened on a cold start, at full strength; every other profile is dimmed, and **Manage profiles** and **Add a profile** are hidden. Choosing the open profile opens Downloads; choosing a dimmed one brightens the connection line for a moment and stays on the picker; Back returns to the previous screen, or Downloads.
- A PIN-protected profile draws the lock glyph; its accessible name is **Locked**. "A space for their favorites, shows, and discoveries." · **Choose an avatar** · "[N] avatars. Pick a world, then pick your character.", N counted from the catalog


## Downloads

[DOWNLOADS-001](../specs/behavior/downloads.md), on platforms with downloads (Android first; never web, iOS or TV).

- Title actions: **Download** (movie) · **Choose source…** / **Change source** · **Download season** · **Download next 3** / **Download next 5** / **Download next 10** · **Download series**. Episode row control accessible names: **Download [S1 E3]**, **Downloading [42]%**, **Downloaded**.
- Series follow-up: **Download more from this release?** with `[provider] · [quality]` and **Next 3** · **Next 5** · **Next 10** · **Rest of season** · **Not now**; a pick for a single movie or episode asks nothing.
- Row menus: **Pause** / **Resume** · **Cancel download** · **Play** · **Delete download** · **Keep** / **Don't keep** · **Download details** (Downloads page rows) · **Change source** · failed rows **Try again** and **Remove**. Offline, network actions are disabled with **Needs a connection**.
- State lines: **Queued** · **Finding a source** · `[42]% · [1.1] of [2.6] GB` · `Paused · [42]%` · **Waiting for Wi‑Fi** · **Waiting for a connection** · **Storage limit reached** · `[1080p] · [2.4] GB` · `[1080p] · [2.4] GB · Kept` · `Watched · deletes in [23 h]` · `Watched · kept` · **Couldn't download**.
- Completed-row source line: `[provider] · [quality] · [size]` (`Torrentio · 1080p · 2.4 GB`), with **Kept** above it when kept; a failed source switch reads "Couldn't switch source: [reason]".
- Completed row whose file ends too early (proposed, [DL-INCOMPLETE-001](../specs/behavior/incomplete-download.md)): `Incomplete · ends at [1:48:00]` · **Download again**, also first in its menus; when that fails "Couldn't download again: [reason]".
- Missing languages on a saved file (row and Download details): **No [English] subtitles**, and while another source downloads **No [English] subtitles. Trying another source.**
- Failure texts: "No downloadable source found." · "The source stopped working." · "Not enough space on this device." · "This source isn't ready yet." · "Something went wrong."
- Profile menu: **Watching as** · [profile name] · **Downloads** (where the platform has downloads) · **Switch profile** · **Settings**; the trigger's accessible name is **Profile menu**; the TV top bar shows the profile name beside the avatar (**Profile** without a profile) and labels **Search** in text.
- Downloads page: title and Profile menu row **Downloads**; storage `[12.4] GB of [50] GB used · [31] GB free on this device` (no limit: `[12.4] GB used · [31] GB free on this device`); **Delete watched**, then the toast **Deleted [N] watched downloads**; **Delete all**; group **Delete**.
- Other downloads on that page (adult profiles only): another profile's section is headed by its name (**Another profile** when it isn't known) over `[4] downloads · [8.1] GB` (one: `1 download · [2.4] GB`), each row with **Delete**, accessible name **Delete [S1 E3 · title]**; `[6] GB used by downloads from another server` with **Delete**. Every **Delete** here asks first, and so does the one on a series, accessible name **Delete [series]**; the confirmations are under [Dialogs](#dialogs).
- Download details sheet: **Download details** · **Close** · the source's label and detail verbatim · **Provider** · **Quality** · **Size** · **Format** · **Audio** · **Subtitles** · **Embedded** · **Add-on** · **Unknown language** · track names `[language] · [label]` · "Listed when the download finishes." · **Checking tracks…** · **No audio tracks found.** · **No subtitles.** · **Play** · **Change source** · **Keep** / **Don't keep** · **Delete** · offline **Changing sources needs a connection.**
- Download-mode source list: heading and pane title **Choose a source to download**; group header **Downloaded** (displayed **DOWNLOADED**) · badge **Downloaded** · line `On this device · [2.0] GB` (`On this device` when the size is unknown; `Incomplete · ends at [1:48:00]` for an incomplete download, proposed) · progress ring `[42]%` (**Downloading [42]%**) · blocked reasons "Torrent sources can't be saved to this device." and "Needs the server to convert it, so it can't be saved to this device."
- Storage limit: **Storage limit reached** · "Raise the limit or delete downloads to continue." · **Raise limit** · **Manage**. Eviction notice **Removed [N] old downloads to make space** (one: **Removed 1 old download to make space**).
- Empty: **No downloads yet** · "Download episodes from a title's page to watch them without a connection." · **Browse**.
- Offline banner: "You're offline. Downloads still play." · **Downloads**.
- A playing download whose title a kids profile may no longer watch closes with the notice "This title is no longer available on this profile."
- Settings › Downloads (This device): **Download on Wi‑Fi only** ("Waits for Wi‑Fi before downloading.") · **Download quality** ("Highest quality to download.": **Best**, **1080p**, **720p**, **480p**) · **Storage limit** ("Old downloads are deleted to stay under it.": **10 GB**, **25 GB**, **50 GB**, **100 GB**, **No limit**) · **Delete watched downloads** (**Right after watching**, **After 1 hour**, **After 1 day**, **After 1 week**, **Never**) · **Smart downloads** ("Keeps the next episodes of a series you're watching downloaded.": **Off**, **1**, **3**, **5**) · **Download subtitles** ("Saves add-on subtitles in your language with each download.": on/off, default on) · footer `[12.4] GB used by downloads · [31] GB free`.

## Settings

[ACCT-SPLIT-001](../specs/behavior/account-and-profile-settings.md) groups Settings into **Profile**, **Playback**, **Account**, **This device** and **About & Help**, in that order, on every platform; a group with no rows on a platform has no label.

- Rows — Profile: **Profile** · **Linked services** · **Parental controls** · **Import from Stremio**. Playback: **Playback** · **Subtitles & audio**. Account: **Account & security** · **Household PIN** · **Devices & sessions** · **Add a device** · **Add-ons** · **Source integrations** · **VOD matches** · **Playback gateways** · **Sign out** · **Delete account**. This device: **Display** · **Downloads** (where the platform has downloads) · **Watch on TV** (Android phone and tablet). About & Help: **About** · **Help**.
- Shared TV client › Playback ([TV-PLAY-DELIVERY-001](../specs/behavior/source-best-match.md#verified-tv-delivery--tv-play-delivery-001), proposed) — **Prefer direct play** (“Highlights Direct play when you hold OK on a source. Automatic playback checks compatibility first.”).
- Display: **Accent colour** ("Progress bars, marks and toggles"), values **Silver** · **Amber** · **Coral** · **Mint** · **Periwinkle** · **Purple**, in that order.
- The profile card above the groups reads the profile's name with **Switch profile**. On TV the Settings list entry is **Switch profile**, beside a separate **Profile** entry that opens the page below.
- Profile page: **Name** · **Avatar** · **Kids profile** ("Limits titles, search and Live for this profile.") · **Maturity limit** ("Titles above this rating are hidden for this profile"; values **All ratings**, `G` `PG` `PG-13` `R` `NC-17`, `TV-Y` `TV-Y7` `TV-G` `TV-PG` `TV-14` `TV-MA`) · **Approved titles** ("Only these titles show in the kids library") · **Profile lock** ("Ask for a PIN before this profile opens") · **Language** ("Default audio and subtitles for this profile") · **Delete profile**.
- Profile page dialogs: **Name** (one field, **Save** / **Cancel**) · **Choose an avatar** (**Cancel**) · **Maturity limit** — "Titles above this rating are hidden for this profile", **Movies up to** and **Series up to** the rating labels, **All ratings**, **Allow titles with no rating**, "Unrated titles and titles whose ratings disagree stay hidden unless you allow them.", **Save** / **Cancel**. · **Set profile PIN** / **Change profile PIN** — "Ask for a PIN before this profile opens.", **Current PIN**, **New PIN** (a locked profile reads **New PIN (blank removes the lock)**), **Save PIN**, **Remove PIN**, **Cancel**. · **Delete [name]?** — "This permanently removes this profile's watch history, favorites and preferences.", **Delete profile** (danger) / **Cancel**. A write in flight keeps its dialog and draws the pending label on the acted control (**Saving…**, **Deleting…**). A failed one keeps the dialog, what was typed and its button, with the reason in the dialog. A failed **Kids profile** switch says why under its row.
- Household PIN step (Profile page, Manage profiles, Switch profile): the action titles **Turn on Kids profile** · **Turn off Kids profile** · **Change the maturity limit** · **Change this profile's name** · **Change this profile's avatar** · **Delete this profile** · **Add a profile** · **Switch profile**, over "Enter the household PIN to change this profile." (switching: "Enter the household PIN to switch profiles."; on **Account & security** the titles **Change your display name** · **Change your username** · **Make a new recovery code** over "Enter the household PIN to change this account."), the **Household PIN** field, **Continue** / **Cancel**, and "Incorrect PIN. Try again." A refusal keeps its own line: `parent_required` "Enter the household PIN to change this profile.", `owner_required` "Only the server owner can do this.", `stremio_restricted_profile` "Switch to an unrestricted profile to import.", and a refusal without a known code "This request could not be completed. Try again.", never a line that blames the profile.
- Manage profiles: **Edit profile** · **Change avatar** · **Name** · **Audio & subtitles** · **Maturity rating** · **Delete profile** (**Delete [name]?** with the Profile page's body) · local builds "A local PIN keeps profiles separate in the app. The device owner can access local files." · a preference this connection cannot change reads "This connection does not provide this profile preference yet."
- Parental controls: "The household PIN is required to leave a restricted profile or manage settings from it. Each profile has its own age limit." · a locked household reads "Enter the parent PIN to manage this household." with **Unlock parental controls** · **Profile restrictions** with one row per profile — **Kids profile · movies [rating] · series [rating]**, **Kids profile · movies [rating] · other titles up to age [age]** (and the series form), **Kids profile · up to age [age]**, **Kids profile · limits unavailable**, **Kids restrictions off**, **Kids restrictions off · limits unavailable**; **Leave PIN set** / **No leave PIN** / "Leave PIN status unavailable"; a profile with either one unavailable has **Try again** (pending **Loading…**) beside its name, on TV as the row's value — then **Edit restrictions**, **Change leave PIN** / **Set leave PIN**, **Approved and blocked titles**, **Household PIN in Account** · **Restrictions for [name]**: **Kids restrictions**, **Maximum age** ("Used for any kind without its own rating limit."), **Movies up to** / **Series up to**, **Allow titles with no rating**, **Save restrictions** / **Cancel** · "Set a parent PIN before enabling kids restrictions." · **Change parent PIN** / **Set parent PIN** / **Remove parent PIN?** — "The household PIN will be removed. Kids restrictions must be off for every profile.", **Current PIN**, **New PIN**, **Confirm new PIN**, "Use 4 to 8 digits. Keep your parent PIN private.", "PINs do not match.", "Use 4 to 8 digits.", "Turn off kids restrictions on all profiles before removing the PIN." · leave PIN: "Ask for this PIN before leaving [name]'s profile.", **Change [name]'s leave PIN** / **Set [name]'s leave PIN**, **Remove PIN**, "The current PIN for this profile was not accepted. Check it and try again."
- Approved and blocked titles: **Approved titles** · **Blocked titles** ("Blocked titles stay hidden for [name], even when they are approved.") · the search field and "No matching titles.", "These results are unavailable. Try searching again.", "No searchable integrations are available for this profile." · **Load more approvals** / **Load more blocked titles** · **Approve this title?** ("Allow [title] for [name]? The server checks the title before saving.") · **Remove this approval?** ("Remove [title] from [name]'s approved titles? The profile's age restrictions will apply again.") · **Unblock this title?** ("Show [title] to [name] again? This profile's age restrictions still apply.") · **Block this title?** ("Hide [title] from [name]? A block outranks an approval.") · empty "No titles have been approved for [name]." / "No titles are blocked for [name]." · "Title approved for [name].", "Approval removed. The profile's age restrictions apply again.", "[title] is blocked for [name].", "Adult titles cannot be approved."
- Add-ons: a configurable add-on's row carries **Reconfigure** next to **Remove** and **Reconfigure** opens its configure page in the browser; a server that will not hand out the link leaves "Couldn't get the configure link." on the page with **Try again**. The TV row's hold-OK panel is **Manage [Addon]**. An add-on declaring `player`/`library` also shows its watch-activity status badge in the row and details/Manage panel ([TRACK-CONSENT-001](../specs/behavior/tracking-addon-consent.md); § Watch-activity tracking add-ons below). Order: **Reorder** turns each row's actions into **Move up** · **Move down** (disabled at the ends) and **Done** turns them back; a move shows at once and the order is saved in the background. With a filter active a move swaps with the next shown add-on. A failed save restores the last saved order with "Couldn’t save the add-on order. Try again." and **Retry**. Reorder appears only to a session that can manage add-ons, on a server that reports add-on priority.
- Settings notes and refusals: **Watching as** · the profile card's account row reads "Connected to a server" or "Using this device locally" · TV sign-out "Your profiles and progress stay on your account." · "The primary profile cannot be deleted." · "Profile limit reached." A page that fails to load keeps the rows it has, one error line and a retry.
- Settings › About VIPTV ([AND-APP-UPDATE-001](../specs/behavior/app-updates.md#settings--about-viptv)): the build's version is one selectable line under the title **VIPTV**, **"Version [version]"** or **"Development build"** when the build has none, and no layout repeats it in the update lines below. On TV the **Version** row carries it as its value. In a build with a built-in update address the TV Build panel adds "Without a server, or when it can’t be reached or publishes no updates, they come from an address built into this app." and the Privacy panel "An update check can also go to the address built into this app, and says nothing about what you watch." (proposed).
- Settings › About skip-time sources: **"Skip times from AniSkip, Anime Skip and TheIntroDB."** Each project name opens its site on phone, tablet, desktop and web; TV draws both lines as plain text. Under it, **"AniSkip data is available under the ODbL 1.0."**, with **ODbL 1.0** opening the licence on phone, tablet, desktop and web.
- Open-source licences ([Settings › About](../specs/behavior/account-and-profile-settings.md#open-source-licences)): one entry, **Open-source licences**, on every platform; British spelling, "licence" as the noun, and a licence's own name as its owner writes it. Rows: **[name] — [licence]** over the source address. A text that cannot be read: "The packaged notice could not be opened." · **Close**.
- Account & security ([ACCT-SEC-001](../specs/behavior/account-and-profile-settings.md#account--security-acct-sec-001), proposed): row note "[display name] · @[username]". Page title **Account & security** · "Your name, username and the ways you sign in. Nothing here changes your profiles." · groups **Identity**, **Sign-in**, **Two-factor authentication**, **Recovery**, and for the server owner only **Server**. There is no email row.
  - Identity: **Display name** · **Username** `@[username]` ("You sign in with this.") · **Role** **Owner** / **Member**.
  - Sign-in: **Password** **On** / **Off** (Off: "Passkey-only sign-in is on.") · **Passkeys** `[N]` / **None** ("Sign in with your face, fingerprint or screen lock.") · **Passkey-only sign-in** (off: "Turn off password sign-in. You'll sign in with a passkey, or your recovery code if you lose them."; on: "Only passkeys and your recovery code can sign in."; disabled: "Add a passkey first." / "Make a recovery code first." / "Confirm with a passkey on the web to change this.").
  - Two-factor authentication: **Authenticator app** **On** / **Off** (off: "Ask for a code from an app after your password."; on: "Codes from your authenticator app.").
  - Recovery: **Recovery code** **Saved** / **Not set** ("Made [date]. Resets your password if you can't sign in." or, undated, "Resets your password if you can't sign in.").
  - Server (server owner only): **Allow new accounts** switch ("Anyone who can reach this server can create an account." when on; "Nobody can create a new account on this server." when off; flips in the same frame and reverts on failure with "Could not change who can create accounts. Try again.", or the reason after a refusal). When the setting could not be read the row has no switch and reads "Could not load this setting." with **Try again** (pending "Loading…").
  - Display name editor: **Display name** · "Up to 80 characters." · **Save** / **Cancel** · "Enter a display name." · "Use at most 80 characters." · "Display name saved." · "Could not save your display name. Try again."
  - Username editor: **Username** · "Letters, numbers, or . _ - @. Up to 80 characters." · **Save** / **Cancel** · "Enter a username." · "Use letters, numbers, or . _ - @ only." · "Use at most 80 characters." · "That username is taken." · "You've changed your username recently. Try again tomorrow." · "Username changed to @[username]." · "Could not change your username. Try again."
  - Step-up: **Confirm it's you** · "Enter your password to continue." (passkey-only: "Use one of your passkeys to continue.") · **Password** · **Authentication code** · **Continue** (**Checking…**) · **Use a passkey instead** / **Use a passkey** · **Cancel** · "That password is not correct." · "That code is not correct. Try again." · "Too many attempts. Wait 1 minute and try again." / "Too many attempts. Wait [n] minutes and try again." · "That passkey didn't work. Try again or use another." · Android "There's no passkey for this server on this device." · "Turn on a password manager in Android settings to use passkeys." · "Could not confirm it's you. Try again."
  - Recovery code: **Save your recovery code** · "This is the only time it's shown. With it you can reset your password if you can't sign in. Keep it somewhere safe, not only on this device." · **Copy code** (**Copied**) · **Save as file** · **I saved this code** · **Done** · "Tick “I saved this code” first. It won't be shown again." · "New recovery code saved. Your old code no longer works." · "Could not make a new recovery code. Your current code still works."
  - Authenticator setup: **Set up an authenticator app** · **1 Add VIPTV to your app** · "Scan this code with an authenticator app such as Google Authenticator, Microsoft Authenticator, 1Password or Aegis." · **Open in authenticator app** · **Can't scan it? Enter this key** · **Copy key** · **2 Enter the code it shows** · **Authentication code** · **Turn on** (**Checking…**) · **Cancel** · "That code is not correct. Check the time on your device and try again." · "This setup expired. Start again." · **Start again** · "Could not set up two-factor authentication. Try again." · "Two-factor authentication is already on." · "Two-factor authentication is on." · "Two-factor authentication is off." · "Could not turn off two-factor authentication. Try again." · QR accessible name "QR code for your authenticator app".
  - Passkeys page: **Passkeys** · "A passkey signs you in with your face, fingerprint or screen lock instead of a password. You can add one on each device you use." · "Added [date] · Last used [date]" / "Added [date] · Never used" (+ " · Synced") · **Rename** · **Remove** · **Add a passkey** · "Add passkeys from VIPTV in a browser." · "No passkeys yet." · "You have 20 passkeys, the most an account can have. Remove one to add another." · "Could not load your passkeys." · "This server doesn't support passkeys yet." · **Retry** · "Passkey added." · "This device already has a passkey for your account." · Android "Turn on a password manager in Android settings to use passkeys." · "Could not add the passkey. Try again." · "Passkey removed." · "Turn off passkey-only sign-in to remove your last passkey."
  - **Name this passkey** (**Name**, default "[Browser] on [OS]", the device's name in the Android app, or "Passkey") · **Save** / **Skip** · **Rename passkey** (**Name**) · **Save** / **Cancel** · "Enter a name." · "Use at most 64 characters." · "Could not rename the passkey. Try again."
  - Passkey-only: "Passkey-only sign-in is on." · **Turn password sign-in back on** · "Choose a new password. You'll be able to sign in with it or with a passkey." · **New password** ("At least 12 characters.") · **Confirm new password** · **Turn on password sign-in** · **Cancel** · "Password sign-in is on."
  - TV: **Display name** · **Username** · **Role** · **Password** · **Two-factor authentication** · **Passkeys** · **Recovery code** · **Allow new accounts** (server owner only) with its on or off note, or "Could not load this setting." with **Try again**, then "Change these from VIPTV on your phone or computer, or in a browser."
- Household PIN: "Use a 4–8 digit PIN to protect leaving kids profiles. Turn off kids mode on all profiles before removing the PIN." A blocked removal reads "Turn off kids restrictions on all profiles before removing the PIN."
- Devices & sessions (proposed, [ACCT-SPLIT-001 § Devices and sessions](../specs/behavior/account-and-profile-settings.md#devices-and-sessions)): title **Devices & sessions** · "Everywhere [name]'s account is signed in. Signing a device out doesn't delete anything from the account." · group labels **This device** and **Other devices** · a row reads its name over **[Platform] · VIPTV [version] · [profile]** and **[Activity] · Signed in [Dec 14, 3:42 PM]** · activity **Active now**, **Active [N] min ago**, **Active [N]h ago**, **Active yesterday**, **Active [Dec 14]** · platforms **Web**, **Android**, **Android TV**, **iOS**, **Windows**, **macOS**, **Linux**, **TV browser**, **webOS**, **Tizen**, **Roku**, **VIPTV app** · default names **[Browser] on [OS]** (**Chrome on Linux**, **Safari on iPhone**), **Web browser**, **Android phone**, **Fire TV**, **Android TV**, **iPhone**, **iPad**, **Windows computer**, **Mac**, **Linux computer**, **[Platform] TV**, **VIPTV app** · actions **Rename**, **Sign out**, **More** (phone), **Sign out all other devices**, **Sign out of all devices** (not on TV) · pending **Saving…**, **Signing out…** · empty "No other devices are signed in." · **Retry** · **Refresh**.
- Rename device: **Rename device** · **Device name** · "Only shown in your account's device list." · **Save** / **Cancel** · "Use 1 to 80 characters." · "This device is no longer signed in." · "Could not rename the device. Try again." Sign-out failure: "Could not sign out [device name]. Try again.", or the reason after a refusal.
- Change password (opened from **Account & security › Password**): **Current password** · **New password** · **Confirm new password** · **Change password** · **Cancel** · "Password changed. Other devices stay signed in." · "Use at most 256 characters." · "That password is not correct." · "Passwords do not match." · "Too many attempts. Wait 1 minute and try again." / "Too many attempts. Wait [n] minutes and try again." · "Could not change your password. Try again."
- Delete account on a passkey-only account: **Confirm with a passkey** replaces the password field; without WebAuthn "Delete this account from VIPTV in a browser.".
- Delete account: type the username to confirm ("Type [username] to confirm"), the account password, plus the household PIN when one is set. "The username or password is not correct." · "The parent PIN is not correct." · "Other accounts still need an owner. Have them delete their accounts first." · "Could not delete your account. Nothing was changed. Try again." Success signs out with "Your account was deleted."
- The TV does not implement household PIN or account deletion, so those rows are absent there; **Account & security** opens read-only; **Devices & sessions** renames devices and signs out other devices, without **Sign out of all devices**.
- Own-account writes ([ACCT-SPLIT-001 Roles](../specs/behavior/account-and-profile-settings.md#roles), proposed): members and the server owner change their own Household PIN, devices, add-ons, source integrations, matches and gateways alike. On a kids profile the household PIN has not unlocked, those pages read "Unlock parental controls or switch to an adult profile to change this." `owner_required` means server administration and reads "Only the server owner can do this." The owner lines below stay only for a member on a server that omits `manage_own_account` / `manage_integrations`.
- Settings › Account › Source integrations: unifies IPTV/Xtream accounts (multi-account status/expiry/streams, adult/XXX filtering, sync/check, Live TV categories & lineup), M3U playlists and VIPTV Sources on one page (no standalone **Xtream connections** row). The legacy read-only line is "Only the account owner can change connections."; a failed request shows its own error instead, never both. While it is unknown what the viewer may change, this page, **Add-ons** and **VOD matches** read "Could not load what you can change here." with **Try again** (pending "Loading…") in place of any read-only line.
- VOD matches: a profile restriction reads "VOD matches aren’t available for this profile. Unlock parental controls or switch to an adult profile."; the legacy read-only line and the legacy rejected save both read "Only the account owner can change matches."
- Playback gateways: access lines **Yours** · **Yours · Shared with all server accounts** · **Shared with all server accounts** · **Shared with your account**. Server owner only (proposed): the switch **Share with all server accounts** ("Every account on this server can play through this gateway. They can't see its key or change it.") · **Stop sharing [gateway name]?** ("Accounts without their own access lose this gateway at their next playback.") · **Stop sharing** / **Cancel** · "Could not change sharing. Try again.", or the reason after a refusal · "Only the server owner can share a gateway with all accounts." · Access, while shared: "Every account on this server can already use this gateway. Accounts granted here keep access if you stop sharing."

## Watch-activity tracking add-ons (TRACK-CONSENT-001)

Proposed strings for add-ons that declare the `player` and/or `library` resource
([TRACK-CONSENT-001](../specs/behavior/tracking-addon-consent.md)). These add-ons
receive a third party's copy of playback and My List activity, so every
permission is explicit, unchecked by default, per profile, and off on kids
profiles. `[Addon]` is the add-on's name; `[Provider]` is the linked native
provider, **Simkl** today. Placeholders are replaced verbatim; no extra
punctuation is added.

### Install and upgrade consent

- Install section heading: **Watch activity**
- Required checkbox: **Allow this add-on to receive what this profile watches**
- Explanation under the checkbox: **VIPTV sends this profile's playback and My List activity to [Addon]. It is a third-party service.**
- Hint while Install is disabled solely for the unchecked box: **Allow watch activity first to install this add-on.**
- Install / Allow pending: **Saving…**; install pending: **Installing…**.
- Kids profile install note, replacing the checkbox and keeping Install disabled: **Watch activity isn't shared from kids profiles.**
- Upgrade that newly adds `player`/`library`: **This add-on now asks to receive your watch activity.** · checkbox **Allow this add-on to receive what this profile watches** · action **Allow watch activity** (disabled until checked) · **Cancel** / close leaves the add-on installed with tracking paused.
- Upgrade that expands the tracking scope: **This add-on now asks to receive more of your watch activity.** · checkbox **Allow this add-on to receive what this profile watches** · action **Allow again** (disabled until checked) · **Cancel** / close leaves the add-on installed with tracking paused.

### Status labels (list row and add-on details)

The label is the visible status and is also included in the add-on row's accessible name. It never truncates.

| State | Exact label |
|---|---|
| Active, consent covers the current scope | **Receives your watch activity** |
| Never granted or revoked | **Not sharing watch activity** |
| Upgrade needs re-consent | **Watch activity paused** |
| Disabled for this profile by the profile switch | **Off for this profile** |
| Kids profile | **Off for kids profiles** |
| Native provider linked and overlap opt-in off | **Off — Simkl is linked** (pattern: **Off — [Provider] is linked**) |

### Add-on details — Watch activity section

- Section heading: **Watch activity**
- Normal switch label: **Allow this add-on to receive what this profile watches**
- Normal switch note: **Sends this profile's playback and My List activity to [Addon].**
- Active note: **Sends this profile's playback and My List activity to [Addon].**
- Kids profile note, with no switch or re-consent action: **Watch activity isn't shared from kids profiles.**
- Failure line, with the action in place: **Couldn't change watch activity sharing. Try again.** · **Retry**. After a refusal the reason stands in place of **Try again.**, without **Retry**.
- TV **Manage [Addon]** tracking action: **Allow watch activity** (off), **Allow again** (paused), **Turn off watch activity** (active).

### Native provider overlap (Simkl)

- Warning title line: **Simkl is already linked for this profile.** (pattern: **[Provider] is already linked for this profile.**)
- Warning body, shown at install and whenever the overlap gate is closed: **This add-on and your linked Simkl account would both receive your watch activity and could record it twice. Watch activity for this add-on stays off unless you turn it on.** (pattern with **[Provider]** for another provider.)
- Install opt-in checkbox, unchecked by default in addition to the required checkbox: **Send watch activity to this add-on as well**
- Details switch label when the overlap gate is closed or open: **Send watch activity to this add-on as well**
- Details reminder while the overlap gate is open and dispatch is active: **Simkl is also linked for this profile. The same activity is sent to both.** (pattern with **[Provider]**.)
- TV **Manage [Addon]** tracking action when the overlap gate is closed: **Allow watch activity anyway**
- Status label while the gate is closed: **Off — Simkl is linked** (pattern: **Off — [Provider] is linked**)

## Casting — proposed ([PLAY-CAST-001](../specs/behavior/cast-to-tv.md))

- Cast button accessible names: **Cast** · **Connecting to [device]** · **Casting to [device]**. iOS: the system **AirPlay** name.
- Web player AirPlay button accessible name: **AirPlay**. Failure notice: **Couldn't play on the TV. Playing here.**
- Picker: the system's own words (**Cast to**, **Stop casting**).
- Mini controller and expanded controller: **Casting to [device]** (AirPlay: **Playing on [device]**) · **Preparing on TV** · **Channel up** · **Channel down** · **Stop** · **Channels** · **Play here** · **Audio & subtitles** · **Streams** · **Volume** · **Mute or unmute**. The Live row of the channel playing on the TV: **On TV**.
- Disconnected: **Disconnected from [device]** · **Play here** · **Reconnect**. Another sender: **[Device] is playing from another device** (toast).
- Profile mismatch: **[Device] is playing for [profile]** · **Take over** · **Leave**.
- Failures: **[Channel] didn't start on [device].** · **Try again** · **Next channel**. **This source can't play on [device].** · **Choose another source** · **Play here**.
- Track panel while casting: **Not available while casting** under an image subtitle track.
- Direct AirPlay from the phone's player and AirPlay from the web player: **Playing on [device]** (**Playing on TV** without a name), with **These subtitles can’t show on the TV** while a provider subtitle is selected. Track panel: **Not available on the TV** under a provider subtitle, and **Subtitle styles don’t apply on the TV.** under the inline settings.
- Receiver (TV): **Ready to cast from [device]** · **[Profile] · Cast from [device]**.
- VIPTV to VIPTV (later): picker group **VIPTV apps** · **[TV] can't use [profile]** · TV notification **[Profile] wants to play [title]** with **Open**.

## Watch on TV (phone remote) — proposed for Android phone and tablet

The remote is proposed for the KMP app on Android phone and tablet
([AND-038](../docs/platforms/ANDROID_DESIGN.md#and-038--android-phone-and-tablet-vizio-remote-2026-11-02)),
superseding the earlier exclusion; no layout shows the **Watch on TV** row it
starts from until it ships (`components.md` §11). A TV signs in with
**Settings › Account › Add a device**.

- Settings row (Android phone and tablet): **Watch on TV** · "Use this phone as a Vizio TV remote" · value "Off" until a TV is paired, then the TV name.
- Intro: "Use this phone as your TV remote" / "Works with Vizio SmartCast TVs on the same Wi‑Fi as this phone. It's off until you set it up." Points: "Arrows, OK, Back, play and volume for your TV." · "Opens VIPTV on the TV in one tap." · "What's playing on this phone stays here. Nothing is sent to the TV." Note: "VIPTV searches your local network only to find your TV." Button: **Set up a TV**.
- Choose your TV: "Looking for Vizio TVs on your Wi‑Fi…" · "Don't see your TV?" / "Turn the TV on, then check it's on the same Wi‑Fi as this phone. It can take a few seconds to show up." · **Enter IP address**.
- Permission off: "VIPTV can't look for TVs" / "Local network access is off for VIPTV. Turn it on in your phone's settings, then come back here." · **Open phone settings** (Manual IP entry does not bypass a network permission denial).
- IP entry: "Enter your TV's IP address" / "Find it on the TV under Settings › Network." · **Connect** · **Cancel**.
- PIN: "Enter the PIN on your TV" / "Connecting to [TV name]…" until the TV accepts the request, then "[TV name] is showing a 4-digit PIN." · "Pairs as soon as all 4 digits are in." · **New PIN** · **Cancel**. A wrong PIN reads "Incorrect PIN. Try again."
- Pairing failed: "Can't pair with [TV name]" with one reason, **Try again** and **Cancel**:
  - Too many paired devices: "[TV name] can't pair another device. On the TV, open Menu › System › Mobile Devices and remove one, then try again."
  - Another PIN is open, or too many wrong PINs: "[TV name] isn't taking a PIN right now. Close any PIN on the TV, wait a minute, then try again."
  - Any other refusal: "[TV name] didn't pair. Turn the TV off and on, then try again."
  - No answer: "Can't reach [TV name]. Check the TV is on the same Wi‑Fi and try again."
- Connected: "Connected to [TV name]" / "You can control it from this phone now." · Remote button: "Shows at the top of Home, Live and My List." · **Open the remote** · **Done**.
- One-time tip: "Your TV remote" / "It stays up here on Home, Live and My List. Turn it off in Settings › Watch on TV." · **Got it**.
- Remote: "Connected · [IP]" · "Not reachable" · **Open VIPTV on TV** · Buttons / Swipe · "Swipe to move · Tap for OK" · Back · Play · Pause · Volume. Offline: "Can't reach [TV name]" / "Turn the TV on and check it's on the same Wi‑Fi as this phone." · **Try again** · **Pair again**. While it looks for a TV that didn't answer: "Looking for [TV name]…" / "It didn't answer at its last address. Checking your Wi‑Fi for it." · **Try again** (disabled) · **Pair again**.
- Settings: Remote button ("At the top of Home, Live and My List") · Vibrate on press · Keep screen on ("While the remote is open") · Change TV ("Pair a different Vizio TV") · Forget this TV ("Turns off Watch on TV").
- Forget: "Forget [TV name]?" / "The remote button goes away. You can set up a TV again at any time." · **Forget TV** (danger) · **Cancel**.

## Copy decisions (2026-10-19)

- A guide/stream notice is **source-scoped**: "Guide data isn’t available for this
  source yet. You can still watch this channel." It never claims a per-channel
  failure and never renders above the category chips.
- Empty and failure are separate messages on every list: "Nothing matches these
  filters" (with the newest filter's Remove and Clear all) versus "Couldn’t load
  this catalog" (with Try again). A page with no filter set never blames
  filters: it reads "No titles yet" and offers no clear action. A filtered or
  failed catalog offers **Choose another catalog** as a second action when the
  page has more than one catalog.
- A row that fails is not drawn: no heading, no gap and no retry. The freshness
  lane and the next Home rebuild retry it, and it appears once it loads; a page
  whose rows all fail draws the page state block instead. No page draws a
  "Couldn’t load this row" card
  ([viptv-org/app#14](https://github.com/viptv-org/app/issues/14)).
- "Could not load" strings are never used for a title page; it is "This title
  couldn’t load" with a Go back action.
- Server-originated messages are mapped to human copy before display; a raw
  backend string ("API route not found") never reaches the UI.
