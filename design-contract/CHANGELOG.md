# Design changes

## 2026-12-29 — TV Web player and catalog collections

[PLAY-WEB-LOGO-001](viptv-design-system/components.md#tv-web-playback-identity-and-seeking--play-web-logo-001)
and [TV-COLLECTIONS-001](viptv-design-system/components.md#catalog-collections--tv-collections-001)
cover TV Web opening artwork, a seek preview for review and three catalog placements.
Refs [design#498](https://github.com/viptv-org/design/issues/498).

## 2026-12-29 — Premiere on TV and wide Home

[HOME-PREMIERE-001](viptv-design-system/components.md#premiere-on-home--home-premiere-001)
(proposed) gives the featured art more room, keeps one focused action and
shows slide progress in a row of previews. Double Feature, The Lineup and
Filmstrip are independent carousels. Refs [design#497](https://github.com/viptv-org/design/issues/497).

## 2026-12-29 — One focus cue on native TV controls

[Buttons](viptv-design-system/components.md) and
[PLAY-TV-SEEK-001](specs/behavior/player-playback-controls.md#native-tv-seek-bar--play-tv-seek-001)
(proposed) use the focused fill on actions and the thumb on the timeline.
Intro, recap and credits remain visible across played time.
Refs [app#2440](https://github.com/viptv-org/app/issues/2440).

## 2026-12-29 — Direct playback on native clients

[PLAY-NATIVE-001](specs/behavior/player-playback-controls.md#native-direct-play--play-native-001)
(proposed) keeps playback, source changes and recovery on the viewing device
for native Android TV, phones, tablets and desktop. Only App Web and TV Web
may use gateway playback. Refs [design#493](https://github.com/viptv-org/design/issues/493).

## 2026-12-27 — AirPlay from the web player

[cast-to-tv.md § Web player AirPlay](specs/behavior/cast-to-tv.md#web-player-airplay), [components.md § Player controls](viptv-design-system/components.md#10-player-controls) and [copy.md](viptv-design-system/copy.md) (proposed): where WebKit offers its playback target picker, the web player's existing cast slot shows an **AirPlay** button while a target is available, with the accent on an accent disc while a TV plays. One video element stays while AirPlay is active across seeks, the next episode and another source, and playback returns to the page at the TV's position; a failed start or early drop shows **Couldn't play on the TV. Playing here.** While the TV plays the page shows **Playing on TV** on a plain background, with the note for provider subtitles, as the iPhone does. A gateway playlist subtitle goes to the TV, and a pause past the lease reopens at the kept position. Refs [app#1686](https://github.com/viptv-org/app/issues/1686).

## 2026-12-27 — In the download picker, Best match marks a source that can be saved

[downloads.md § Download-mode source list](specs/behavior/downloads.md#download-mode-source-list) and [source-drawer.md](specs/behavior/source-drawer.md#download-mode-and-downloaded-sources) (proposed): a row that can't be saved never carries **Best match**. The mark is on the first row in ranking order that can be saved and passes the hard filters, or on none. The play picker is unchanged. Refs [design#484](https://github.com/viptv-org/design/issues/484), [app#2396](https://github.com/viptv-org/app/issues/2396).

## 2026-12-27 — A title can be marked and its place set without an account

[WATCH-CORRECT-001](specs/behavior/correct-a-place.md) and [copy.md § History](viptv-design-system/copy.md#history) (proposed): **Mark watched**, **Mark unwatched** and **Resume at…** do the same with and without an account, and History no longer says that corrections need a server. The spec says what each one does to the place, History and Continue Watching. In both modes a title removed from Continue Watching stays removed when it is marked, until it is played again or a new episode comes out. Refs [design#482](https://github.com/viptv-org/design/issues/482), [app#2365](https://github.com/viptv-org/app/issues/2365).

## 2026-12-27 — Without an account, Settings lists only pages that work on this device

[account-and-profile-settings.md § Local mode](specs/behavior/account-and-profile-settings.md) and [ACCT-SPLIT-13](specs/behavior/account-and-profile-settings.md#acceptance): without an account, Settings lists only the pages that do something on the device; a page that needs a server is absent rather than disabled on every surface (including **Household PIN**, **Add a device** on phone, tablet, desktop and web, and **VOD matches** and **Playback gateways** on TV), a group with no listed page shows no heading, no link into an absent page is drawn, and TV's Add-ons page shows no pairing card. Refs [app#2377](https://github.com/viptv-org/app/issues/2377).

## 2026-12-27 — Wording for a failed local start, a place without a length and an episode without a season

[copy.md](viptv-design-system/copy.md) (proposed): the server sign-in forms leave out why **Use without an account** couldn't start (LOCAL-START-001). History reads **In progress** for a place whose length isn't known, without a percentage (PROGRESS-UNKNOWN-001). In Continue Watching an episode with no season reads **`E7 · The Long Way Round`**, and a series' line has no time left (CW-SERIES-CARD-001). Refs [design#474](https://github.com/viptv-org/design/issues/474).

## 2026-12-27 — A series in Continue Watching is named after the show

[copy.md, CW-SERIES-CARD-001](viptv-design-system/copy.md) (proposed) and [AND-042-CARDS](docs/platforms/ANDROID_DESIGN.md): the card's title is the series, and the line under it names the season, the episode and the episode's own name while it can be resumed or played next. It reads the same straight after playback and after a restart. Refs [design#472](https://github.com/viptv-org/design/issues/472), [app#2331](https://github.com/viptv-org/app/issues/2331).

## 2026-12-27 — A playback speed picked in the player lasts until the player closes

[next-episode-autoplay.md](specs/behavior/next-episode-autoplay.md#how-the-next-episode-starts) and [§ Acceptance](specs/behavior/next-episode-autoplay.md#acceptance) (proposed): a playback speed picked in the player stays through the next and picked episodes, another source and every reopening of the same film until the player closes; a live channel plays at 1× and the speed is never written to the profile. Refs [app#2316](https://github.com/viptv-org/app/issues/2316).

## 2026-12-27 — A movie's TV card without a known length keeps its caption

[copy.md § Details, PROGRESS-UNKNOWN-001](viptv-design-system/copy.md#details) (proposed): on TV a movie that can be resumed in a file without a length shows its year and runtime under the title, as [TV captions](viptv-design-system/components.md#6-cards-and-tiles) asks of every card, and never a time left. Refs [design#467](https://github.com/viptv-org/design/issues/467).

## 2026-12-27 — A saved place without a known length

[copy.md § Details, PROGRESS-UNKNOWN-001](viptv-design-system/copy.md#details) and [WATCH-REOPEN-001](specs/behavior/reopen-finished-title.md#the-rule) (proposed): a title left part way through in a file that doesn't say how long it is can be resumed; its card, row and Details leave out the progress bar and the time left. A finished title played again in such a file becomes a rewatch, judged by the length it was finished with. Refs [core#140](https://github.com/viptv-org/core/issues/140).

## 2026-12-27 — A subtitle pick carries on to the next episode

[PLAY-SUBTITLE-MODE-001](specs/behavior/subtitle-mode.md#a-pick-carries-on-to-the-next-episode) and [player-audio-subtitles-panel.md](specs/behavior/player-audio-subtitles-panel.md#track-rows) (proposed): a subtitle track or **Off** picked in the player stays for the following episodes of the series until the player is closed, and is found again by language, kind and origin. It is never written to the profile, and changing **Show subtitles** or **Language** replaces it. A track row that shows a reason keeps the space above and below its lines. Refs [app#2267](https://github.com/viptv-org/app/issues/2267).

## 2026-12-26 — Home, Live and the player say why a change failed

[components.md § Feedback, REFUSED-WRITE-001](viptv-design-system/components.md#9-feedback), [copy.md § Errors](viptv-design-system/copy.md#errors) and [player-audio-subtitles-panel.md](specs/behavior/player-audio-subtitles-panel.md) (proposed): removing a title from Continue Watching, marking it watched, the star in the TV full guide and the audio choice and subtitle settings in **Audio & subtitles** say why when they were not saved. A failed **Undo** takes the title away again and says why in the toast, which carries **Retry** where it can help. A choice in the player says it on its row, or in the player notice once the panel is closed. Refs [app#2201](https://github.com/viptv-org/app/issues/2201).

## 2026-12-26 — An incomplete download can be fetched again from every place

[incomplete-download.md](specs/behavior/incomplete-download.md) and [downloads.md § Download-mode source list](specs/behavior/downloads.md#download-mode-source-list) (proposed): **Change source** lets the viewer pick the source of an incomplete download again, and its row reads **Incomplete · ends at [1:48:00]**. **Download again** looks for a source when none is saved. A file that can't be read at all any more isn't marked as incomplete. Refs [app#2243](https://github.com/viptv-org/app/issues/2243).

## 2026-12-26 — Settings say why a change failed

[components.md § Feedback, REFUSED-WRITE-001](viptv-design-system/components.md#9-feedback), [copy.md § Errors](viptv-design-system/copy.md#errors), [Settings](specs/behavior/account-and-profile-settings.md) and [tracking-addon-consent.md](specs/behavior/tracking-addon-consent.md) (proposed): add-ons, source integrations, gateways and the Profile page say why beside the control, and **Retry** there repeats the change. A form, and the TV **Manage [Addon]** panel, have no second button: the one that was pressed is the retry. Removing what is already gone counts as done. Profiles, IPTV connections and signing out of all devices get their own first words. Refs [app#2200](https://github.com/viptv-org/app/issues/2200).

## 2026-12-26 — A slow device never changes the source

[long-wait.md](specs/behavior/long-wait.md) and [source-best-match.md § Fallback](specs/behavior/source-best-match.md#fallback) (proposed): a player that doesn't answer, or gives up by itself, is the device's fault, not the source's. The first failure page stays whatever the player reports later. The 20 s start limit no longer moves on from a source that has delivered enough, and a live channel only moves to a backup source when enough media brings no picture twice. No new text on screen. Refs [app#2228](https://github.com/viptv-org/app/issues/2228).

## 2026-12-26 — Verified TV playback and the source hold menu

Proposed [TV delivery](specs/behavior/source-best-match.md#verified-tv-delivery--tv-play-delivery-001)
checks compatibility for ordinary starts and preserves the original or remux when
compatible. **Prefer direct play** sets initial focus in the existing hold menu on
supported non-Roku TVs. **Direct play** requests the original for that source and
that start.

## 2026-12-26 — Clearer timing and audio feedback

Proposed [subtitle timing](specs/behavior/subtitle-synchronization.md) shows the applied value once and explains why Auto is unavailable. [Roku recovery](specs/behavior/player-playback-controls.md) confirms the switch to compatible audio.

## 2026-12-26 — A cut download with a connection but no stream

[incomplete-download.md](specs/behavior/incomplete-download.md), [components.md § Player controls](viptv-design-system/components.md#10-player-controls) and [copy.md](viptv-design-system/copy.md) (proposed): when no stream is found at the cut of a download, the page reads "The file on this device ends at [1:48:00]. Download it again, or choose another source." The stream takes over on **Always ask** too. Refs [app#2195](https://github.com/viptv-org/app/issues/2195).

## 2026-12-26 — A refused change says why

[components.md § Feedback, REFUSED-WRITE-001](viptv-design-system/components.md#9-feedback), [copy.md § Errors](viptv-design-system/copy.md#errors), [Settings](specs/behavior/account-and-profile-settings.md) and [tracking-addon-consent.md](specs/behavior/tracking-addon-consent.md) (proposed): a change that jumps back says why beside its control. **Retry** stands there only when trying again can help: after no answer, or when the value was changed on another device, which then shows first. A refusal gives its reason without **Retry**, and "Your server did not allow this." when the server names none. On TV the remote stays on the control. Refs [app#2163](https://github.com/viptv-org/app/issues/2163).

## 2026-12-26 — Subtitle timing and compact playback controls

Proposed [track panel](specs/behavior/player-audio-subtitles-panel.md),
[timing](specs/behavior/subtitle-synchronization.md) and
[playback controls](specs/behavior/player-playback-controls.md): persistent track
access, exact provider-release selection, acknowledged signed timing, 100 ms
steps with accelerating hold, Auto/Reset/Undo, qualified automatic defaults,
separate audio sync, grouped subtitle settings/sample, compact episode rows,
local desktop routing and same-source Roku sound recovery. Components, copy and
acceptance scenarios describe each entry, failure and return flow; adoption and
physical qualification remain pending.

## 2026-12-26 — A download that is cut off says so

[incomplete-download.md](specs/behavior/incomplete-download.md) (new, proposed), [downloads.md § Downloads page](specs/behavior/downloads.md#downloads-page), [components.md § Player controls](viptv-design-system/components.md#10-player-controls) and [copy.md](viptv-design-system/copy.md): a downloaded file plays up to the point where it is cut off, and goes on behind a damaged part. At the cut a stream takes over; without a connection the player says "This download is incomplete" and where the file ends. The place stays and the title isn't marked as watched. The Downloads page reads "Incomplete · ends at [1:48:00]" and offers **Download again**. Refs [app#2195](https://github.com/viptv-org/app/issues/2195).

## 2026-12-26 — A film that can't be opened at its place says so

[missed-start.md](specs/behavior/missed-start.md) (new, proposed), [components.md § Feedback](viptv-design-system/components.md#9-feedback) and [copy.md](viptv-design-system/copy.md): when a film can't be opened at its saved place, it plays from the beginning with the notice "Couldn't continue from [14:02]. Playing from the beginning." The saved place stays until the viewer skips, chooses to start over, or gets within 30 s of it. A skip that can't be reached leaves playback where it was. Refs [app#2194](https://github.com/viptv-org/app/issues/2194).

## 2026-12-26 — A slow device is not a broken source

[long-wait.md](specs/behavior/long-wait.md) (new, proposed), [components.md § Feedback](viptv-design-system/components.md#9-feedback), [§ Player controls](viptv-design-system/components.md#10-player-controls) and [copy.md](viptv-design-system/copy.md): the player keeps waiting while media arrives or frames are decoded, for 2 minutes at most, and says after 10 s what it is doing. When the video arrived but no picture came, the failure page names the device and offers **Try again** first. A download's failure no longer names a source. Refs [app#2206](https://github.com/viptv-org/app/issues/2206).

## 2026-12-26 — A switched-off button says so, and says why

[components.md §1 Buttons](viptv-design-system/components.md#1-buttons), [§2 Segmented control](viptv-design-system/components.md#2-chips-and-segmented-controls), [Settings § VOD matches](specs/behavior/account-and-profile-settings.md) and [copy.md](viptv-design-system/copy.md) (proposed): a switched-off destructive button drops its danger colour and keeps it only while its own action runs. **Refresh status** in the Live organizer reads **Refreshing…** from the press, and "Could not refresh stream health." under the last numbers when that fails. **VOD matches** says once why **Match title** is off for a read-only viewer. On TV a read-only row still takes focus, so the remote reaches the end of every Settings list, and **Load more titles** hands focus to the first new title. **Source integrations** tells a locked kids profile how to unlock, as specified, instead of naming the account owner. Segment labels read in full on a 360 dp phone and with large text: less side padding, then wrapping between words, then stacked. Refs [app#2183](https://github.com/viptv-org/app/issues/2183), [app#2184](https://github.com/viptv-org/app/issues/2184), [app#2185](https://github.com/viptv-org/app/issues/2185), [app#2186](https://github.com/viptv-org/app/issues/2186), [app#2191](https://github.com/viptv-org/app/issues/2191), [app#2193](https://github.com/viptv-org/app/issues/2193).

## 2026-12-26 — Source rows: the name gets its room before the badges

[components.md § Cards and tiles, SRC-ROW-BADGES-001](viptv-design-system/components.md#6-cards-and-tiles), [downloads.md](specs/behavior/downloads.md) and [source-drawer.md](specs/behavior/source-drawer.md) (proposed): on a source row the add-on's name is never shortened for a badge, and no badge is cut. A badge that does not fit whole beside the name moves to the front of the tag line, **Best match** and **Downloaded** first. The focused or hovered row scrolls a tag line or name that does not fit. No new copy. Refs [app#2182](https://github.com/viptv-org/app/issues/2182).

## 2026-12-26 — Unknown stream health and unknown rights say so

[components.md § Feedback, PART-RETRY-001](viptv-design-system/components.md#9-feedback), [Settings § States](specs/behavior/account-and-profile-settings.md#states), [integration-permissions.md § Authority](specs/behavior/integration-permissions.md#authority), [live-empty-state.md](specs/behavior/live-empty-state.md) and [copy.md](viptv-design-system/copy.md) (proposed): when it could not be read what a session or profile may change, **Add-ons**, **Source integrations**, **VOD matches** and Live say "Could not load what you can change here." with **Try again** instead of turning read-only. The Live organizer's health card says "Could not load stream health." with **Try again** instead of **Idle**. An answer read before stays in use when a later read fails, and an unknown one still grants nothing. Refs [app#2160](https://github.com/viptv-org/app/issues/2160).

## 2026-12-26 — Skip times are asked for again, and credits wait for the length

[auto-skip-segments.md § Reading the markers](specs/behavior/auto-skip-segments.md#reading-the-markers) and [§ When a segment skips](specs/behavior/auto-skip-segments.md#when-a-segment-skips) (proposed): a late answer with the intro, recap and credits times is used while that playback is open, and a request that fails is asked again a few times with growing pauses. An empty answer or a refusal is final, and closing or changing the playback ends the asking. Credits of a last episode or movie whose length isn't known yet show **Skip credits** first and jump once the length is known. No new copy. Refs [app#2172](https://github.com/viptv-org/app/issues/2172), [app#2161](https://github.com/viptv-org/app/issues/2161).

## 2026-12-25 — About names the skip-time databases

[account-and-profile-settings.md § Skip-time sources](specs/behavior/account-and-profile-settings.md#skip-time-sources) and [copy.md](viptv-design-system/copy.md) (proposed): Settings › About credits **"Skip times from AniSkip, Anime Skip and TheIntroDB."** and **"AniSkip data is available under the ODbL 1.0."** Each name and **ODbL 1.0** opens its site on phone, tablet, desktop and web; TV draws both lines as plain text. Refs [app#2165](https://github.com/viptv-org/app/issues/2165).

## 2026-12-25 — A part of a settings page that could not be read can be asked for again

[components.md § Feedback, PART-RETRY-001](viptv-design-system/components.md#9-feedback), [Settings § States](specs/behavior/account-and-profile-settings.md#states) and [copy.md](viptv-design-system/copy.md) (proposed): when only one profile's limits or leave PIN status could not be read, that profile gets its own **Try again** on **Parental controls**, and the controls that need the missing value stay off. A profile without kids restrictions says its limits are unavailable too. **Allow new accounts** no longer disappears when it could not be read: it reads "Could not load this setting." with **Try again**. Refs [app#2153](https://github.com/viptv-org/app/issues/2153).

## 2026-12-25 — Skeletons start where the content starts

[components.md § Feedback, SKELETON-PLACE-001](viptv-design-system/components.md#9-feedback) and [live-empty-state.md](specs/behavior/live-empty-state.md) (proposed): the first skeleton row starts at the x and y of the first loaded row, with the page's margins, headings and controls in place, and a progress line takes no room while skeletons stand in. Live's loading form follows the guide: its search field, filters, preview panel and six guide rows. [copy.md](viptv-design-system/copy.md): a series without any episodes reads **No episodes found.** on a tablet, in the half where its episodes would be, and a failed load says so there. Refs [app#2139](https://github.com/viptv-org/app/issues/2139).

## 2026-12-25 — Subtitles: edge style, box opacity and position

[PLAY-TRACKS-001](specs/behavior/player-audio-subtitles-panel.md#inline-settings) with [Caption look](specs/behavior/player-audio-subtitles-panel.md#caption-look) and [Position](specs/behavior/player-audio-subtitles-panel.md#position), [subtitle-mode.md](specs/behavior/subtitle-mode.md), [copy.md](viptv-design-system/copy.md), [components.md § Player controls](viptv-design-system/components.md#10-player-controls) and [cast-to-tv.md](specs/behavior/cast-to-tv.md) (proposed): the profile gains **Edge style** (**Outline**, **Shadow**, **None**), background opacity (**25%** to **100%**) and **Position** (**Bottom**, **Raised**, **High**), and the player panel gains **Text colour**, **Edge style** and **Position**. Untouched profiles keep white text with a black outline at the usual size and place. On TV the panel's third column is **Subtitle style** and its choices are saved. Subtitles rest above the controls on every platform. Two new preferences: `subtitle_edge_style` and `subtitle_lift`. Refs [app#695](https://github.com/viptv-org/app/issues/695).

## 2026-12-25 — TV: a button's icon and label sit in its middle

[components.md § Buttons, TV-BUTTON-ROOM-001](viptv-design-system/components.md#1-buttons) (proposed): **Play** on Home, **Play** and **Resume** on a title and the calendar's button centre their icon and label like every other TV button, instead of leaving the spare room on the right. **Resume** with the time left keeps the label at the start and the time at the end. Nothing moves while the play is pending. Sizes stay as they are. Refs [app#2142](https://github.com/viptv-org/app/issues/2142).

## 2026-12-24 — Downloads belong to one server and one profile

[DOWNLOADS-001 § Whose downloads the page shows](specs/behavior/downloads.md#whose-downloads-the-page-shows), [§ One server, one profile](specs/behavior/downloads.md#one-server-one-profile) and [copy.md § Downloads](viptv-design-system/copy.md#downloads) (proposed): an adult profile sees every profile's downloads on this server, its own first, and can delete any one or all of them after a confirmation. **Delete** on a series asks first as well, with the count and size. A kids profile sees and deletes only its own, with no hint of others. A download, its unsent progress and its waiting next episode belong to one server; another server's downloads show as one line with their size and a **Delete**, on adult profiles only. After **Change server** the sign-in screen says "Your downloads stay on this device for when you come back." A cold start opens Downloads offline only for the last open profile's downloads on the saved server ([OFFLINE-001](specs/behavior/offline.md)). When the device takes longer than 4 s to open the saved sign-in, the startup screen says so and offers **Try again**, **Change server** and **Check for updates** ([STARTUP-RECOVERY-001](specs/behavior/startup-recovery.md)). Refs [app#2033](https://github.com/viptv-org/app/issues/2033), [app#2044](https://github.com/viptv-org/app/issues/2044).

## 2026-12-24 — The kids rule also covers Sign out and an expired session

[change-server.md § Kids profiles, KIDS-SIGN-IN-001](specs/behavior/change-server.md#kids-profiles) (proposed), with [Settings](specs/behavior/account-and-profile-settings.md) and [copy.md](viptv-design-system/copy.md#connect-and-the-sign-in-choice): after **Sign out** or an expired session that started from a kids profile, the sign-in screen has no **Create account** and no **Use without an account** until somebody has signed in, also after a restart. No new copy. Refs [app#2073](https://github.com/viptv-org/app/issues/2073).

## 2026-12-24 — TV: the offline banner takes its own room

[offline.md § What the viewer sees, TV-BANNER-ROOM-001](specs/behavior/offline.md#what-the-viewer-sees), [app-updates.md § Update prompt](specs/behavior/app-updates.md#update-prompt) and [components.md § Feedback](viptv-design-system/components.md#9-feedback) (proposed): on TV the banner is one row above the page and its header instead of a card over them, so it no longer hides the page title and the focused row. The crash card, the update card and notices move down with the page. Up goes from the page to the crash card, the header and then **Retry**. No new copy. Refs [app#2070](https://github.com/viptv-org/app/issues/2070).

## 2026-12-24 — TV pages make room for larger text

[components.md § Feedback, TV-TEXT-001](viptv-design-system/components.md#9-feedback) and [startup-recovery.md § Copy and placement](specs/behavior/startup-recovery.md#copy-and-placement) (proposed): on TV a block that grows with the text size pushes what follows down, a page that then doesn't fit scrolls, and the guide's rows grow so both lines of a cell fit. The player's times and still preview keep clear of the seek bar's ring. At text size 1.0 only those times move, 14 × scale down. Refs [app#2062](https://github.com/viptv-org/app/issues/2062), [app#2063](https://github.com/viptv-org/app/issues/2063), [app#2064](https://github.com/viptv-org/app/issues/2064).

## 2026-12-24 — The app can update without its server

[app-updates.md § Where updates come from](specs/behavior/app-updates.md#where-updates-come-from) and [§ Sign-in and startup screens](specs/behavior/app-updates.md#sign-in-and-startup-screens), [startup-recovery.md](specs/behavior/startup-recovery.md), [copy.md](viptv-design-system/copy.md) and [components.md](viptv-design-system/components.md) (proposed): when the server gives no usable feed, or there is no server, an update comes from the address built into the app. The first sign-in step and the startup screen with its reason get **Check for updates**. **Update** on **Update required** keeps the notice open and says what it finds: **Checking for updates…**, **No newer version of VIPTV is available yet. Try again later.** or why the check failed. A device without a network reads **You're offline. Connect to the internet to check for updates.** Refs [app#2030](https://github.com/viptv-org/app/issues/2030).

## 2026-12-24 — Change server, from every screen and without losing the old one

[CHANGE-SERVER-001](specs/behavior/change-server.md) (proposed), with [offline.md](specs/behavior/offline.md#what-the-viewer-sees), [startup-recovery.md](specs/behavior/startup-recovery.md), [Settings](specs/behavior/account-and-profile-settings.md), [components.md § Feedback](viptv-design-system/components.md#9-feedback) and [copy.md](viptv-design-system/copy.md#connect-and-the-sign-in-choice): **Change server** is on the startup screen (it replaces **Change connection** there), the offline banner, Downloads line and page state, in Settings above **Sign out**, on **Who's watching?** and on the PIN, **Edit profile** and account setup pages, on every client except the browser. The old session ends only when another server has signed the viewer in; until then **Back to [server]** returns to where they were. Downloads are never deleted. A kids profile gets no **Create account** and no **Use without an account** there. Refs [app#2031](https://github.com/viptv-org/app/issues/2031).

## 2026-12-24 — Downloads follow a kids profile's limits

[DOWNLOADS-001 § Kids profile limits](specs/behavior/downloads.md#kids-profile-limits) and [copy.md § Downloads](viptv-design-system/copy.md#downloads) (proposed): once the device knows a title is over a kids profile's limit or blocked, the download is no longer listed or playable on that profile and a running download for it stops. The file stays, so allowing the title again brings it back without another download. Offline, the last known rules apply. Refs [app#2021](https://github.com/viptv-org/app/issues/2021).

## 2026-12-24 — TV: the crash card stacks under the update card and Up reaches it

[app-updates.md § Update prompt](specs/behavior/app-updates.md#update-prompt) (proposed): on TV the crash report card stacks below the update card in the top-right corner instead of being covered by it, and the cards' buttons grow with their labels. The crash card still never takes focus when it arrives. On Home and Settings it sits between the header and the page: Up from the page's top control reaches **Send report** and Up again the header; Down goes header, card, page. Closing the card, or Down from it, returns to the page control that last had focus. Refs [app#1916](https://github.com/viptv-org/app/issues/1916).

## 2026-12-24 — A full-screen cover closes the keyboard

[components.md § Overlays, COVER-KEYBOARD-001](viptv-design-system/components.md#8-overlays) and [app-updates.md § Focus and inputs](specs/behavior/app-updates.md#focus-and-inputs) (proposed): the Updating screen, the expanded cast controller, the TV remote and the iOS screen-sharing cover take focus from the page behind them and close its keyboard, which stays closed until the viewer picks a field again. The field keeps its text. When the cover goes away, focus is back on the control that had it on TV and for a hardware keyboard. No new copy. Refs [app#2004](https://github.com/viptv-org/app/issues/2004).

## 2026-12-24 — An update keeps its file and its screen until it ends

[app-updates.md § When the app checks](specs/behavior/app-updates.md#when-the-app-checks) and [§ Update flow](specs/behavior/app-updates.md#update-flow) (proposed): a newer build found while an update installs, or while **Allow updates** or **Let VIPTV reopen after updates** waits, is offered when that install ended or was put off. On Android 11, which closes VIPTV when the install permission is turned on, the next start continues the install once from the file it already has. With a server every start checks for updates at once; the 10-minute limit is for a return to the running app. No new copy. Refs [app#1995](https://github.com/viptv-org/app/issues/1995), [app#1994](https://github.com/viptv-org/app/issues/1994).

## 2026-12-24 — An update doesn't interrupt a dialog or a text field

[app-updates.md § Update prompt](specs/behavior/app-updates.md#update-prompt) (proposed): the page around an update card works while the card shows. A download that finishes while a dialog, sheet or menu is open, or while a text field has the focus, comes back as **Update ready** and waits for **Install** instead of starting the install. No new copy. Refs [app#2017](https://github.com/viptv-org/app/issues/2017).

## 2026-12-24 — The update's settings steps notice the setting

[app-updates.md § Updating screen](specs/behavior/app-updates.md#updating-screen), [copy.md](viptv-design-system/copy.md) and [components.md](viptv-design-system/components.md) (proposed): **Allow updates** and **Let VIPTV reopen after updates** notice the setting the moment it is turned on. Behind the system screen the page reads **Turned on** · **Go back to continue the update.**, and the install starts once, when the viewer is back, however they got to the setting. Coming back without the install permission reads **Updates aren't allowed yet**. Refs [app#1989](https://github.com/viptv-org/app/issues/1989).

## 2026-12-24 — Every catalog row on Home ends in a See all card

[copy.md § Home](viptv-design-system/copy.md#home) (proposed): Continue Watching, My List and every Home row that comes from a catalog end in a **See all** card. A catalog row loads up to 60 titles, then the card; a shorter list shows it after its last title unless the row already holds everything. Its caption on a catalog row is **Browse and filter**, with no count because the total isn't known, and its accessible name is **See all [row]**. It opens Browse on that row's list with that list's filters, and Back returns to the card. Phone, tablet, desktop and web keep the **See all** link at the end of the heading; TV draws the card only. Refs [design#405](https://github.com/viptv-org/design/issues/405).

## 2026-12-24 — TV: a title on screen stays until its logo is drawn

[TV-PRESENTATION-133 § Branding layout and readiness](docs/platforms/TV_PRESENTATION_REFINEMENT.md#branding-layout-and-readiness), [copy.md](viptv-design-system/copy.md#tv-presentation-and-experimental-subtitle-timing) and [decisions.md](viptv-design-system/decisions.md) (proposed): when a card names no logo and a later answer brings one, the title stays until that logo is drawn, then they swap in place in one frame; if the logo fails, the title stays. It applies to Details, Home's featured title and the preview of a focused card on Home. A card that names its logo still reserves the slot and shows no title first. Refs [tv-web#344](https://github.com/viptv-org/tv-web/issues/344).

## 2026-12-23 — A phone page that only says something scrolls when it doesn't fit

[components.md § Empty states and artwork, PAGE-MESSAGE-001](viptv-design-system/components.md#13-empty-states-and-artwork) and [live-empty-state.md](specs/behavior/live-empty-state.md) (proposed): on a phone, at every text size, every line and button of an empty page, a failed page, Live's set-up page, startup, the update page or a message in the player can be reached above the docked bars, and none of its text is cut. When it doesn't fit, it scrolls together with the controls above it. Refs [app#1953](https://github.com/viptv-org/app/issues/1953).

## 2026-12-23 — Phone Live keeps a channel row in reach at every text size

[live-native-tv.md § Phone grid guide](specs/behavior/live-native-tv.md#phone-grid-guide) (proposed): when two channel rows don't fit under the search field, the chips and the panel, those scroll away with the list, so a whole row can be reached and no button ends behind a docked bar. At the end of the list the last row scrolls clear of **Jump to now**. Nothing else changes at text size 1.0 on 390 × 844. Refs [app#1945](https://github.com/viptv-org/app/issues/1945).

## 2026-12-23 — The cast mini player and the bottom nav move as one

[components.md § Feedback, DOCK-TEXT-001](viptv-design-system/components.md#9-feedback) and [cast-to-tv.md § Mini controller](specs/behavior/cast-to-tv.md#mini-controller) (proposed): on a phone the cast mini player's bottom edge stays on the bottom nav's top edge at every frame of the nav's slide. Refs [app#1942](https://github.com/viptv-org/app/issues/1942).

## 2026-12-23 — The bottom nav's fade covers page content only

[components.md § Feedback, DOCK-TEXT-001](viptv-design-system/components.md#9-feedback), [cast-to-tv.md § Mini controller](specs/behavior/cast-to-tv.md#mini-controller) and [live-native-tv.md](specs/behavior/live-native-tv.md) (proposed): on a phone the cast mini player is one solid colour down to the bottom nav, at every text size, and **Jump to now** floats above the nav's fade. Refs [app#1937](https://github.com/viptv-org/app/issues/1937).

## 2026-12-23 — Docked bars at larger text sizes

[components.md § Feedback, DOCK-TEXT-001](viptv-design-system/components.md#9-feedback), with [§ Navigation](viptv-design-system/components.md#7-navigation), [cast-to-tv.md § Mini controller](specs/behavior/cast-to-tv.md#mini-controller) and [offline.md](specs/behavior/offline.md#what-the-viewer-sees) (proposed): on a phone no label, button or line of a docked bar is cut at any text size. The cast mini player is at least 64 tall and grows with its text, the offline banner's buttons take their own row when they don't fit beside its icon, and the bottom nav's labels stop growing when the longest one fills its tab. Nothing changes at text size 1.0. Refs [app#1919](https://github.com/viptv-org/app/issues/1919).

## 2026-12-23 — A notice covers nothing that is docked

[components.md § Feedback, NOTICE-DOCK-001](viptv-design-system/components.md#9-feedback), linked from [offline.md](specs/behavior/offline.md#what-the-viewer-sees), [app-updates.md](specs/behavior/app-updates.md#update-prompt) and [cast-to-tv.md § Mini controller](specs/behavior/cast-to-tv.md#mini-controller) (proposed): one rule places every notice clear of the bottom nav, the rail, the cast mini player, the offline banner and the other notices, on every layout and text size. In a short window a toast's text shrinks before it is cut. Toasts on a phone wider than 390 use the page less 16 each side, as on 390. Refs [app#1903](https://github.com/viptv-org/app/issues/1903).

## 2026-12-23 — TV end-of-episode actions size to their label

[PLAY-NEXT-AUTOPLAY-001 § Panel layout and copy](specs/behavior/next-episode-autoplay.md#panel-layout-and-copy): every TV action in the panel is at least 72 high with 28 side padding and sizes to its label on one line; the glass action is at least 340 wide and grows with **Keep watching credits**; the primary action keeps the width of its widest label while the countdown runs, so the actions and the column hold still; and the column takes the row's width when the padded row is wider than 784, keeping its right edge at 1824. Refs [app#1891](https://github.com/viptv-org/app/issues/1891).

## 2026-12-23 — A notice stays clear of the offline banner and doesn't repeat it

[OFFLINE-001 § What the viewer sees](specs/behavior/offline.md#what-the-viewer-sees), [components.md § Feedback](viptv-design-system/components.md#9-feedback) and [copy.md](viptv-design-system/copy.md) (proposed): a notice is placed from the banner's bottom edge, so the two never overlap on any layout or text size. Offline, playing a title without a download says **Needs a connection** instead of the banner's own line, and a press that opens Details shows no offline notice. Refs [app#1898](https://github.com/viptv-org/app/issues/1898).

## 2026-12-23 — A finished title opened for a moment stays finished

[WATCH-REOPEN-001](specs/behavior/reopen-finished-title.md), linked from [Downloads § Watched downloads expire](specs/behavior/downloads.md#watched-downloads-expire) and [components.md § Cards and tiles](viptv-design-system/components.md#6-cards-and-tiles) (proposed): opening a finished episode or movie again changes nothing until 5 % of its length: not the Watched badge, Continue Watching, a download's expiry or what trackers are told. From 5 % on it is a rewatch and resumes where it was left. Refs [backend#587](https://github.com/viptv-org/backend/issues/587), [app#1899](https://github.com/viptv-org/app/issues/1899).

## 2026-12-23 — An expired session ends picture in picture without a save

[PLAY-PIP-001 § Leaving the window](specs/behavior/ios-picture-in-picture.md#leaving-the-window): when the session expires, the last regular save is what remains, because the server has rejected the session and the app can't save again. Sign-out and another profile still save the position. The spec is accepted. Refs [design#383](https://github.com/viptv-org/design/issues/383).

## 2026-12-23 — Picture in picture on iPhone and iPad

[PLAY-PIP-001](specs/behavior/ios-picture-in-picture.md), [components.md § Player controls](viptv-design-system/components.md#10-player-controls) and [copy.md](viptv-design-system/copy.md) (proposed): the player gets the web player's **Picture in picture** button, and leaving the app while playing opens the window too. The app says **Playing in picture in picture** where the picture was, and names a provider subtitle that can't reach the window. Restoring, opening the app and AirPlay go on playing; closing the window pauses and saves; signing out or changing profile ends it. Refs [app#1887](https://github.com/viptv-org/app/issues/1887).

## 2026-12-23 — Passkeys and saved passwords in the Android app

[Account & security § Sign in with a passkey](specs/behavior/account-and-profile-settings.md#sign-in-with-a-passkey), [§ Saved passwords and codes on Android](specs/behavior/account-and-profile-settings.md#saved-passwords-and-codes-on-android) and [copy.md § Two-factor code and passkeys](viptv-design-system/copy.md): Android phones and tablets sign in, add and confirm with passkeys through the system sheet, on the first sign-in page and the password panel. Account fields work with the password manager, a filled code waits for **Verify**, and the system offers to save a password only after the server accepted it. A TV keeps its code and QR sign-in with no system sheet. Refs [app#1653](https://github.com/viptv-org/app/issues/1653).

## 2026-12-23 — A finished Continue Watching card plays the next episode

[components.md § Cards and tiles](viptv-design-system/components.md#6-cards-and-tiles) and [copy.md](viptv-design-system/copy.md) (proposed): pressing the card of a finished episode continues with the next one, downloaded copy included, with the card pending meanwhile. Details opens on the finished episode when there is no next one, and says **Couldn't find the next episode.** when the server couldn't tell. Refs [app#1894](https://github.com/viptv-org/app/issues/1894).

## 2026-12-23 — The AirPlay button and the system bars in the iPhone and iPad player

[PLAY-CAST-001 § AirPlay](specs/behavior/cast-to-tv.md#airplay-iphone-and-ipad) and [components.md § Player controls](viptv-design-system/components.md#10-player-controls) (proposed): the system AirPlay button sits at the end of the header, shows once iOS finds a receiver and stays while a TV plays. The status bar and Home indicator hide while the player is open, which has no Fullscreen button. Refs [app#1675](https://github.com/viptv-org/app/issues/1675).

## 2026-12-23 — Subtitles and the phone's player while AirPlay plays on a TV

[PLAY-CAST-001 § Direct AirPlay](specs/behavior/cast-to-tv.md#direct-airplay), [components.md § Player controls](viptv-design-system/components.md#10-player-controls), [copy.md § Casting](viptv-design-system/copy.md) and [PLAY-TRACKS-001 § Track rows](specs/behavior/player-audio-subtitles-panel.md#track-rows) (proposed): the TV draws the subtitles inside the file and the phone draws none; the phone says **Playing on [device]** instead of showing a black picture; provider subtitles, which can't reach the TV, say so next to the label and in the track panel. Next, Previous, autoplay and the background keep the TV. Refs [app#1871](https://github.com/viptv-org/app/issues/1871).

## 2026-12-22 — Title logos are always readable

[components.md § Cards and tiles](viptv-design-system/components.md#6-cards-and-tiles): title logo art too dark to read on `bg` is drawn in `text.primary` when it is one colour, and becomes the text title when it has several colours and the dark part carries the name. Every other logo is drawn exactly as supplied. Refs [app#1830](https://github.com/viptv-org/app/issues/1830).

## 2026-12-22 — Watch on TV says why pairing failed and finds a TV that moved

[components.md § TV remote](viptv-design-system/components.md#11-tv-remote-phone-watch-on-tv--android-phone-and-tablet), [copy.md § Watch on TV](viptv-design-system/copy.md) and [CORE-003](docs/architecture/SHARED_CORE.md): a refused pairing reads "Can't pair with [TV name]" with the reason and what to do on the TV, and the PIN page claims a PIN only once the TV shows one. **Forget** removes the TV at once and ends the pairing in the background. A paired TV that doesn't answer is looked for once, and its pairing moves to the new address when the pinned certificate answers there. Refs [app#1212](https://github.com/viptv-org/app/issues/1212), [app#1211](https://github.com/viptv-org/app/issues/1211).

## 2026-12-22 — Delivery in the ranking order, startup retries, one licence list, focus size

- [Best match § Order](specs/behavior/source-best-match.md#order-each-key-breaks-ties-of-the-previous-one): the list is the shipped order. Delivery is key 8, above provider affinity and release type, because it decides whether and how fast a row starts. Two hard filters were missing: debrid rows marked as not cached, and torrents on an account without a playback gateway. Scenario 32 follows [design#142](https://github.com/viptv-org/design/issues/142): the affinity provider's BluRay remux ranks above another add-on’s WEB-DL when both are delivered the same way.
- [Best match § Series memory](specs/behavior/source-best-match.md#series-memory) (proposed): kept on the device per profile and series, bounded, cleared by signing out or removing the profile. Refs [app#1816](https://github.com/viptv-org/app/issues/1816).
- [STARTUP-RECOVERY-001](specs/behavior/startup-recovery.md) and [copy.md § Startup screen](viptv-design-system/copy.md#startup-screen): an unreachable server keeps the startup screen, with the reason, **Try again** and **Change connection**; only the browser uses its sign-in form. Every client with a startup screen keeps retrying by itself. Refs [app#1814](https://github.com/viptv-org/app/issues/1814).
- [Settings § Open-source licences](specs/behavior/account-and-profile-settings.md#open-source-licences) (proposed): one entry with that name on every platform, each row opening its full text, TV included; desktop lists its mpv and FFmpeg.
- [CmpTv2](viptv-design-system/reference/components/CmpTv2.webp), [components.md § Cards and tiles](viptv-design-system/components.md#6-cards-and-tiles) and [decisions.md](viptv-design-system/decisions.md): focused profile and avatar tiles keep their size; only an image card lifts.

## 2026-12-22 — Subtitles without a box always have a black outline

[PLAY-TRACKS-001 § Caption look](specs/behavior/player-audio-subtitles-panel.md#caption-look), [components.md § Player](viptv-design-system/components.md) and [copy.md](viptv-design-system/copy.md): Background **None** is text with an even black outline, 5 % of the text size on each side, on every platform; **Box** is a box and no outline. The TV Settings page offers **None** and **Box** only, and the Settings previews draw what the player draws. Refs [app#1754](https://github.com/viptv-org/app/issues/1754).

## 2026-12-22 — Sources and downloads the profile can follow

[Best match § Can be followed](specs/behavior/source-best-match.md#can-be-followed), [Downloads § Language check](specs/behavior/downloads.md#language-check) and [copy.md § Downloads](viptv-design-system/copy.md#downloads): a source known to have neither audio nor subtitles the profile understands ranks after every other one, also when its release group is remembered. A saved file is checked the same way: one chosen by Best match is replaced by the next source while it stays playable, and a file that stays shows **No [English] subtitles**. A picked source and earlier downloads are never replaced. Anything unnamed is unknown and passes. Refs [app#1755](https://github.com/viptv-org/app/issues/1755).

## 2026-12-22 — A clip served instead of the title

[SRC-STAND-IN-001](specs/behavior/stand-in-clip.md), [copy.md § Errors](viptv-design-system/copy.md#errors), [components.md § Player controls](viptv-design-system/components.md#10-player-controls), [Best match § Fallback](specs/behavior/source-best-match.md#fallback) and [Downloads § Failure](specs/behavior/downloads.md#failure): a "torrent is being prepared" clip never counts as the title. An automatic start moves on to the next source; a picked source shows **This source isn't ready yet** with **Try again** and **Choose another source**, at the viewer's own position. Refs [app#1756](https://github.com/viptv-org/app/issues/1756).

## 2026-12-21 — Desktop in-app updates

[AND-APP-UPDATE-001 § Desktop](specs/behavior/app-updates.md#desktop) and [copy.md](viptv-design-system/copy.md): the desktop app checks `<server origin>/updates/desktop/<os>-<arch>/update.json`, offers the update with the same prompt and About row, and installs with no permission step. The Updating screen's body, restart line and failure line follow the install (Linux user install, `.deb`, Windows MSI, macOS app), a Linux build that doesn't start is rolled back with its own notice, and **Update required** opens the updater on desktop. Refs [app#1579](https://github.com/viptv-org/app/issues/1579).

## 2026-12-21 — A title is watched at 90 %

[Downloads § Watched downloads expire](specs/behavior/downloads.md#watched-downloads-expire) and [Roku § Server-owned queue](specs/behavior/roku-ux-contract.md#server-owned-queue-and-next-episode-eligibility): a title counts as watched at 90 % of a known duration, when playback ends, or when it reaches its marked credits. The server, the engine and every client share this one rule, so stopping in the end credits of an episode marks it watched on every surface. Refs [app#1635](https://github.com/viptv-org/app/issues/1635).

## 2026-12-21 — Silver default accent, Purple option, focus lift, Display on every platform

[tokens.json](viptv-design-system/tokens/tokens.json), [README.md](viptv-design-system/README.md), [components.md](viptv-design-system/components.md), [copy.md § Settings](viptv-design-system/copy.md#settings) and [ACCT-SPLIT-001 § Display](specs/behavior/account-and-profile-settings.md#display): the default accent is Silver `#D4D4D8`; the choices are Silver, Amber, Coral, Mint, Periwinkle and Purple `#C8A0FF`, each at least 8.5:1 on `bg`. Focus rings stay white; the Live guide selection ring (TV rows and blocks, the phone chosen row) follows the accent at 2.5; and a focused image card lifts with a shadow and a 1.03 scale. **Display › Accent colour** is on every platform and applies in the same frame. The player timeline's track and buffered range are darker so the played part stays distinct with every accent. Refs [app#1628](https://github.com/viptv-org/app/issues/1628).

## 2026-12-19 — TV Details always shows its text title and names its hero actions

[TV-DETAILS-001](specs/behavior/tv-details.md), [components.md § Cards and tiles](viptv-design-system/components.md#6-cards-and-tiles) and [copy.md § Details](viptv-design-system/copy.md#details): the TV Details hero keeps the title logo as decoration and always draws the title as text under it; a pinned Episodes or More Like This row repeats the page title in the shared section header, with pinned More Like This at least the viewport minus 96; and Save and Restart always show **Add to My List** / **Remove from My List** (pending **Saving…**) and **Play from the beginning** beside their icons, with focus changing only colours. Refs [app#1574](https://github.com/viptv-org/app/issues/1574).

## 2026-12-19 — TV top bar at large text and TV names read in full

[components.md § Navigation](viptv-design-system/components.md): on TV at large text the wordmark hides once it no longer clears the tab row; the row starts at the 96 gutter, ends 16 before the avatar and scrolls horizontally only if it still overflows, and 1× and 1.3× text are unchanged. [components.md § Cards and tiles](viptv-design-system/components.md): a single-line name that does not fit scrolls while its element is focused so it is never left as an ellipsis, stays still under reduced motion, and a non-focusable surface such as the channel banner scrolls while shown. Refs [app#1584](https://github.com/viptv-org/app/issues/1584), [app#1572](https://github.com/viptv-org/app/issues/1572).

## 2026-12-15 — TV Live channel column scales with TV type

[components.md § Live guide](viptv-design-system/components.md): on TV the Live channel column is 276 wide at web type and grows with the TV name type (16/13 × the TV text size, about 340 at 1×), so full channel names fit; row height stays 60. Refs [app#1531](https://github.com/viptv-org/app/issues/1531).

## 2026-12-15 — Allow new accounts and unsupported passkey copy

[ACCT-SEC-001](specs/behavior/account-and-profile-settings.md#allow-new-accounts) and [copy.md § Settings](viptv-design-system/copy.md#settings): the server owner's **Allow new accounts** switch in **Account & security › Server** reads "Anyone who can reach this server can create an account." when on and "Nobody can create a new account on this server." when off; it flips in the same frame and reverts on failure, and TV shows it read-only. A passkey route answering `404` reads "This server doesn't support passkeys yet." Refs [app#1515](https://github.com/viptv-org/app/issues/1515), [app#1501](https://github.com/viptv-org/app/issues/1501).

## 2026-12-15 — Proposed: Consent and status for add-ons that receive watch activity

[TRACK-CONSENT-001](specs/behavior/tracking-addon-consent.md) defines tracking
add-ons (`player`/`library` resources): install and upgrade consent with an
unchecked required checkbox and disabled **Install**/**Allow again**, per-profile
consent and immediate revocation without uninstalling other capabilities, the
**Receives your watch activity** status badge/label in the add-on list and
details, kids profiles that never send events and show **Off for kids profiles**,
and the Simkl native-overlap warning that keeps tracking dispatch off until an
explicit opt-in. Phone, tablet, desktop, web and TV controls, exact copy in
[copy.md](viptv-design-system/copy.md#watch-activity-tracking-add-ons-track-consent-001)
and component rules in [components.md](viptv-design-system/components.md) are
updated. Blocks [backend#418](https://github.com/viptv-org/backend/issues/418),
[backend#419](https://github.com/viptv-org/backend/issues/419) and
[app#1438](https://github.com/viptv-org/app/issues/1438). Refs
[design#272](https://github.com/viptv-org/design/issues/272).

## 2026-12-15 — Picture-in-picture Next replaces Forward on 3-action devices

[PLAY-NEXT-AUTOPLAY-001 § Picture-in-picture](specs/behavior/next-episode-autoplay.md#picture-in-picture): on a device that allows 3 picture-in-picture actions, **Next episode** takes Forward 10 seconds' place while up next is open; Forward returns when up next is dismissed, the viewer seeks back before the credits, or the next episode starts. Devices that allow 4 keep all four actions. Scenario PLAY-NEXT-AUTOPLAY-19. Refs [app#1506](https://github.com/viptv-org/app/issues/1506).

## 2026-12-15 — Minute-aware account lockout copy

[ACCT-SEC-001](specs/behavior/account-and-profile-settings.md#account-lockout-copy) and [copy.md § Sign-in and entry](viptv-design-system/copy.md#sign-in-and-entry): every `429` from the shared account lockout bucket reads **"Too many attempts. Wait 1 minute and try again."** for `Retry-After` up to 60 s, or **"Too many attempts. Wait [n] minutes and try again."** with `n = ceil(Retry-After / 60)` (minimum 1), on password sign-in, device sign-in, password step-up, the sign-in TOTP code step and the step-up TOTP factor; change password uses the same minute-aware line. Refs [backend#506](https://github.com/viptv-org/backend/issues/506).

## 2026-12-15 — Proposed: Account and profile setup on every device

[SETUP-001](specs/behavior/account-setup.md) gives every device one guided flow:
**Create account** → **Save your recovery code** → **Name your profile** →
**Choose an avatar** → Home. The two profile steps also run for **Add a
profile**, for local first run, and whenever `/auth/me` says
`profile_setup_required`. TV creates accounts with the phone (QR) or the remote.
The avatar picker gains one title, a counted header, D-pad, arrow-key and Tab
rules, a fit rule for short screens, one deterministic default avatar and no
third-party images. Copy in [copy.md](viptv-design-system/copy.md) §Account
setup. Refs [app#1490](https://github.com/viptv-org/app/issues/1490).

## 2026-12-15 — Next episode in picture-in-picture

[PLAY-NEXT-AUTOPLAY-001 § Picture-in-picture](specs/behavior/next-episode-autoplay.md#picture-in-picture): the Android picture-in-picture window follows the full-screen autoplay rules without drawing the panel. With **Autoplay next episode** on, the next episode starts after the same 3-second countdown and keeps playing in the window; with it off nothing plays; at the still-watching cap nothing plays and the prompt shows on expanding. Pausing, including from the window, cancels the countdown. The window adds a **Next episode** action when the device allows another action ([copy.md](viptv-design-system/copy.md)). Refs [app#1491](https://github.com/viptv-org/app/issues/1491).

## 2026-12-15 — Household PIN step on Account & security

[ACCT-SEC-001](specs/behavior/account-and-profile-settings.md#page) and [copy.md](viptv-design-system/copy.md): a `parent_required` refusal on **Account & security** opens the household PIN step titled **Change your display name**, **Change your username** or **Make a new recovery code**, over "Enter the household PIN to change this account.", and retries the write. Refs [app#1450](https://github.com/viptv-org/app/issues/1450).

## 2026-12-15 — Two-factor copy for the remaining failures

[ACCT-SEC-001](specs/behavior/account-and-profile-settings.md#two-factor-setup) and [copy.md § Two-factor code and passkeys](viptv-design-system/copy.md#two-factor-code-and-passkeys-acct-sec-001-proposed): setup answering `409 totp_already_enabled` returns to the page with **"Two-factor authentication is already on."**; any other setup or verify failure reads **"Could not set up two-factor authentication. Try again."**; a sign-in code step that fails for another reason reads **"Could not check your code. Try again."** and keeps the step. Refs [app#1451](https://github.com/viptv-org/app/issues/1451).

## 2026-12-15 — Light countdown ring

[PLAY-NEXT-AUTOPLAY-001 § Countdown](specs/behavior/next-episode-autoplay.md#countdown): the countdown ring takes the label colour of the primary action. It stays dark ink while that action has focus, and draws in `color.text.primary` from the new `assets/player/countdown/ring-light-*` frames and atlas while focus sits on **Keep watching credits**. Refs [tv-web#217](https://github.com/viptv-org/tv-web/issues/217).

## 2026-12-15 — TV add-on actions: Move up and Move down

[copy.md § Dialogs](viptv-design-system/copy.md#dialogs): the tv-web add-on actions drawer reads **Enable for this profile** / **Disable for this profile**, **Move up** (not on the first add-on), **Move down** (not on the last) and **Remove add-on**. Move and Remove appear only to a session that can manage add-ons. A failed move restores the previous order and shows **Couldn’t save the add-on order.**, or the server's refusal line. Proposed in [tv-web#216](https://github.com/viptv-org/tv-web/pull/216) on `PUT /api/addons/order` ([backend#479](https://github.com/viptv-org/backend/pull/479)). Refs [design#313](https://github.com/viptv-org/design/issues/313).

## 2026-12-15 — Downloads: details sheet, source choice and download mode

[DOWNLOADS-001](specs/behavior/downloads.md) and [copy.md § Downloads](viptv-design-system/copy.md#downloads)
record the shipped UI at app `d217c817` ([app#1196](https://github.com/viptv-org/app/pull/1196)): the
**Download details** sheet (source text verbatim, facts, audio/subtitle tracks and a
pinned **Play** / **Change source** / **Keep** / **Delete** footer), **Choose source…**
and **Change source** with the series **Download more from this release?** follow-up,
the download-mode source list headed **Choose a source to download** with disabled rows
and blocked reasons, the pinned **DOWNLOADED** group with its **Downloaded** badge and
`On this device · [size]` line, the completed-row source line
`[provider] · [quality] · [size]`, and the **Download subtitles** setting
(on by default). The source drawer carries the download-mode and downloaded-row rules
([SRC-DRAWER-001](specs/behavior/source-drawer.md#download-mode-and-downloaded-sources)).
Refs [design#243](https://github.com/viptv-org/design/issues/243).

## 2026-12-15 — Best-match grace, cap and Details preview start

[SRC-BEST-MATCH-001](specs/behavior/source-best-match.md#start): Best match now
waits a **1.5 s grace** after the first full match and starts the best full
match so far at its end, or otherwise starts the best eligible row at the
**5 s start cap** after the first eligible row, or when discovery ends. The
early instant start uses the same 1.5 s mark from the first eligible row, and
Play from Details seeds from the [Details
preview](specs/behavior/source-best-match.md#details-preview-seed), reusing its
rows and clocks so a settled preview starts at once without a second discovery.
Implemented in app `e8483653`
([app#1350](https://github.com/viptv-org/app/pull/1350)); refs
[design#269](https://github.com/viptv-org/design/issues/269).

## 2026-12-15 — Calendar month bar

[FILTER-CHIP-001](viptv-design-system/components.md) and [copy.md § Calendar](viptv-design-system/copy.md#calendar): the Calendar moves by month with **‹ [Month Year] ›** and **Today**. The arrows are named **Previous month** and **Next month** for assistive technology and are disabled in place at the ±12-month ends. On phone the month bar is pinned, and the filters and day strip collapse as the list scrolls. With the desktop/web month grid, the arrows sit in the grid header. Refs [design#302](https://github.com/viptv-org/design/issues/302), [app#1457](https://github.com/viptv-org/app/issues/1457).

## 2026-12-15 — Web boot page notices

[Web boot page](viptv-design-system/copy.md#web-boot-page): a browser that can't run the app reads **VIPTV needs a newer browser. On iPhone or iPad, update to iOS 18.2 or later. On other devices, use the latest Chrome, Edge, Firefox or Safari.** in place of the bundle, and a WebAssembly crash or lost WebGL context after the first frame shows **VIPTV stopped responding.** with **Reload**. Refs [app#1471](https://github.com/viptv-org/app/pull/1471), [app#1412](https://github.com/viptv-org/app/pull/1412).

## 2026-12-15 — Account & security

Proposed ([ACCT-SEC-001](specs/behavior/account-and-profile-settings.md#account--security-acct-sec-001)):
**Account & security** replaces the read-only identity page and the
**Password** row. It edits the display name and username, changes the
password, makes a new recovery code shown once, sets up authenticator-app
two-factor authentication, manages passkeys on the web and turns on
passkey-only sign-in once a passkey and a recovery code exist. Sensitive
changes ask **Confirm it's you** within a 5-minute window. Sign-in gains the
code step and, on web, **Sign in with a passkey**; recovery turns 2FA off and
removes passkeys. TV shows the values read-only. Refs
[design#290](https://github.com/viptv-org/design/issues/290).

## 2026-12-15 — Every account manages itself; the owner administers the server

Proposed ([ACCT-SPLIT-001 Roles](specs/behavior/account-and-profile-settings.md#roles)):
members and the server owner alike set their own Household PIN, sign out their
own devices, manage their own add-ons, source integrations and matches, and
register their own playback gateways. `owner` keeps server administration and a
new **Share with all server accounts** switch on its own gateways
([Sharing](specs/behavior/account-and-profile-settings.md#sharing-with-all-server-accounts)).
`capabilities.manage_own_account` joins `manage_integrations`; only a locked
kids profile is restricted. [ACCOUNT-INTEGRATIONS-01](specs/behavior/integration-permissions.md)
is accepted and [LIVE-EMPTY-001](specs/behavior/live-empty-state.md) gives a
member the setup actions. Owner request; refs
[design#287](https://github.com/viptv-org/design/issues/287), backend#459,
app#1440.

## 2026-12-15 — Downloads moves into the Profile menu

[DOWNLOADS-001](specs/behavior/downloads.md#profile-menu): the phone bottom
bar and the tablet and desktop rails lose their **Downloads** item. The
avatar opens the Profile menu on phone, tablet, desktop and web, and the menu
lists **Downloads** above **Switch profile** and **Settings** where the
platform has downloads. My List, the offline banner and the offline cold
start still open Downloads. Refs
[design#292](https://github.com/viptv-org/design/issues/292).

## 2026-12-15 — Settings: About & Help moves to the bottom

Proposed ([ACCT-SPLIT-001](specs/behavior/account-and-profile-settings.md#the-five-groups)):
Settings groups read Profile, Playback, Account, This device, About & Help on
every platform, tv-web included. About and Help are always the last rows; Sign
out and Delete account close the Account group and are never pinned. A group
with no rows has no label, so web, desktop and iOS show no This device group.
Refs [design#291](https://github.com/viptv-org/design/issues/291).

## 2026-12-15 — Source picker opens over the player

[SRC-DRAWER-001](specs/behavior/source-drawer.md#in-the-player): **Streams**
and **Choose another source** in the player open the source picker over the
player on phone, tablet, desktop, web and TV, for VOD and Live. Playback
keeps going behind the scrim; Escape, Back, × and the scrim return to it
untouched; the playing row reads **Playing** and closes the picker; another
row replaces the stream in place under the DESK-PLAYBACK-2026-10-03
retirement rule, and a failed replacement keeps the player open on its
failure page. The Cast controller's **Streams** opens the same picker over
the controller and always casts the pick (PLAY-CAST-001). Refs
[design#288](https://github.com/viptv-org/design/issues/288).

## 2026-12-15 — TV Live takes the web/desktop layout

[LIVE-TV-001](specs/behavior/live-native-tv.md#tv-grid-guide): the TV Live
page is the browser Live page at TV scale: **Search channels**, one row with
**Group**, **Favourites** and **Organize**, the selected-channel panel with
**Watch**, **Favourite channel** and **Full guide**, and the grid with a
**Channel** header and about 2.5 h across. The top text panel and the
category chip strip are gone; Back and Up land on **Group** where they landed
on the selected chip. Owner request; refs
[design#285](https://github.com/viptv-org/design/issues/285).

## 2026-12-13 — TV Live guide: Back climbs one level

[LIVE-TV-001](specs/behavior/live-native-tv.md#tv-grid-guide): Back in the
grid scrolls to the first row and focuses the selected chip, then the Live
tab, then the navigation's own Back. Down from the Live tab lands on the
chip, and the grid runs to the screen's bottom edge. The general TV rule is
in `components.md` §7. Owner request; refs
[design#283](https://github.com/viptv-org/design/issues/283).

## 2026-12-10 — Native TV live guide and surfing

Accepted ([LIVE-TV-001](specs/behavior/live-native-tv.md)): channel numbers,
a TV time-grid guide and a phone grid guide where no gap is ever empty (a
channel or gap without a programme is one **● Live · [detail]** block), a
channel banner on every channel change, surfing, number entry and last
channel. Guides for the visible rows come from one batched request.

## 2026-12-10 — Next-episode countdown lasts 3 s

[PLAY-NEXT-AUTOPLAY-001](specs/behavior/next-episode-autoplay.md#countdown):
the end panel's countdown, at the credits or at the end, lasts 3 s on every
platform from one shared duration: **Next episode in 3**, **2**, **1**, then
the next episode plays. The setting reads **Plays the next episode after a
3-second countdown. Applies to this device.** Cancelling is unchanged. Owner
request; refs [app#1363](https://github.com/viptv-org/app/issues/1363).

## 2026-12-07 — Paired sessions act like a sign-in

A device signed in by pairing or an auth code has its account's permissions,
the same as a password sign-in: the account rows, add-ons, Xtream connections,
devices, household PIN and pairing approval all follow the account's role. The
"Manage this from a signed-in phone, computer or the web dashboard." lines are
gone; TV rows the TV does not implement are absent. A gated settings page shows
its error or its read-only note, never both
([account settings](specs/behavior/account-and-profile-settings.md)).

## 2026-12-07 — Cast without a registered App ID

Proposed: with no Cast App ID, Android and the web app cast to Google's Default
Media Receiver. The phone supplies H.264/AAC facts, keeps the lease alive and
writes progress itself, and the TV shows Google's player instead of the VIPTV
receiver UI ([PLAY-CAST-001](specs/behavior/cast-to-tv.md#no-app-id-the-default-media-receiver)).

## 2026-12-06 — Cast to a TV

Proposed: Google Cast from Android phone, tablet and the web app in Chrome to
Chromecast, Google TV and Cast-enabled TVs through a VIPTV web receiver served
by the backend, live TV first, then movies and episodes. The receiver reports
its decoders, every cast plays a gateway HLS/MP4 URL (copy, remux, audio or
video transcode as the receiver needs, text subtitles as WebVTT) and renews its
own lease with a cast token. The phone gets the Cast button, a mini controller
and an expanded controller with channel up/down for live. AirPlay from iPhone
and iPad follows; VIPTV-to-VIPTV casting to TVs running the app comes later
([PLAY-CAST-001](specs/behavior/cast-to-tv.md), components §15).

## 2026-12-05 — Autoplay at the credits and an early instant best match

The next-episode countdown starts when the end panel opens, at the credits or
at the end. Moving focus no longer cancels it; Keep watching credits, Back,
play/pause and a pointer press do. The TV footnote is gone. Next and the
countdown start the next episode on the player's opening screen, or open the
picker on **Always ask** without a remembered source. Preparation keeps a
partial or instant match and stops waiting for a provider after 30 s. Best
match starts the best instant row not above the Preferred quality 2.5 s after
discovery began instead of waiting for the slowest provider
([PLAY-NEXT-AUTOPLAY-001](specs/behavior/next-episode-autoplay.md),
[SRC-BEST-MATCH-001](specs/behavior/source-best-match.md#start),
[app#1260](https://github.com/viptv-org/app/issues/1260)).

## 2026-12-04 — Close an idle player

A player paused, buffering, starting or failed with no input for 30 minutes
saves its position once, closes and lands on Home with the notice **Closed
after 30 minutes paused**, or **Closed after 30 minutes without activity** when
it was buffering, starting or failed. A device that slept past the 30 minutes closes the
player as it returns. Input is the same as for "Are you still watching?"
([PLAY-IDLE-CLOSE-001](specs/behavior/idle-player-close.md), [app#1258](https://github.com/viptv-org/app/issues/1258)).

## 2026-12-03 — Let VIPTV reopen after updates on TV

The first app update on Android TV 10 and newer without "Display over other
apps" adds one step to the Updating screen: **Let VIPTV reopen after updates**
with **Open settings** · **Skip**. Either choice continues the install and the
step never shows again; a TV that allows it reopens by itself after each
update ([AND-APP-UPDATE-001](specs/behavior/app-updates.md), [app#1249](https://github.com/viptv-org/app/issues/1249)).

## 2026-12-03 — Ask before downloading an app update

An Android update check fetches only the feed. The prompt reads **Update
available** with the download size and **Update** · **Later**; nothing downloads
until **Update**, which shows the download's progress on the prompt (**Hide** ·
**Cancel**) and in About, then installs when it finishes. After the install
VIPTV reopens by itself on Android 9 and older; Android 10 and newer get a
**VIPTV updated** notification that opens it
([AND-APP-UPDATE-001](specs/behavior/app-updates.md), [app#1245](https://github.com/viptv-org/app/issues/1245)).

## 2026-12-02 — Update check on returning to the app

Android checks for an app update on launch and on every return to the app once
10 minutes have passed since the last check, never while the player is open.
While the app stays open outside the player it checks every hour; other
automatic checks keep the hourly limit, and the TV Build panel says when
VIPTV checks ([AND-APP-UPDATE-001](specs/behavior/app-updates.md)).

## 2026-12-02 — Settings values show in full

A [dropdown chip](viptv-design-system/components.md#2-chips-and-segmented-controls)
no longer caps at 280 or ellipsizes: it wraps in a column and stays on one line
at full width in a scrolling filter strip. A settings row value wraps
end-aligned instead of being cut ([settings rows](viptv-design-system/components.md#5-selection-and-settings-rows), [app#1234](https://github.com/viptv-org/app/issues/1234)).

## 2026-11-23 — Downloads for offline playback

[DOWNLOADS-001](specs/behavior/downloads.md) downloads an episode, a season,
the next 3/5/10 episodes, a series or a movie on Android (desktop when cheap),
plays it with no network, and syncs offline progress later. A Downloads page,
tab and Settings › Downloads (Wi‑Fi only, quality, a 50 GB storage limit that
deletes watched then least recently played downloads, watched downloads that
expire after 1 day unless kept, smart downloads) follow the umbrella
[app#1185](https://github.com/viptv-org/app/issues/1185).

## 2026-11-17 — Credits and outros skip to the scene after them

The owner asked for outro skipping. An outro is a `credits` segment, and the
row reads **Skip credits and outros automatically**. With it on, credits that
end more than 10 s before the media's end skip to the scene after them; credits
at the very end still hand over to Up next, and a `mixed` intro or ending
(story over it) only shows its Skip prompt
([PLAY-AUTO-SKIP-001](specs/behavior/auto-skip-segments.md)). Profiles saved
before the `skip_credits` preference read with both skips on. Refs
[core#83](https://github.com/viptv-org/core/issues/83).

## 2026-11-17 — Intros, recaps and credits skip themselves

[PLAY-AUTO-SKIP-001](specs/behavior/auto-skip-segments.md) skips a marked
intro, recap or credits segment when playback runs into it, plays it when the
viewer seeks or resumes into it, and shows **Skipped intro** · **Undo** after a
skip. Settings › Playback gains **Skip credits automatically**, and both skip
settings default on. Refs [app#1150](https://github.com/viptv-org/app/issues/1150).

## 2026-11-17 — Opening screen fills left to right, before the first frame only

The owner ([app#1151](https://github.com/viptv-org/app/issues/1151)): "When I
said I wanted it filled in I wanted it to basically show the text or the landing
image art of the content and have that get filled in from left to right." and
"once the video has actually started to show and render, we could simply show a
normal buffering icon in the UI." [components.md §9](viptv-design-system/components.md#9-feedback):
the player opening screen's title art, over the dimmed landing image on D and T,
fills left to right from muted to full strength, with no shimmer; it shows only
before a playback's first frame. Afterwards buffering is the buffering ring over
the last frame with the controls usable, and seeking is never blocked (the latest
target wins). [SRC-TORRENT-GATEWAY-001](specs/behavior/torrent-gateway-sources.md),
[TV-034](docs/platforms/TV_POLISH.md), copy.md and decisions.md §Settled 15
follow; the gateway spec gains the fill-direction and post-first-frame
acceptance scenarios. Refs [design#237](https://github.com/viptv-org/design/issues/237).

## 2026-11-17 — Filler and Mixed labels on episodes

[EPISODE-FILLER-001](specs/behavior/episode-filler-labels.md): every episode
list marks AnimeFillerList's filler episodes **Filler** and mixed canon/filler
episodes **Mixed** with a quiet tag on the still; nothing is skipped. Settings ›
About credits **Filler data: AnimeFillerList.** Refs
[app#1149](https://github.com/viptv-org/app/issues/1149).

## 2026-11-17 — Signs & Songs on dubs

[PLAY-SUBTITLE-MODE-001](specs/behavior/subtitle-mode.md#decision): in
**Foreign audio only**, audio in the preferred language (a dub) starts the
file's signs-only track in the subtitle language, else stays off; foreign audio
keeps full dialogue, and the choice re-runs on audio switches until a manual
pick. The option's dialog row notes **Signs & songs on dubs**. Owner request;
refs [app#1148](https://github.com/viptv-org/app/issues/1148).

## 2026-11-17 — Audio rows read name over language and layout

[PLAY-TRACKS-001](specs/behavior/player-audio-subtitles-panel.md#panel) gives an
audio row the track's name (or language) as its primary line and the language
and channel layout (**Stereo**, **5.1**) as its secondary line, so a row no
longer repeats the language as a raw code. Refs
[app#1144](https://github.com/viptv-org/app/issues/1144).

## 2026-11-17 — Embedded subtitle names and full-dialogue auto-selection

[PLAY-TRACKS-001](specs/behavior/player-audio-subtitles-panel.md#panel) gives an
embedded subtitle track its own name as the primary line and its language as
the secondary line, so **Signs & Songs** and **Full Subtitles** read apart.
[PLAY-SUBTITLE-MODE-001](specs/behavior/subtitle-mode.md#decision) defines a
signs-only track (forced, or named signs/songs/forced) and has auto-selection
prefer a full-dialogue track in the subtitle language on every mode that shows
subtitles. Refs [app#1140](https://github.com/viptv-org/app/issues/1140).

## 2026-11-12 — Exact saved-time copy for shared TV

[TV-RESUME-135](docs/platforms/TV_PRESENTATION_REFINEMENT.md#tv-resume-135--authoritative-saved-time)
records the owner-requested Resume at clock and removal of remaining-time text.
It preserves episode context, progress, playback intent and existing loading
presentation. Implementation and physical-device qualification are separate.

## 2026-11-12 — TV-web branding follows its content layout

[TV-PRESENTATION-133](docs/platforms/TV_PRESENTATION_REFINEMENT.md#tv-presentation-133--coherent-branding-and-preview-composition)
records the owner's new preview composition and fixes the specified layout
boundaries: movie and series compact branding, coherent Home shelf motion and
no title fallback while a known logo is pending. Poster previews regain proxy
blur; single-image content grows inside its bounded sharp right viewport.
The existing skeleton/shimmer, input, source and focus contracts remain intact.
This scoped amendment supersedes only the named parts of TV-PRESENTATION-114.
Refs [tv-web #133](https://github.com/viptv-org/tv-web/issues/133).

## 2026-11-07 — Live's channel search gets its words and its place

[copy.md §Empty states](viptv-design-system/copy.md#empty-states) already gave
Live's empty search result, but nothing recorded the field itself
([app#1050](https://github.com/viptv-org/app/issues/1050)).
[copy.md §Live](viptv-design-system/copy.md#live) now carries the placeholder
**Search channels** as its accessible name, **Clear search** as the action that
empties it and keeps the chosen source and group, and that a term matching
nothing draws **No channels match your search.** with that action while the chip
row stays. [components.md §2](viptv-design-system/components.md#2-chips-and-segmented-controls)
records the field's place — above the chip row at the page gutter, capped at 460
wide off phone, and on T the first stop of the chip row so Left from **Group:
All** reaches it — and the states table gains Live's empty-search row.

Refs [design#215](https://github.com/viptv-org/design/issues/215),
[app#1050](https://github.com/viptv-org/app/issues/1050).

## 2026-11-07 — A card's LIVE tag is dropped where the glass badge is drawn

The TV preview said LIVE twice: the one glass badge above the channel line, then
the add-on's own **LIVE** tag in the tag row beside **1080p**
([app#1074](https://github.com/viptv-org/app/pull/1074)). §3's LIVE entry now
records the rule beside the badge: a card's own **LIVE** tag is dropped wherever
the glass badge is drawn, so a surface never says it twice, and the row keeps
every other tag. No copy is added — the tag is the add-on's word.

Refs [design#209](https://github.com/viptv-org/design/issues/209),
[app#1055](https://github.com/viptv-org/app/issues/1055).

## 2026-11-07 — The Live empty state's scrim stops join §14

[app#1056](https://github.com/viptv-org/app/issues/1056) found the Live empty
state's three scrims living in `features/live/LiveEmptyArtwork.kt`, outside
`Scrim`, so §14's rule that a surface reads its stops from `theme/Scrims.kt` did
not hold for them and `TextOverArtworkContrastTest` never measured that copy.
[§14](viptv-design-system/components.md#14-text-over-artwork)'s stops table gains
**Live empty state, wide** (92, 60 at 45 %, 18), **Live empty state, tall crop**
(clear, 35 at 40 %, 90) and **Live empty state, phone band** (clear, 30 at 45 %,
86 at 80 %, ground), and its test sentence now lists the empty state. The crops,
placement and credit stay
[LIVE-EMPTY-001](specs/behavior/live-empty-state.md#artwork)'s, which now points
at §14 for the stops. The app PR measures the empty state at 5.84:1 on desktop
and 5.93:1 on TV over a flat white frame, so no stop changes.

Refs [design#212](https://github.com/viptv-org/design/issues/212),
[app#1056](https://github.com/viptv-org/app/issues/1056).

## 2026-11-07 — The Calendar draws the page state block

[components.md §13](viptv-design-system/components.md#13-empty-loading-and-error-states)'s
page state block listed Home, Continue Watching, My List and the catalog page,
but the Calendar draws the same two page states — a week with nothing scheduled
and a calendar with no source — and drew them as its own left-aligned line and
button ([app#1054](https://github.com/viptv-org/app/issues/1054)). The section
now lists the Calendar: its copy.md sentence is the headline, it draws no help
line, and **Manage integrations** is the primary action. A single empty day in a
non-empty week stays an inline day line, not a page state.

Refs [design#210](https://github.com/viptv-org/design/issues/210),
[app#1054](https://github.com/viptv-org/app/issues/1054).

## 2026-11-07 — copy.md records the Calendar row's airing status

Every Calendar row carries its air time and whether it has aired, and the app
draws a status from them, but
[copy.md §Calendar](viptv-design-system/copy.md#calendar) recorded no word for
it: the only renders that showed one came from preview fixtures that set the
string by hand ([app#1063](https://github.com/viptv-org/app/issues/1063)). The
section now records **Airing status** — **Out now** once a release has aired,
otherwise its distance from the shared calendar clock (**in 45m**, **in 6h
40m**, **in 3d 2h**: the two largest non-zero units, seconds never shown, under
a minute **in 1m**, an all-day release counting from the start of its day) —
following the clock, so a row that reaches its air time turns into **Out now**
while it is on screen.

Refs [design#207](https://github.com/viptv-org/design/issues/207),
[app#1063](https://github.com/viptv-org/app/issues/1063).

## 2026-11-07 — One glass LIVE badge, and a saved favourite fills its star

[app#1055](https://github.com/viptv-org/app/issues/1055) found the LIVE badge
shipping as four solid blocks in two reds, none of them the glass badge
[§3](viptv-design-system/components.md#3-badges-and-indicators) asked for, and
its white label under 4.5:1 — 3.9:1 on the `#E8434F` the phone preview filled it
with, 3.1:1 on §3's own `#FF5A4E`. A solid fill cannot hold that label, and §3
never said what fill the glass badge had. The product owner chose the glass
badge on every layout, so §3 now records one badge with no solid form: `bg` at
0.72, a 6 px dot in `#FF5A4E`, the word **LIVE** in `text.primary` at 7.3:1 over
a flat white frame, its geometry, and that it is one component on every layout
including TV's card art and search results.

[§1](viptv-design-system/components.md#1-buttons) gains the favourite control:
the unsaved star is the outline in the control's own ink, the saved one the
filled star in `accent`, with the label naming the action.

[§14](viptv-design-system/components.md#14-text-over-artwork) changes with it: a
label on a component's own opaque fill keeps 4.5:1 against that fill instead of
being skipped, so `TextOverArtworkContrastTest` measures the badge too.

Refs [design#204](https://github.com/viptv-org/design/issues/204),
[app#1055](https://github.com/viptv-org/app/issues/1055).

## 2026-11-06 — Home's words, its hidden failed rows and the TV search idle page

Home was the only page whose copy lived nowhere but Kotlin, so no reviewer could
check the most-seen screen against the design. [copy.md](viptv-design-system/copy.md#home)
gains a **Home** section: the hero's **Featured** eyebrow and its **Featured · [N]
of [M]** form (desktop and web), the **Continue watching** eyebrow the hover
preview uses, the hero's **Play**, **More info** and save control (**My List** on
phone, **Add to My List** / **Remove from My List** as the icon-only accessible
name elsewhere, **Saving…** while a write runs), a row's **See all** link and
card, **See all [row], [N] titles**, the shelf arrows' **Next items** /
**Previous items**, the hover preview's three circles, and the full card menu
with the **Mark unwatched**, **In My List**, **Resume** / **Play** and **More
info** rows the §8 list omitted.
[components.md §8](viptv-design-system/components.md#8-overlays) now lists that
menu in the order it draws.

The **Copy decisions** row-failure rule followed a "Couldn't load this row" card
the app never draws: app#14 settles it as hide-and-retry, so a failed row leaves
no heading, gap or retry, the freshness lane and the next Home rebuild bring it
back, and a page whose rows all fail draws the §13 page state block. That is now
the rule in both files.

The TV Search page's no-query state had no geometry anywhere.
[components.md §13](viptv-design-system/components.md#13-empty-states-and-artwork)
records it: the **Recent** heading with **Clear** as a focus stop, 72 × scale
rows inside the page insets, **Trending searches** 32 × scale below, Down entering
the list from the field, Left returning to it, and Clear emptying the recent
terms only.

Refs [design#185](https://github.com/viptv-org/design/issues/185),
[app#14](https://github.com/viptv-org/app/issues/14),
[app#1038](https://github.com/viptv-org/app/issues/1038).

## 2026-11-07 — The phone Calendar's week range gets a line of its own

The phone Calendar's week row is wider than the screen at 320 and 390 dp, so
"reached by scrolling it" left the viewer unable to read the dates the week
covers ([app#1058](https://github.com/viptv-org/app/issues/1058)).
[§2 FILTER-CHIP-001](viptv-design-system/components.md#2-chips-and-segmented-controls)
now puts the range on a line of its own between the week actions and the
filters — 12 sp secondary, one line, at the gutter — with **Type: All · Shows:
Your shows** below it and the day rail after on P; tablet, desktop, web and TV
keep the label last in their single row.

Refs [design#198](https://github.com/viptv-org/design/issues/198),
[app#1058](https://github.com/viptv-org/app/issues/1058).

## 2026-11-07 — Live, Calendar and My List copy is in copy.md

[copy.md](viptv-design-system/copy.md) calls itself the exact strings used on the
screens, but the Live, Calendar and My List pages shipped copy it never recorded,
so those pages could not be copy-reviewed from the design system
([app#1048](https://github.com/viptv-org/app/issues/1048), the gap app#1009
closed for Details and the player). [§Live](viptv-design-system/copy.md#live)
gains the preview's **Watch**, **Full guide**, **Show preview** and **OK to
watch**, the channel rows' **Next: [programme] [time]**, and the
**No favourite channels from [source].** / **Loading favourite channels…**
lines; [§Calendar](viptv-design-system/copy.md#calendar) the **Type** and
**Shows** values, the three week actions with the week's range, the day strip,
the release row, **Your show**, **Find S3 E3** / **Find sources**, TV's **View
details** and **Data from Simkl**, and the fallback line; [§My
List](viptv-design-system/copy.md#my-list) the **History** · **Everything you've
played** row, and the Empty states table gives the My List row its **Browse
Home** action.

The three wordings the favourite control shipped with — **Favourite** /
**Favourited** on the tablet and desktop preview, **Favourite channel** /
**Remove favourite** on TV, **Favourite channel** / **Remove favourite channel**
as the phone rows' accessible name — become one, naming the action the way
**Add to My List** / **Remove from My List** do: **Favourite channel**,
**Remove favourite channel**, **Saving…**, **Retry** after a failed save. The
app follows in [app#1048](https://github.com/viptv-org/app/issues/1048).

Refs [design#195](https://github.com/viptv-org/design/issues/195),
[app#1048](https://github.com/viptv-org/app/issues/1048).

## 2026-11-07 — The phone Calendar's two rows are the spec

[app#249](https://github.com/viptv-org/app/issues/249) gave the phone Calendar's
week navigation its own row ([app#257](https://github.com/viptv-org/app/pull/257)),
so [§2 FILTER-CHIP-001](viptv-design-system/components.md#2-chips-and-segmented-controls)
records that exception: P keeps the week actions on a row above **Type: All ·
Shows: Your shows**, each row scrolling sideways on its own, with the week range
label ending the week row and reached by scrolling it and **Clear** staying with
the filters. Tablet, desktop, web and TV keep the one row, filters first.

Refs [design#187](https://github.com/viptv-org/design/issues/187),
[app#249](https://github.com/viptv-org/app/issues/249).

## 2026-11-07 — The Live preview's scrim stops join the text-over-artwork rule

[app#1042](https://github.com/viptv-org/app/issues/1042) measured the phone
Live preview's copy at **1.81:1** over a white frame: the feature drew its own
`Transparent → Black 0.8` gradient that only reached full strength at the card's
bottom edge, below the copy. [components.md §14](viptv-design-system/components.md#14-text-over-artwork)
gains the two Live preview stops the app now reads from `Scrim` — phone clear to
34 %, 90 at 52 %, 97; TV clear to 58 %, 90 at 82 %, 97 — says that the phone
card's number, title, bar and status line all sit inside the solid band and that
only "OK to watch" sits on the TV picture, and adds the Live previews to the
surfaces `TextOverArtworkContrastTest` renders. The rule also states that a
component's own opaque fill is not the artwork, so the LIVE badge's white label
is measured against its red and not against the frame.

Refs [design#189](https://github.com/viptv-org/design/issues/189),
[app#1042](https://github.com/viptv-org/app/issues/1042).

## 2026-11-07 — One metadata line on every detail hero

The Details entry added yesterday recorded a split the app then had: desktop
joined genres with a comma, wrote the rating as **IMDb 8.0** and dropped the
runtime, while phone, tablet, web and TV joined with ** / **, wrote **★ 8.0**
and kept the runtime. [app#1032](https://github.com/viptv-org/app/issues/1032)
built the line from the one shared builder on all five layouts, so the
[Details](viptv-design-system/copy.md#details) entry now records a single form —
kind on phone, tablet and desktop, year, runtime, genres joined ** / **, rating
**★ 8.0**, then the presentation badges — with no desktop exception.

Refs [design#183](https://github.com/viptv-org/design/issues/183),
[app#1032](https://github.com/viptv-org/app/issues/1032).

## 2026-11-07 — copy.md records the Details page and the player

The two surfaces a viewer spends the most time in had no entry in
[copy.md](viptv-design-system/copy.md), so their strings could not be reviewed
without reading Kotlin — the gap [app#911](https://github.com/viptv-org/app/issues/911)
found in Settings, tracked for these two surfaces as
[app#1009](https://github.com/viptv-org/app/issues/1009). A new **Details**
section records the hero's Play/Resume labels and their episode naming, the
progress line, the restart, the metadata line and its badges, the episode row
captions and the season picker, the Details-tab facts, the source row, My List
and its failure line, the page's failure and cover states, the web dialog's
close action and the signed-out copy. A new **Player** section records the
transport actions, the timeline and its seek preview, the skip prompts and the
end panel with its countdown, the loading and failure lines including the
device's decode sentence, the track failures, and the TV picker's fourth
subtitle size; the panel's own strings stay in their existing entry and are
cross-referenced. One app string moves to the recorded wording: TV's
**More Like This** heading becomes **More like this**, the sentence case the
phone, tablet, desktop and web sections already use.

Refs [design#181](https://github.com/viptv-org/design/issues/181),
[app#1009](https://github.com/viptv-org/app/issues/1009).

## 2026-11-07 — The Starring line belongs to every detail hero

[components.md §6](viptv-design-system/components.md#6-cards-and-tiles) scoped the
**Title Starring line** to the phone and TV hero, while
[copy.md](viptv-design-system/copy.md#title-detail-starring-line) asked for it on
the detail hero without a platform, and the Details audit
([app#1004](https://github.com/viptv-org/app/issues/1004)) found desktop, tablet
and web drawing no line at all. The entry now covers every hero: phone 14/21,
tablet, desktop and web 14/20, TV 22 × scale/30 × scale, all secondary text and
one line with a trailing ellipsis, up to three top-billed names in billing order,
directly under the description and omitted when the title has no cast.

Refs [design#179](https://github.com/viptv-org/design/issues/179),
[app#1004](https://github.com/viptv-org/app/issues/1004).

## 2026-11-07 — AND-042 describes the phone Home and navigation that ship

AND-042 still specified a headerless phone Home and a Discover nav segment. The
phone app draws its header on Home (VIPTV mark, the remote button once a TV is
paired, the profile menu with **Settings**) above the Home tab row, and the
bottom bar's tabs are Home, Live, Calendar and My List with Search on its own
disc. [ANDROID_DESIGN.md](docs/platforms/ANDROID_DESIGN.md#and-042--phone-presentation-and-player-track-menus-2026-09-30)
now says so; AND-042-NAV points at [components.md
§7](viptv-design-system/components.md#7-navigation) for the bar instead of
restating it, and the hero line reads the shipped 16dp radius, 470dp height and
12dp under the tab row. AND-042-01 and -02 acceptance and the phone responsive
bullet name the same pages.

Refs [design#170](https://github.com/viptv-org/design/issues/170),
[app#918](https://github.com/viptv-org/app/issues/918).

## 2026-11-07 — The header remote button lives on Home, Live and My List

Phone and tablet have no Discover page, so naming it in the Watch on TV copy
sent people looking for a page that isn't there. [components.md
§11](viptv-design-system/components.md#11-tv-remote-phone-watch-on-tv--android-phone-and-tablet),
[copy.md](viptv-design-system/copy.md#watch-on-tv-phone-remote--proposed-for-android-phone-and-tablet)
and [decisions.md](viptv-design-system/decisions.md#phone-tv-remote-watch-on-tv--proposed-for-android-phone-and-tablet)
now put the 44 dp button, its one-time tip and the proposed Settings lines on
**Home, Live and My List**, and say Home is the discover surface on phone and
tablet. The same section records the tablet's button, shipped at app `c1fdac7b`
(app#540, [app#546](https://github.com/viptv-org/app/pull/546)), replacing the
"phone-only today" note. TV, iOS, desktop and web still do not adopt the remote.

Refs [design#165](https://github.com/viptv-org/design/issues/165),
[app#918](https://github.com/viptv-org/app/issues/918).

## 2026-11-06 — Real startup progress on the opening screen, a grace window and start cap, provider affinity, racing behind measurement

The owner decided four changes ([design#142](https://github.com/viptv-org/design/issues/142)). [components.md §9](viptv-design-system/components.md#9-feedback) gains the **player opening screen** (proposed): the title's logo art, or the title in display type, dimmed to about 25 % opacity and filling to full opacity bottom to top, driven only by real signals across discovery and ranking, the source opening and buffering toward the start threshold, never backwards, holding with a subtle shimmer when a stage has no measurable signal, with the stage's status line under the art and no percentage or byte counter. [SRC-TORRENT-GATEWAY-001](specs/behavior/torrent-gateway-sources.md) replaces "no fabricated percentages or torrent progress counters" with the same real-progress-only rule for gateway delivery, and gives it an acceptance scenario. [SRC-BEST-MATCH-001](specs/behavior/source-best-match.md#start) replaces the "as soon as" start with a **1.5 s grace window** for a better full match and adds a **5 s start cap** from the first eligible row, so discovery is never waited out for its slowest provider; the timing table and four acceptance scenarios follow, and three are added for the window, the cap and affinity. The ranking gains **provider affinity** as key 7 — the provider, add-on or debrid service, of the last start on that profile that reached a presented frame, stored per profile on the device and written only by a start that presents a frame — which the owner places after the quality, audio and HDR keys and before release type; that puts HDR/Dolby Vision preference above release type, where it used to sit below. **Racing starts** are recorded as proposed and gated on the measurement in [app#955](https://github.com/viptv-org/app/issues/955). [copy.md](viptv-design-system/copy.md#toasts-notices-and-loading) records that the opening screen reuses the picker's stage lines and adds no string, and [TV-034](docs/platforms/TV_POLISH.md) the TV surface. No canvas board draws the opening screen, so none is exported. [decisions.md](viptv-design-system/decisions.md#settled-with-the-product-owner) §Settled 15 records the four.

Refs [design#142](https://github.com/viptv-org/design/issues/142), [app#953](https://github.com/viptv-org/app/issues/953), [app#955](https://github.com/viptv-org/app/issues/955).

## 2026-11-06 — My List and the Calendar read from copy.md, and the removal confirmation is recorded

[app#891](https://github.com/viptv-org/app/issues/891) found My List's empty body
shipping as **Tap + on any movie or series to save it here.** against
[copy.md](viptv-design-system/copy.md#empty-states)'s **Add titles with the + button.**, which
reads on a remote and with a pointer. The Empty states table now also records My List's
no-matches, results-still-arriving and first-read-failed answers, and the Calendar's
nothing-scheduled, no-source, empty-day and first-read-failed lines with their **Manage
integrations** and **Try again** actions. The Dialogs table gains **Remove from My List?**
and **Remove from Continue Watching?** with *"“{title}” leaves this list. Watched history
is preserved."*, Cancel and danger **Remove**, followed by the §9 toast with **Undo**.
[components.md §9](viptv-design-system/components.md#9-feedback) already owns the toast;
nothing else changes.

Refs [design#139](https://github.com/viptv-org/design/issues/139), [app#891](https://github.com/viptv-org/app/issues/891).

## 2026-11-06 — The toast carries a removal's Undo, and My List removals get a line

[app#892](https://github.com/viptv-org/app/issues/892) needs one notice surface for every
completed save and removal. [components.md §9](viptv-design-system/components.md#9-feedback)
now says the toast may carry **Undo**: a removal notice lasts 8 s, the action is a text
button at the end of the copy's line, Undo puts the title back where it was and dismisses
the notice, one notice shows at a time and a newer one replaces the old one, and a toast
never takes focus by itself — on T, Up from the page's topmost control reaches its action
and Down returns, as the backend banner's Dismiss does. [copy.md](viptv-design-system/copy.md#toasts-notices-and-loading)
gains **Removed from My List** and records both removals as the §9 toast with **Undo**,
replacing the Undo-dialog wording; [decisions.md](viptv-design-system/decisions.md#settled-with-the-product-owner)
§Settled 5 follows.

Refs [design#137](https://github.com/viptv-org/design/issues/137), [app#892](https://github.com/viptv-org/app/issues/892).

## 2026-11-05 — A Live preview frames its programme by the clock

[LIVE-PREVIEW-001](viptv-design-system/copy.md#live) records that the Live page's preview follows the clock, not the guide's selection: phone draws the **LIVE** badge, the progress bar and **"[N] min left"** only while the programme is on air, **"Starts at [time] · [N] min"** with the programme's own length before it starts and **"Ended"** after it ends. A programme that is not on air carries no LIVE badge and no bar. TV and the desktop preview keep their **"start – end"** line and append the same state. [copy.md](viptv-design-system/copy.md#live) gains the section and [components.md §3](viptv-design-system/components.md#3-badges-and-indicators) the rule that the badge marks only what is on air.

Refs [design#135](https://github.com/viptv-org/design/issues/135), [app#893](https://github.com/viptv-org/app/issues/893).

## 2026-11-05 — The player's failure page is one page with one set of copy

The owner decided [design#128](https://github.com/viptv-org/design/issues/128): every platform draws the same failure page from the same state. [components.md §10](viptv-design-system/components.md#10-player-controls) records it — **"This source stopped working"**, the source's failure (`[Source] didn’t respond. Choose another source.`, adding `to continue from [time]` when playback had a position above 0), then **Try [next source]** / **Choose another source** / **Back**. The Details disclosure is dropped because nothing implements it, phone and desktop said "Choose a source" where TV said "Choose another source"; all of them say **Choose another source** now. [copy.md](viptv-design-system/copy.md#errors) gains the strings. The `M3PlayerError`, `D3PlayerError` and `Tv3PlayerError` boards and their WebP exports are re-rendered with the new copy.

Refs [design#128](https://github.com/viptv-org/design/issues/128), [app#848](https://github.com/viptv-org/app/issues/848).

## 2026-11-04 — The player Audio & subtitles panel is redesigned with inline subtitle settings

[PLAY-TRACKS-001](specs/behavior/player-audio-subtitles-panel.md) records the owner-requested redesign of the player Audio & subtitles panel (app#647): subtitle rows become one line per language with the source as a quieter secondary line, grouped when several sources offer the same language, ellipsizing instead of wrapping, with equal row heights and a fixed selection-mark slot; the Audio column collapses to a single **Default audio** line with zero or one track; and the profile's subtitle settings — **Subtitles**, **Subtitle language**, **Size** (Small / Medium / Large) and **Background** (None / Box) — sit compactly in the panel, saved and applied live where the player supports it. [copy.md](viptv-design-system/copy.md#names) gains the panel strings and [components.md](viptv-design-system/components.md#10-player-controls) the panel geometry and rules. The `W3PlayerAudio` board is superseded until the canvas re-exports it.

Refs [app#647](https://github.com/viptv-org/app/issues/647).

## 2026-11-03 — The phone title source-summary row records real quality/provider/count

[AND-043](docs/platforms/ANDROID_DESIGN.md#and-043--title-source-summary-and-episode-watching-marker-2026-10-02) already defined the phone source summary and episode watching marker as proposed; the shipped phone surface is now recorded in the normative files so the title page has a matching component and copy spec. [components.md](viptv-design-system/components.md#6-cards-and-tiles) gains the AND-043 row and [copy.md](viptv-design-system/copy.md#names) its strings: a full-width 58 dp row under the primary Play/Resume action that reads the best source's quality badge (or **Auto**), **provider · N sources** and a chevron, opens the source picker without starting playback, and shows a skeleton before a source arrives, **No sources found** for a settled empty result and **Sources unavailable** for a failed or timed-out one. Records app PR [#582](https://github.com/viptv-org/app/pull/582) (app#560, branch `fix/560-phone-series-info`, targeting `edge`).

Refs [app#560](https://github.com/viptv-org/app/issues/560).

## 2026-11-03 — Episode rows show their air date and mark planned episodes as upcoming

[EPISODE-AIR-DATE-001](viptv-design-system/components.md#6-cards-and-tiles) records app PR
[#580](https://github.com/viptv-org/app/pull/580) (app#574, branch
`feat/574-episode-air-dates`, targeting `edge`): the Details episode selector
shows each episode's release date under the caption — month, day and year in the
device's locale. A future date, or no date later than the last released episode,
is upcoming: the row shows **Upcoming · Airs [month day]** (or **Upcoming** with
no date), mutes its title, drops the play affordance and explains **This episode
isn't out yet.** instead of fetching sources. Row height is unchanged whether or
not a date exists, and player episode pickers are unchanged.
[copy.md](viptv-design-system/copy.md#names) gains the selector copy and
[components.md](viptv-design-system/components.md#6-cards-and-tiles) the
EPISODE-AIR-DATE-001 entry.

Refs [app#574](https://github.com/viptv-org/app/issues/574).

## 2026-11-03 — The saved session's failed launch is retried, then retriable

[STARTUP-RECOVERY-001](specs/behavior/startup-recovery.md) records app PR
[#563](https://github.com/viptv-org/app/pull/563) (app#557, branch
`fix/557-post-update-launch-hang`, targeting `edge`): a saved session whose
first launch refresh hits a transport or 5xx failure retries quietly after 1 s,
2 s and 4 s before the entry screen shows anything; when every attempt fails the
reason line reads **Could not reach your server. Check the connection and try
again.** (transport) or the server's own message (5xx), with **Try again** below
it on every layout, and a return to the app retries by itself. An expired
session still goes straight to sign-in with **Session expired. Sign in again.**
and is never retried. [copy.md](viptv-design-system/copy.md#sign-in) gains the
**Try again** entry copy.

Refs [app#557](https://github.com/viptv-org/app/issues/557).

## 2026-11-02 — A failed first Live request is a failure, not an empty page

[LIVE-EMPTY-001](specs/behavior/live-empty-state.md) records app `1ca77237` on
app `edge` ([app#541](https://github.com/viptv-org/app/issues/541), [PR
#544](https://github.com/viptv-org/app/pull/544)): with no page and no request
open, `liveSpread` answers `LiveSpread.Failed`, so a first Live request that
fails reads **Could not load Live TV.**, the message the request read
(**Something went wrong. Try again.** when it carried none), **Try again** and,
when the viewer may change sources, **Source integrations** — the no-channels
state's block and metrics instead of its **No channels came back.** The state
table, LIVE-EMPTY-14 and the parity record carry it, and
[copy.md](viptv-design-system/copy.md#empty-states) gains the headline.
LIVE-EMPTY-11 loses **or source chosen**: a Source chip pick is not a filter, so
switching back to a source that sends nothing reproduces the no-channels state
LIVE-EMPTY-12 asks for ([app#539](https://github.com/viptv-org/app/issues/539)).

Refs [app#541](https://github.com/viptv-org/app/issues/541),
[app#539](https://github.com/viptv-org/app/issues/539).

## 2026-11-02 — The phone Watch on TV row, setup and remote surface ship

[components §11](viptv-design-system/components.md#11-tv-remote-phone-watch-on-tv--android-phone-and-tablet)
and [ACCT-SPLIT-001](specs/behavior/account-and-profile-settings.md) record the
phone **Watch on TV** row as shipped at app `09fef5c7` (app#486,
[app#512](https://github.com/viptv-org/app/pull/512)): `SettingsRow.WatchOnTv`
in the This device group, gated by `watchOnTvAvailable()` to non-television
Android UI modes, reading **Off** until a TV is paired. The setup flow ships at
app `04599d57` (app#487, [app#520](https://github.com/viptv-org/app/pull/520))
and the remote surface — the 44 dp header button, the one-time tip and the
bottom-sheet remote — ships at app `cc3684a0` on `edge` (app#488,
[app#536](https://github.com/viptv-org/app/pull/536)). The full **Watch on TV**
settings page, the error and permission lifecycle (app#489) and the browser
dialog stay proposed.

Refs [design#80](https://github.com/viptv-org/design/issues/80).

## 2026-11-02 — The phone Live empty state ends on the bottom bar's box

[LIVE-EMPTY-001](specs/behavior/live-empty-state.md) records app `06bc0a96`
([app#454](https://github.com/viptv-org/app/issues/454),
[PR #493](https://github.com/viptv-org/app/pull/493)): the shared bottom
clearance (`LocalBottomClearance`) is the bottom bar's own 80 dp box, so the
phone no-source block, its actions and the member who line end 28 dp lower than
the bar-plus-fade band they used to clear. The root applies
`WindowInsets.safeDrawing` around the page and the bar once, and nothing on the
page scrolls, so no fade is drawn over the block and the clearance reserves
neither the fade nor the navigation-bar inset. The P geometry row, the
LIVE-EMPTY-03 acceptance and the design-system P geometry row match.

Refs [design#75](https://github.com/viptv-org/design/issues/75).

## 2026-11-02 — The Live member who line ships

[LIVE-EMPTY-001](specs/behavior/live-empty-state.md) records app `434d10e2`
(app `edge`, [app#492](https://github.com/viptv-org/app/pull/492)): the Live
no-source block decides by `account.role`, so a member account session gets
**Only the household owner can set up live TV.** and no action while the owner
and local mode keep **Set up live TV** and **Add-ons** and a paired TV keeps its
own line. The same rule removes the no-channels **Source integrations**
secondary for a member. LIVE-EMPTY-05 ships, and the parity record lists the
member form with what matches instead of among its differences.

Refs [design#74](https://github.com/viptv-org/design/issues/74).

## 2026-11-02 — The phone remote pins its TV's certificate instead of weakening TLS

[AND-038](docs/platforms/ANDROID_DESIGN.md#and-038--android-phone-and-tablet-vizio-remote-2026-11-02)
and [CORE-003](docs/architecture/SHARED_CORE.md#core-003--vizio-smartcast-control)
now state the SmartCast transport rule the app implements at `d5f89ea6`
([app#485](https://github.com/viptv-org/app/issues/485),
[PR #496](https://github.com/viptv-org/app/pull/496)): Vizio SmartCast TVs
serve self-signed certificates, so the exact-TV-origin client pins the SHA-256
fingerprint of the TV's leaf certificate at a successful PIN pairing, seals it
with the token under the Android Keystore key, and afterwards accepts only that
certificate for that host and port. A different certificate fails the
connection and the existing recovery's **Pair again** replaces the pin on the
next successful pairing; pairing is the trust-establishing step and runs
unpinned, the first pairing trusts whichever certificate answers at the selected
address, **Forget** drops the pin with the token while a replacement TV under
**Change TV** pins its own, and there is no trust-all manager: the pin is stored
and checked per exact origin, and a self-signed certificate's names are not what
binds the connection. The ordinary backend and catalog
transport keep normal certificate validation. The pairing page keeps its copy,
geometry and auto-submitted four-digit PIN and shows no certificate
fingerprint, because the TV states none to compare it with
([components §11](viptv-design-system/components.md#11-tv-remote-phone-watch-on-tv--android-phone-and-tablet),
[decisions](viptv-design-system/decisions.md#phone-tv-remote-watch-on-tv--proposed-for-android-phone-and-tablet)).
[AND-039](docs/platforms/ANDROID_DESIGN.md#and-039--phone-remote-reliability-and-responsiveness)
keeps off-thread transport setup and names that pin instead of "no TLS
weakening".

Refs [design#76](https://github.com/viptv-org/design/issues/76).

## 2026-11-02 — Household configuration writes are owner-only again

[ACCT-SPLIT-001](specs/behavior/account-and-profile-settings.md) and
[LIVE-EMPTY-001](specs/behavior/live-empty-state.md) now record backend
`04bcbfc` ([backend#205](https://github.com/viptv-org/backend/pull/205)): a
member account session reads the household inventories and checks a shared
gateway's capacity but cannot write them — the household PIN, add-ons, source
integrations, connections, matches, gateways and device/session sign-outs answer
`403 owner_required` ("Only the account owner can change household settings."),
and `GET /auth/me` reports `capabilities.manage_account` only for the owner.
Reads stay open to any account session, and password, delete-account, pairing,
profile and parental-policy routes stay self-service. The Live member who line
**Only the household owner can set up live TV.** is no longer a parity
difference.

Refs [design#77](https://github.com/viptv-org/design/issues/77).

## 2026-11-02 — The Live no-source artwork is the shipped CC0 photograph

[LIVE-EMPTY-001](specs/behavior/live-empty-state.md#artwork) and
[components.md §13](viptv-design-system/components.md#13-empty-states-and-artwork)
now specify one artwork: two crops of Mario Klassen's CC0 photograph of the
Volksparkstadion, Hamburg, 1920 × 1080 for W and T and 1080 × 1440 for P,
copied into `assets/photography/` byte for byte from what viptv-org/app
packages since `2d7949b8` ([app#349](https://github.com/viptv-org/app/issues/349)),
with the photographer, both source URLs, the CC0 licence and the file hashes
recorded beside them and in `assets/ASSET_MANIFEST.md`. The reading scrim is
drawn in code at the stops the app ships. The two hand-authored SVGs are retired
from the contract and the inventory. Copy, layout and state selection are
unchanged.

Refs [design#70](https://github.com/viptv-org/design/issues/70).

## 2026-11-02 — The phone Vizio remote is specified for the KMP app

AND-038 now brings the phone Vizio remote into the KMP app on Android phone
and tablet, superseding AND-042's exclusion of it. The **Watch on TV** opt-in
row returns to Settings › This device, setup is intro → bounded LAN search on
both SmartCast ports (7345/9000) → manual IPv4 → four-digit auto-submitted PIN
→ connected, and one paired TV shows the 44 dp header remote button next to the
profile entry on Discover, Live and My List with the one-time "Your TV remote"
tip. The remote sheet keeps the D-pad/OK, Back, Play/Pause, volume and swipe
controls, an exact-TV-origin HTTPS transport with Android Keystore tokens, the
eight-command bounded queue with no replay on return, and offline, permission
and rejected-PIN recoveries. Android TV, iOS, desktop and web do not adopt it.

Refs [design#67](https://github.com/viptv-org/design/issues/67).

## 2026-11-02 — The Live empty states are implemented, with a parity record of what differs

[LIVE-EMPTY-001](specs/behavior/live-empty-state.md) is **implemented**, not
device-verified: both states ship in viptv-org/app at `86df58c1`
([app#304](https://github.com/viptv-org/app/issues/304),
[app#349](https://github.com/viptv-org/app/issues/349),
[app#376](https://github.com/viptv-org/app/issues/376)), and the spec carries
the per-state record [DESIGN_SYNC](docs/process/DESIGN_SYNC.md) asks for:
contract, implementation, functional, visual and device evidence, and
disposition. Matching the app: the state order, the empty page without a chip,
preview, guide or list, the copy, the action forms for local mode, the account
owner and a paired TV, six skeletons with only the Source chip while loading,
and the no-channels reason with **Try again** and **Source integrations**.
Differing: the app ships two credited CC0 photographs with the scrim in code
instead of the SVG illustration ([design#70](https://github.com/viptv-org/design/issues/70));
a member account session is offered the setup actions and refused only at the
source write ([viptv-org/app#484](https://github.com/viptv-org/app/issues/484));
a chosen source is not a filter, so its zero channels show the no-channels state;
and a failed first request shows no channels with no page in hand. The
no-channels block offsets and skeleton bars are the app's own padding and bar
widths, and the copy table drops its proposed tags.

Refs [design#69](https://github.com/viptv-org/design/issues/69).

## 2026-11-02 — The phone Live no-source layout is a top photo band

[LIVE-EMPTY-001](specs/behavior/live-empty-state.md)'s phone geometry now
matches what viptv-org/app ships at `86df58c1`
([app#376](https://github.com/viptv-org/app/issues/376)): under 640 dp the tall
artwork is a full-bleed band under the header, cropped bottom-anchored and
scrimmed into `bg` at its bottom edge, and the eyebrow, headline, body and
full-width actions sit below it on the 16 dp gutter. The band takes whatever
the copy and the shared bottom clearance leave — at most about 55 % of the page
area and about a third on a 411 × 914 dp phone — so it shrinks first on short
screens and the copy and buttons never sit under the bottom bar. The who line
still takes the action place. The design-system P geometry row and
LIVE-EMPTY-03 match.

Refs [design#54](https://github.com/viptv-org/design/issues/54).

## 2026-11-02 — The controlled next episode plays the best match on either Default source

[PLAY-NEXT-AUTOPLAY-001](specs/behavior/next-episode-autoplay.md) now says how
the next episode starts, from app `f19e0dc6`, `9e236f52` and `5e4ebbc7`: Next,
the TV pill, the end panel's primary action and the countdown play its best
match whatever the profile's **Default source** says, from the source prepared
during the last three minutes when there is one, otherwise from the series'
remembered source or from the best match at the end of discovery. The picker
plays nothing when no row survives the hard filters, a ranking request fails or
three starts fail. Picking any other episode still asks.

[SRC-BEST-MATCH-001](specs/behavior/source-best-match.md) records the shipped
[remembered source](specs/behavior/source-best-match.md#remembered-source),
names the two starts that **Always ask** now allows, and moves fallback with its
notices from proposed to shipped (app `805b7c0f`, [app#411](https://github.com/viptv-org/app/issues/411)).
[Playback capabilities](docs/playback/PLAYBACK_CAPABILITIES.md) names those
starts instead of treating Best match as the only exception.

Refs [design#62](https://github.com/viptv-org/design/issues/62).

## 2026-11-02 — The Episode # chip ends the season strip

[AND-EPISODE-JUMP-001](specs/behavior/episode-number-jump.md) now places the
`Episode #` chip at the end of the season strip, after every season badge, not
beside the selected badge. The TV Details header is one focus run: Right walks
the season badges and then reaches the chip, and Down from any badge enters the
episode row, so the viewer keeps stepping seasons and the chip never interrupts
that. The component and decision notes and the TV-044 pill row carry the same
order. viptv-org/app ships it at `c8d541ff`
([app#409](https://github.com/viptv-org/app/issues/409)); the reference screen
exports predate the chip and need no re-export.

Refs [design#63](https://github.com/viptv-org/design/issues/63).

## 2026-11-02 — The app updates contract is the shipped Android flow

[app-updates.md](specs/behavior/app-updates.md) now describes what
viptv-org/app ships at `62e0c949`: the prompt is **Update ready**, **Update
required** or **Couldn't update VIPTV** with **Install** · **Later**, a banner on
phone and tablet and a corner card on TV; the About status lines and last-check
line are the app's; the build downloads quietly before the prompt and there is
no download dialog; checks run at most once an hour; and a required update comes
back on every return to the app. The settings table no longer names GitHub
releases as the source: updates come from the signed-in server's
`/updates/android/update.json` and the APK it names.

Refs [design#55](https://github.com/viptv-org/design/issues/55).

## 2026-11-02 — Best match starts as soon as it meets every preference

[SRC-BEST-MATCH-001](specs/behavior/source-best-match.md) describes one start
rule: the first Best matches row starts as soon as a ranking reports that it
fully meets the profile's quality, audio, HDR and delivery preferences, and at
the end of discovery otherwise. The countdown, its hard deadline and its
Play now / Cancel controls, with the acceptance scenarios that assumed them,
make way for that rule. The status header separates what ships in app
`62e0c949`, backend `e1ec02d` and core `985a23f` — the ranking order and hard
filters without decode class and series memory, the Best matches and All sources
groups with their headers and marker, progressive ranking, and the early start —
from what is still proposed: decode class, series memory and device capability
([core#32](https://github.com/viptv-org/core/issues/32)), and fallback with its
notices ([app#411](https://github.com/viptv-org/app/issues/411)). A start stops
on a pick, a close, leaving the screen or a drag on the list; moving focus in
the list does not stop it. The marker and the row that starts are the same row.
`docs/playback/PLAYBACK_CAPABILITIES.md` names the automatic start.

Refs [design#56](https://github.com/viptv-org/design/issues/56).

## 2026-11-01 — The brand rasters are checked against the vector master

`scripts/validate.py` now regenerates `assets/brand/app-icon/` and
`brand-mark-tile.svg` from `assets/brand/viptv-v.svg` on every run and fails when
a committed file no longer matches: the SVGs byte for byte, the two PNGs within
resampling tolerance, so a Pillow other than the pin fails only on a changed
mark. A stale icon, a hand-edited layer or a raster left behind by a master
change can no longer pass validation. The committed rasters and the app's copies
of them — the 1024 px square and the TV banner — already come from the master
and are unchanged.

Refs [design#49](https://github.com/viptv-org/design/issues/49).

## 2026-10-30 — One vector master for the branded V

`assets/brand/viptv-v.svg` is the VIPTV V for every surface: the branded V of
the Roku wordmark as one closed path, traced from
`assets/roku/roku/images/viptv-mark.png` and checked by
`assets/brand/tools/trace_v.py`. It reproduces the raster at a mean absolute
coverage error of 0.004 of a pixel and keeps the mark's own geometry: the flat
top cut, the two outer edges, each arm's inner edge bending once on the way to
the notch apex, and a bottom tip rounded tangent to both outer edges.

`assets/brand/tools/make_app_icon.py` generates every variant from that path:

- **In-app mark tile** — `assets/brand/brand-mark-tile.svg`: accent ground at
  radius 30 (`radius.app-mark`), the V in the app's background colour.
- **Launcher icons** — the 72-unit square and its 1024 px render, the adaptive
  foreground for the 72-unit visible area and the monochrome layer, white on
  black as before.
- **TV banner** — 320 × 180, white "VIPTV" on black; both V's are the master at
  the cap height and "IPT" stay in Bricolage Grotesque ExtraBold.

So the icon, the tile and the banner stop being a typed font V; the app's
`BrandMark`, navigation logos and update screen follow in
[app#303](https://github.com/viptv-org/app/issues/303). `docs/branding.md` and
the asset manifest name the vector master as the source for every surface, with
the trace method, geometry, pinned tools and hashes. Refs
[design#46](https://github.com/viptv-org/design/issues/46).

## 2026-10-30 — Live with no source gets a designed first run

[LIVE-EMPTY-001](specs/behavior/live-empty-state.md) replaces the Live page's
single empty line with two states. With no live source configured the page is a
broadcast frame: a full-bleed night-stadium illustration, an eyebrow, a headline,
a body line naming both routes, and the action for whoever is signed in. With a
source configured that returns no channels, the page keeps its Source chip and
shows the reason and a retry, with skeleton rows while the request is open. The
filter row disappears when there is nothing to filter. Nothing is invented as a
destination: the primary opens the existing Settings › Source integrations, the
secondary Settings › Add-ons, and a member or a paired TV gets a line naming who
can act instead of an action the server answers `403` to.

The artwork is two hand-authored SVGs in `assets/illustrations/`, drawn only in
the tokens' colours and only from paths, rectangles, circles, ellipses and
gradients, with the reading scrim baked in: a 1920 × 1080 wide scene and a
1080 × 1920 tall one, so a phone gets its own composition instead of a sliver of
the wide one. `copy.md` gains four rows and retires three app strings;
`components.md` §13 records how empty states and artwork work on every layout;
`decisions.md` records the two states, the chip rule, the three who-can-act
forms and the missing free-add-on directory.

Refs [design#45](https://github.com/viptv-org/design/issues/45).

## 2026-10-30 — Settings split into Account, Profile, Playback and This device

[ACCT-SPLIT-001](specs/behavior/account-and-profile-settings.md) separates what
belongs to the household from what belongs to one viewer, and rebuilds the
Account page around it. Settings keeps one shell with four labelled groups in
this order on every platform: **Profile** (Profile · Linked services · Parental
controls · Import from Stremio), **Playback** (Playback · Subtitles & audio),
**This device** (Display on TV · Watch on TV on phone and tablet · About · Help)
and **Account** (Account · Password · Household PIN · Devices & sessions · Add a
device · Add-ons · Source integrations · Sign out · Delete account).

**Profile** becomes a real page: name, avatar, kids flag, maturity limit,
approved titles, profile lock, language (the profile's audio and subtitle
languages, opening the one editor) and delete profile. **Account** becomes the
household's own page: read-only identity (display name, `@username`, Owner or
Member), password, household PIN, devices and sessions, Add a device, add-ons,
source integrations, sign out and delete account.

Three facts the split has to live with: there is **no sign-in email** (an account
is a username, a display name and a password), **Simkl is per profile** and
becomes Profile › Linked services, and the backend has **no route to change a
password or delete an account**, so those two pages are specified as proposed and
stay absent until the routes exist. The Account group is visible to everyone
signed in; a TV device session cannot manage the account, so those rows are
disabled with "Manage this from a signed-in phone, computer or the web
dashboard." rather than hidden.

`copy.md` gains the row labels, the group names, the identity, household PIN,
devices, change-password and delete-account strings and four dialog rows;
`components.md` §5 the group labels and their geometry on each layout and §7 the
TV rail's labels with **Profile** and **Switch profile**; `decisions.md` the
settled decision. The phone, tablet, desktop and web boards keep their geometry
and lose their flat row order, `W3Account`'s sidebar is retitled **Settings**, and
`Tv3SetAbout` / `Tv3SignOut` keep their geometry while the rail gains the groups.
The boards' Recovery codes pages cannot be built: no route lists or regenerates
codes.

Refs [design#40](https://github.com/viptv-org/design/issues/40).

## 2026-10-29 — Proposed: motion for pointer and touch layouts

[MOTION-001](specs/behavior/motion.md) proposes the motion phone, tablet, the
desktop app and web get, and adds none of it to TV. One scale: 120 ms for what
the pointer's own movement causes (hover fills, press scales, a chip filling, a
carousel dot), 200 ms for content arriving in place (a list item, a hero slide,
a page crossfade, a popover or dialog, player controls), 200 ms for every exit,
300 ms for a sheet or drawer entering from its own edge, and 30 ms between two
list items in one row; easing `cubic-bezier(0.2, 0, 0, 1)` in and
`cubic-bezier(0.3, 0, 1, 1)` out. Pages crossfade in the page area only; cards
fade their hover treatment and scale 0.98 under a press; the hero crossfades
art, logo and text together and never resizes; overlays arrive from their edge
and their content is usable from the first frame; a page's first load staggers
its items 8 dp up, eight per row, while a refresh, paging and a restored page
animate nothing; the Continue Watching preview crossfades the hero; the pull
indicator keeps the library's timing as the one direct-manipulation exception;
and the player's control layer fades as one layer with the video frame
untouched.

Every duration is read through the app's existing `motionSpec()`, so reduce
motion snaps all of it in the frame of the state change; progress bars,
spinners, the skeleton shimmer, the hero rotation and the Up Next number keep
running, and the pull indicator holds a still arc. No copy is added.

`components.md` gains §12 Motion (the scale and a per-component table) and
motion notes on chips, cards, overlays, pull-to-refresh and player controls;
`tokens.json` gains `motion.response`, `motion.arrive`, `motion.leave`,
`motion.panel`, `motion.stagger-step`, `motion.easing-standard` and
`motion.easing-exit`, with `tokens.css` and `tokens.ts` regenerated;
`pull-to-refresh.md` gains the reduced-motion rule and loses its unverified
spinner unknown; `decisions.md` records the decision. No board is re-exported:
this contract is timing, not geometry.

Refs [design#39](https://github.com/viptv-org/design/issues/39).

## 2026-10-29 — Caught-up Continue Watching labels

The app's caught-up Continue Watching card states what the app already draws (app#149, app#163):
**`S3 E4 · Watched`** under the title on phone, tablet, desktop and web, then **`S3 E5 · Nov 4`**, or
**`S3 E5 coming soon`** while the next episode has no air date; with nothing announced, the first
label alone. TV keeps **`S3 E4`** and its corner check and adds the awaited episode to the same meta
line (**`S3 E4  S3 E5 · Nov 4`**), so the one-line caption box and the shelf geometry stay as they
were. A caught-up card opens the show's Details rather than the source picker for an episode already
watched.

`copy.md` gains the labels, the undated wording (no separator: **`S3 E5 coming soon`**), the
month-and-day air date in the device's locale without the year, and the accessibility reading;
`components.md` §6 the card they belong to.

Refs [app#132](https://github.com/viptv-org/app/issues/132),
[design#36](https://github.com/viptv-org/design/issues/36).

## 2026-10-28 — TV filters are the same chips and the right panel

[FILTER-CHIP-001](viptv-design-system/components.md#2-chips-and-segmented-controls)
now records TV as implemented: app#121 (PR
[app#148](https://github.com/viptv-org/app/pull/148), `90d6e47`) moved Browse /
Discover / Movies / Series / Anime, My List and the source picker onto the same
one-row dropdown chips as phone, tablet, desktop and web. Browse reads
**Catalog: Popular · Sort: Required · Genre: Any · Languages: Any · Free only ·
Search: Any**, My List **List: My List · Type: All · Sort by: Last watched ·
Status: Any · Genre: Any**, the source picker **Quality: All · Source: All
sources**, and the Catalog + Filters chips, the applied-chip strip and the
"Show results" full-page surface are gone. The only TV-specific part is the
container of the list: the right panel, 760 × scale wide over the 0.6 scrim with
the chip's title as its heading and 72 × scale rows, focus opening on the
current option. A pick applies at once — a single choice closes the panel, a
multiple stays open — and Back, Escape, the scrim or a pick close only the
panel, returning the remote to the chip that opened it. Chips are focus stops in
one row: the remote enters on the first chip, Left/Right walk it, and Clear
resets the facets and leaves the remote on the row.

`components.md` §2 gains the TV reading of the pattern and its chip geometry,
§5 the panel's rows and focus, §8 the container and its close rules, and the
implemented contracts name `BrowseFilterBar` / `LibraryFilterBar` /
`SourceFilters`, `LocalTvScale` and `TvFilterBarTest`. The retired TV filter
boards are marked superseded beside the desktop and phone ones: `Tv3Movies` and
`Tv3MoviesCatalogs` for the Catalog + Filters chips and applied strip,
`Tv3MoviesFilters` and `Tv3MoviesFilterText` for the full-page surface, and
`Tv3MyList` for its type segments and Sort pill. No board is re-exported, and
`decisions.md`'s 2026-10-19 TV filter decision carries the supersession.

Refs [app#121](https://github.com/viptv-org/app/issues/121),
[design#34](https://github.com/viptv-org/design/issues/34).

## 2026-10-28 — Proposed: the Android Updating screen and its copy

[AND-APP-UPDATE-001](specs/behavior/app-updates.md#updating-screen) records what
app#139 shipped (PR [app#145](https://github.com/viptv-org/app/pull/145),
`81cf5ae`) while the spec stays **proposed**: choosing **Install** now covers
the app with one full-screen Updating screen until Android has replaced the
process. It shows **Updating VIPTV to [version]…**, the write progress as a bar
with **"[N]%"**, becomes indeterminate behind Android's confirmation, carries
the install-permission step (**Allow updates**, **Open settings** or Fire TV's
**Try again**, **Later**) on the same cover instead of the prompt's dialog, and
makes Back do nothing while the session commits. An install Android rejects
returns to the prompt as **Couldn't update VIPTV** · **Android didn't install
the update.** · **Try again** · **Later**. Where the app can reopen itself it
does, and confirms **Updated to [version]** at the bottom for six seconds.
`copy.md` gains the strings, `components.md` §8 the cover and §9 the
confirmation bar, and `decisions.md` the entry.

No canvas board shows the screen (app `docs/DESIGN_GAPS.md` GAP-064 and
GAP-065), so the recorded geometry is the implementation's, unmeasured against
a board, and the section says so. The contract is retitled **Android in-app
updates** and its source corrected to what the app actually reads — the
signed-in server's `<server origin>/updates/android/update.json` feed (app#64) —
with GitHub Releases named as the planned future source (owner decision
2026-10-27) and acceptance for a missing, malformed and rejected feed. The
spec's permission step keeps its earlier wording honest by moving the copy to
the screen, and Back on the permission step is still the page's Back rather
than Later ([app#146](https://github.com/viptv-org/app/issues/146)). Refs
[app#139](https://github.com/viptv-org/app/issues/139),
[design#32](https://github.com/viptv-org/design/issues/32).

## 2026-10-28 — The dropdown chip and its list are the one filter pattern

[FILTER-CHIP-001](viptv-design-system/components.md#2-chips-and-segmented-controls)
records the rule the owner set on 2026-10-27 and the implementation in
app#117 (PR [app#130](https://github.com/viptv-org/app/pull/130), open while
this entry lands). Browse / Discover / Movies / Series / Anime, My List and
the source picker filter through one horizontal, scrolling row of dropdown
chips at the top of the page: the catalog or list chip first, a group divider,
one chip per facet, and a "Clear" chip at the end while anything is set. Each
chip opens the shared choice list — the anchored popover on desktop, web and
tablet, the bottom sheet on a phone — which adds a search field past 8 rows,
ticks checkboxes and respects the provider's cap for a multiple choice, and
applies a text filter on Enter or Done. A chip is filled while its value
differs from the page default. Picking applies at once: no "Filters" toggle,
no second panel and no Apply or "Show results" button. A set of 2–3 options,
an on/off filter and a text filter are all that same chip.

This retires the phone "Filters" toggle and applied-chip strip, the My List
filter sheet and segmented type chips, the source picker's chip rows, the
`W3Browse` filter rail, and the app#57 / app#59 segments-or-dropdown threshold.
**TV is out of scope for that PR:** it keeps the Catalog + Filters chips and
the "Show results" surface until [app#121](https://github.com/viptv-org/app/issues/121).
`components.md` §2 gains the rules, §5 the list content and §8 the containers;
`copy.md` gains the chip and list strings; the implemented component contracts
record `FilterBar.kt` / `SearchableSelect.kt` and the `FilterPatternScanTest`
that keeps the retired surfaces gone. No board is re-exported yet, and the
canvas frames that draw the retired filter forms need one.

Refs [app#117](https://github.com/viptv-org/app/issues/117), [design#30](https://github.com/viptv-org/design/issues/30).

## 2026-10-27 — Proposed: Phone and tablet pull-to-refresh

[REFRESH-PULL-001](specs/behavior/pull-to-refresh.md) records what the KMP
app shipped in app#35 (`b55f942`), with the My List rule from app#74
(`3aa4a3e`). On phone and tablet layouts, pulling down at the very top of
Home, My List, History or Details shows the Material 3 indicator and reloads
the page at once. On My List the very top means the collapsing header is
fully expanded. A pull released before the threshold does nothing. The pull
skips the revision check and rebuilds Home even when nothing changed. It
otherwise follows HOME-ADDON-001's quiet rules: no cover, no scroll reset, and
a failure keeps the shown data with no error. An expired session goes to
sign-in as usual. TV, the desktop app and the browser have no gesture. The source
picker, Browse, Calendar, Live, Search and Settings have none either, because
their loaders empty the page first. There is no copy.

The indicator is the Material default: a `color.text.secondary` arc on a
`color.surface.2` disc. That makes it the one non-accent spinner, an exception
recorded against the Spinner rule (`components.md` §3) and the README accent
principle. `components.md` §3 and §9, `copy.md`, the README, HOME-ADDON-001
and phone research note 8 ("skeletons not spinners", which covers first loads
only) gain pointers. No board is superseded. Owner request 2026-10-26
([app#1](https://github.com/viptv-org/app/issues/1),
[design#23](https://github.com/viptv-org/design/issues/23)). There is no
device evidence yet, and no canvas board shows the indicator.

## 2026-10-27 — Proposed: Wider desktop/web source drawer and no best-match hint

[SRC-DRAWER-001](specs/behavior/source-drawer.md) records what the KMP app
shipped in app#86 (`f80aa91`). The desktop and web source drawer is now
min(720, 55 % of the window) wide, never narrower than 460; at 1440 it is 720.
Other desktop drawers, the tablet drawer, the phone sheet and the TV panel are
unchanged. On web, the drawer opened from a title's Details dialog now stacks
over that dialog behind its 0.55 scrim. Focus starts on its ×, and Escape, the
× or a scrim click close only the drawer and return to the unchanged dialog.
The hint "Play always starts the best match. Change … in Settings › Playback."
is removed on every layout. TV keeps its status line only while add-ons
answer ("Checking add-ons · N sources so far") or a stream opens ("Opening
stream…"). `components.md` §8, `copy.md` and the README overview are amended.
The `D3Sources`, `D3SourcesEmpty`, `D3SourcesTorrent`, `CmpDesk3`, `M3Sources`,
`Tv3Sources` and `Tv3SourcesLoading` boards are listed as superseded until the
canvas re-exports them. Owner decision 2026-10-27
([app#60](https://github.com/viptv-org/app/issues/60),
[design#24](https://github.com/viptv-org/design/issues/24)). No device
evidence yet, and a board for the drawer over the web Details dialog is still
needed.

## 2026-10-27 — Proposed: Next-episode autoplay countdown and its setting

[PLAY-NEXT-AUTOPLAY-001](specs/behavior/next-episode-autoplay.md) records
what the KMP app shipped in app#48 and app#77. When a series episode ends, the
next-episode panel opens over the last frame. Its primary action counts down
10 seconds ("Next episode in 9", with a ring that empties; reduced motion keeps
only the number) and then plays the next episode. Any viewer action cancels it
for that end: the secondary action, Back/Escape, a seek, or any key or pointer
press. Finales, movies and live channels never count down. Settings › Playback
gains **Autoplay next episode**, on by default and stored per device because
the profile preference API has no field for it. The TV footnote reads "Starts
automatically. Press any button to cancel." while counting and "Nothing plays
on its own." otherwise.

This resolves the conflict between the Roku contract, AND-037 and
`decisions.md` #1 (a countdown) and the TV, phone and desktop boards ("Nothing
plays on its own"). The Roku baseline stays frozen and AND-037 is marked
superseded. Decision #1, the Up Next component, copy, the `up-next-countdown`
token (now 10000ms) and the research notes are amended. "Nothing ever plays on its
own" is retired from the `Next episode button` setting description. Owner
decision 2026-10-27 ([app#65](https://github.com/viptv-org/app/issues/65),
[design#26](https://github.com/viptv-org/design/issues/26)). Canvas boards for
the countdown and the setting row are still needed.

## 2026-10-27 — Black and white V app icon and TV banner master

`assets/brand/app-icon/` is the square app-icon and TV-banner master for
Android, Android TV and Fire TV: a white Bricolage Grotesque ExtraBold V on
black, an adaptive-icon foreground and monochrome layer, and a 320×180 banner
(the white "VIPTV" wordmark on black). Roku branding is unchanged. `assets/brand/tools/make_app_icon.py` generates it
reproducibly; provenance is in
[the asset manifest](assets/ASSET_MANIFEST.md#app-icon-and-tv-banner-master).
It replaces the amber V the KMP app shipped. Owner decision 2026-10-27
([design#21](https://github.com/viptv-org/design/issues/21)).

## 2026-10-26 — Proposed: Best matches source group, ranked as sources arrive

[SRC-BEST-MATCH-001](specs/behavior/source-best-match.md#source-groups-best-matches-and-all-sources)
now groups the source list in both Best match and Always ask: a **Best
matches** group with the top five rows that pass the hard filters, then **All
sources** in ranking order. Rows are ranked and grouped as providers answer
instead of being shown in arrival order and reordered at the end; re-ranking
keeps TV focus on the same source and the phone scroll anchor in place once the
viewer has navigated. The shared ranking supplies membership and the marker;
headers are non-focusable headings (copy in `copy.md`).
Best match autoplay is unchanged. Owner request 2026-10-26
([design#20](https://github.com/viptv-org/design/issues/20)); header boards
are still needed.

## 2026-10-22 — KMP subtitle mode and vertical TV Subtitles & audio

PLAY-SUBTITLE-MODE-001 is adopted by the KMP app: **Subtitles** offers Always /
`When audio isn't [language]` / Never on Subtitles & audio, and TV Playback drops
**Start with subtitles**. TV Subtitles & audio becomes one vertical Up/Down list
with the preview beside it (owner decision; canvas board pending).

## 2026-10-22 — Proposed: Best match autoplay, ranking and fallback

[SRC-BEST-MATCH-001](specs/behavior/source-best-match.md) replaces "wait for
every provider, then play the top row" with an early-start countdown that any
list navigation cancels. Ranking now covers device decode support, one
preferred-audio setting with dub/dual-audio evidence tiers, release type (WEB
and BluRay first, camera releases never autoplayed), an off-by-default
HDR/Dolby Vision preference, torrent health and per-series binge groups. A
failed Best match start tries the next source, at most three attempts.
`PLAYBACK_CAPABILITIES.md` names this as the one exception to explicit source
selection. Canvas boards are still needed.

## 2026-10-19 — Second canvas re-export: browse, source integrations, missing screens

The owner's design AI produced the requested boards (see
`plans/DESIGN_REQUEST-2026-10-18.md`): 264 screens now (tv 56, phone 69, tablet
18, desktop 55, web 40, simkl 26). New: browse page sets with catalog pickers,
facet filters and loading/empty/error states (D3/M3/T3/W3Browse*, Tv3Movies*),
source-integration settings and configure forms for VIPTV Sources, Xtream and
M3U with all states (SetSources, SourcesViptu/M3u/Xtream/Remove/Empty/Torrent),
parental controls, recovery codes, About/Display, TV add-on manual entry, and
card/row state sheets. The IPTV provider sign-in boards were removed per owner
decision (M3U and Xtream remain Live TV source integrations). The canvas data
dictionary (`reference/canvas-data-dictionary.md`) documents the generic field
shapes the boards draw from. Screens rendered with `tools/screenshots.mjs`
(scale 1) and stored as WebP q85.

## 2026-10-18 — Full canvas re-export: 197 current screens

The owner supplied the current canvas export (chat artifact
`ded73220-d76b-426c-8ea2-57d74c2d8473`). This replaces the reference screen set
wholesale: 197 boards — tv 37, phone 53, tablet 11, desktop 40, web 30, simkl
26 — including the previously missing season menu boards (`D3TitleSeason`,
`M3SeasonSheet`), tablet and Simkl surface sets, offline fonts, the canvas token
file (`reference/canvas-tokens.json`), per-platform research notes
(`viptv-design-system/notes/`) and the TV focus/row-motion demo
(`reference/extras/tv-focus-and-rows.html`). Screens were rendered with the
export's `tools/screenshots.mjs` (Playwright, scale 1) and stored as WebP q85.
Naming changed to the canvas prefixes: `M3*` phone, `T3*` tablet, `D3*`
desktop, `W3*` web, `Tv3*` TV, `Sk*` Simkl; the previous export's short names
(`Desk*`, `Web*`, `Ph*`, `Tv*`, `Main`, `Title`) are retired. The 9 component
sheets remain from the 2026-09-23 export; where a sheet and a new board
disagree, the new board wins. Notable canvas rules now visible in the boards:
primary buttons are off-white (accent stays on progress, marks/logo and
toggles); hero art is a framed 16:9 card with a blurred ambient fill; sign-in
methods on every platform are browser, email code, password, another device,
IPTV provider (Xtream/M3U) or no account; the desktop title bar hides search
until a profile is chosen. `copy.md`, `components.md` and `decisions.md` still
describe parts of the previous export and need follow-up passes against the
new boards.

## 2026-10-18 — Remove the IPTV provider sign-in method

Sign-in never included an IPTV provider method in this specification (see copy.md
Sign-in): VIPTV accounts sign in with a username and password, a browser/device
flow, or use local mode. An implementation draft exposed "IPTV provider (Xtream
Codes login or an M3U playlist)" as a sign-in option on TV, phone and desktop;
it was removed to restore parity with the specified sign-in set. M3U and Xtream
remain available as Live TV source integrations in Settings, not as sign-in.
Additionally, password sign-in fields are labelled "Username" (matching the
account system and WebSignIn reference); the field never required an email
address.

## 2026-10-18 — Stremio import in the KMP web and phone clients

The owner approved moving IMP-001 into the KMP app for the browser build and
Android phone and tablet, behind an "Import from Stremio" settings entry after
Devices, with the full dashboard feature set on each. TV, desktop and local mode
have no import UI. Signed-in device sessions may import into their own selected,
unrestricted profile, including adopting Stremio add-ons, as devices can already
manage shared add-ons. Long verification steps get an honest busy message and no
short client timeout, and failed add-ons are identified on their rows. Flow,
copy and history rules are otherwise unchanged.

## 2026-10-11 — Remove the v1 backend surface

After the verified 2026-10-09 cutover, BE-002 drops the `client_update_required`
stubs for retired media/setup/organizer namespaces and the unversioned
`/api/addons` routes; both now answer as unknown routes. Add-on management is
`/api/v2/addons` only. Paired viewing devices with a selected profile may manage
the account's shared add-ons there, preserving the existing TV/Roku settings
behavior; parent restrictions still apply. No screens or copy change.

## 2026-10-07 — Actionable source startup diagnostics

NT-09 requires the measured native preparation stage to survive its first
deadline through FFI and asynchronous completion. Cache preparation, metadata,
initialization, local endpoint, typed control-network failures and retiring work
have distinct closed explanations. The existing recovery dialog includes the
validated diagnostic code. Media3 failures preserve their measured numeric code
and HTTP status where present. No dependency text or source identifiers enter
display/log data; recovery actions, focus and delivery authority remain intact.

## 2026-10-07 — Bounded native torrent piece cache

The owner approved rolling pieces for large native Android video inputs. NT-10
requires bounded retained bytes, large-offset/backward reads, exact-file authority,
independent grants and joined retirement. The aggregate 2 GiB ceiling remains;
large inputs reserve 256 MiB instead of full logical payload. Capacity failure
copy describes observed cache admission rather than source size. Existing
recovery actions and layout remain unchanged; Android decode evidence is separate.

## 2026-10-07 — Observed native playback failure explanations

Amend SRC-TORRENT-NATIVE-001 with closed observed reason codes and exact safe
copy for acquisition/metadata deadlines, full-torrent cache budget, storage/cache,
metadata/file mismatch, grant expiry, connectivity and codec support. NT-09
requires native/actual-WASM copy agreement and safe asynchronous preservation.
Unknown failures remain generic; deadlines never imply absent seeders. Existing
recovery, focus, layout and source intent remain unchanged. Adapter/engine facts
and device acceptance require their own evidence.

## 2026-10-07 — Organize plans and engineering documentation

Grouped implementation plans under `plans/` and architecture, playback, platform,
process and historical references under `docs/`. Added navigation indexes and
updated live document links, agent pointers and validation paths. Existing
behavior specifications, visual assets and immutable historical references
retain their locations and meaning; this reorganization does not advance client
design pins or establish new implementation evidence.

## 2026-10-07 — Proposed episode annotations implementation plan

Added EPISODE-ANNOTATIONS-001: native filler/recap badges and manual intro/outro
skipping backed by replaceable metadata adapters, followed by separately gated
general-media lookup, opt-in automation and optional media analysis. The plan
defines repo ownership, proposed versioned reads, identity/applicability rules,
budgets and acceptance. Normative geometry/canvas exports, provider permissions,
implementation, immutable adoption and device evidence remain pending.

## 2026-10-06 — Approved Android native torrent contract

Owner-approved SRC-TORRENT-NATIVE-001 for local Markdown ticket 01 closes
negotiation, native request/grant JSON, exact-index v1 VOD, metadata bounds,
public peer/DHT privacy, lease/revocation, independent grant capabilities,
authorization-epoch cache limits, acquisition/quiescence and archive-free gates.
BE-002, gateway exclusions and playback capability/recovery rules reference this
narrow Android exception. Existing UI, source/resume/history and gateway HLS
remain unchanged. Approval is for implementation only; immutable consumer
adoption, engine/backend/core/Android implementation and qualification remain
pending. No production activation or physical-device claim follows.

## 2026-10-02 — Proposed add-on torrent gateway sources

Specified SRC-TORRENT-GATEWAY-001 for gateway issue 15: existing account-owned
add-on discovery retains opaque source handles while opt-in authorized gateways
prepare torrent/archive HLS for web, desktop and Android. The draft defines
supported input normalization, file selection, capability/scope checks, private
source metadata, safe producer copy and lease cancellation. Native peer delivery,
progressive integration and qualification remain separate; review and adoption
are pending.

## 2026-10-02 — Narrow phone watched-caption wrapping

Clarified AND-EPISODE-WATCHED-001: the complete badge wraps below the episode
number when a narrow phone text column cannot fit both. Artwork and the
44 dp options target retain their geometry; neither label is ellipsized.
The 320 dp native fixture exposed the constraint before Android publication.

## 2026-10-02 — Android completed episode indicators

Specified proposed AND-EPISODE-WATCHED-001 for Android TV and phone episode
cards: a readable check and Watched badge beside the episode number uses the
current profile's saved completion fact. Partial progress retains its bar,
completed episodes omit it, and updates cannot leak across profiles or recycled
cards. Rendering and device acceptance remain pending.

## 2026-10-02 — Website player Fit / Fill

Specified WEB-PLAYER-FIT-001 for the responsive website player. Fit shows the
whole video; Fill crops it to cover the viewport. The accessible toggle beside
Fullscreen applies to HTML video and MediaBunny canvas without changing the
playback session. Phone/desktop browser evidence and device checks are pending.

## 2026-10-02 — Android TV media rows reach the right edge

Specified AND-TV-ROW-EDGE-001: horizontal media card rows, including Popular
movies and Details episodes, reach the native Android TV viewport's right edge
with room for the focus ring. Header/text safe insets and card geometry remain;
TV-web retains its 1824 px bound. Android implementation and device evidence
are pending.

## 2026-10-02 — Android TV episode-number jump

Specified AND-EPISODE-JUMP-001: a compact chip beside the season badge opens
native numeric input and jumps to an exact episode in the current season by
scrolling and focusing its card. Invalid input stays editable; cancellation
preserves the row. Playback and hero Play/Resume remain unchanged. Android TV
implementation and device evidence are pending.

## 2026-10-01 — Native Android TV keyboard

Specified AND-KEYBOARD-001: Android TV uses its native device input method in
Search and text-entry dialogs, preserving catalog shelves, masked parent PIN,
Done/Cancel, keyboard-first Back and field/result return focus. Other TV
platforms retain their keyboard UI; native acceptance remains pending.

## 2026-10-01 — Distinct source producers and truthful outcomes

Specified SRC-PROVIDERS-001: source filters retain each observed configured
producer's identity and name, including zero-result and safe failed add-ons.
The picker explains unsupported formats and keeps partial playable rows usable.

## 2026-10-01 — Continue Watching episode source return

Specified CW-SOURCE-BACK-001: cancelling an episode's source picker from Continue
Watching opens its parent show details and Back restores the originating card.
Android and React/SolidTV implementation evidence remains pending.

## 2026-10-01 — Source picker descriptions and discovery status

Specified SRC-OVERFLOW-001 for Android phone/TV and responsive React/SolidTV:
every source description uses a two-line fixed window with focus/hover overflow
motion and reduced-motion fallback. Discovery shows a visible spinner and status
through partial results. Implementation and device evidence remain pending.

## 2026-09-30 — Android phone presentation and player track menus

Specified AND-042 for design issue 6. Phone Home now opens on the rounded hero,
the bottom navigation shows icons only, and cards carry minimal captions.
Catalog shelves are headed by content type, phone Home shows live channels as
logo tiles, and the bar is 6dp with lifted progress. Loading uses skeletons.
Phone and TV player audio/subtitle menus follow PhPlayerSubs and TvPlayerSubs.
Only AND-038's Home header remote entry changes; other TV geometry is
unchanged. Emulator and device evidence remain separate.

## 2026-09-30 — Canvas source, reference provenance and repository status

Recorded the VIPTV Redesign canvas as the visual source for the redesign beside
its committed `viptv-design-system/` export. Added `reference/FILES.json`
(SHA-256 and canvas-export source for all 453 reference files), verified by
`scripts/validate.py`. Clarified that canvas renders are allowed design
artifacts while app/device captures stay forbidden. Updated docs/architecture/REPOSITORIES.md
with current status, design-pin mechanism and specs for every repository,
including core, playback-gateway, workspace and desktop. No behavior change.

## 2026-09-30 — Android silent foreground identity validation

Specified AND-041 for Android issue 4: stable authenticated phone/TV presentation
during bounded foreground validation, coalesced refresh, actionable recovery,
explicit revocation and cancellation. Existing background-stop, exact-source
absolute Resume, native playback policy, geometry and assets remain unchanged.
Actual authenticated media and per-device/visual evidence remain required.

## 2026-09-30 — Bounded bidirectional admin VOD matching

Specified ADM-002-VOD-WINDOW for web issue 5: three retained title pages,
automatic reverse reload, complete owned-provider selection, scoped cancellation,
retry and dialog Back/scroll/focus restoration. Keeps ADM-002 tokens and row
geometry. Synthetic encrypted 100k-title HTTPS and per-viewport evidence remain
required; this design change alone establishes no rendered or device acceptance.

Review clarification: idle/failed dialogs dismiss without saving; a submitted
save retains the existing disabled-dismissal state until completion or a bounded
30-second timeout. A browser Back cannot undo an already submitted server write.

## TV-only LightningJS renderer migration proposed — 2026-09-24
Authorized a staged replacement of the React TV renderer and custom D-pad focus registry with one LightningJS Blits UI for Tizen, Vizio and LG webOS. The 1920×1080 current TV output and behavior are the 1:1 migration baseline; the pinned design images remain a separate design-parity reference. Phone web, responsive web and Tauri desktop retain their React entry. TV launchers remain on the existing renderer until matched-content pixel comparisons, remote flows and platform checks qualify the new entry. See docs/platforms/TV_IMPLEMENTATION.md. No parity or device claim is made by this spec update.

## VIPTV design system — 2026-09-23
Adopted [viptv-design-system/](viptv-design-system/README.md) as the single visual design for phone, desktop (Tauri), web and TV: `tokens/tokens.json` (source of truth), component rules, copy, settled decisions and reference screens. Removed the former visual layer (`tokens/`, `scripts/gen-tokens.mjs`, `specs/visual/`, RESPONSIVE_UI/PRODUCTION/VIPTV_ALIGNMENT, DESKTOP_LAYOUT, TV_WEB_UI_REBUILD, ANDROID_UI_REBUILD, TV_CANDIDATE_2026_09_12); they remain in git history. Behavior contracts under `specs/behavior/` are unchanged.

## Initial extraction — 2026-09-12
Captured the Roku baseline at vynxc/viptv@7d6b413 and established design-first cross-platform governance. This changes repository ownership, not Roku behavior. Android-only imports and proposed platform adapters are tracked separately from current Roku behavior.

## Baseline precision audit
Added exact dynamic guide geometry, search debounce/focus/partial-failure behavior and server-owned queue completion/cache rules. These clarify existing behavior without changing it. Source citations use the published split runtime snapshots.

## TV platform implementation
Authorized Android TV Compose and one shared Tizen/Vizio React frontend, with platform playback modules and design-based visual/remote testing. The baseline UX is preserved; host exit and on-screen keyboard equivalents are documented in docs/platforms/TV_IMPLEMENTATION.md.

## 2026-09-12 TV implementation candidate

Added the Android TV/shared Tizen-Vizio implementation checkpoint and owner-requested deferred joint testing. No Roku behavior or visual contract changed.

## 2026-09-12 — Resume identity extraction correction

Corrected the behavioral contract from addon plus human source name to addon plus nonempty server-authored source fingerprint. `Util.brs:45–59` at the frozen Roku revision already requires fingerprint equality. This repairs an extraction error; it does not change Roku or introduce a new UX. Added same-name/different-fingerprint and legacy missing-fingerprint acceptance cases.

## 2026-09-13 — Shared TV-web rebuild and design synchronization

Authorized the Roku-matching presentation replacement for the shared Tizen/Vizio frontend. TV_WEB_UI_REBUILD.md indexes complete screen/state acceptance against the existing normative visual and interaction specs without duplicating geometry. docs/process/DESIGN_SYNC.md defines immutable design adoption, vendored snapshot/asset integrity, separate freshness checks and per-platform parity evidence. Figma-first authoring is proposed for a future explicit adoption decision; the versioned design repository remains authoritative. No completed visual or device acceptance is claimed here.

## 2026-09-13 — Rail and action alignment extraction precision

Corrected the rail origin, row spacing and V-mark geometry from frozen Roku MainScene.xml, and made ActionRow horizontal/vertical centering explicit for Settings. These are source-backed extraction corrections, not Roku changes. Documented the shared TV-web existing source-quality filter as a retained implementation adaptation with explicit acceptance and parity limits; no owner-approved exception or completed parity is claimed.

## 2026-09-13 — Shared TV rebuild delivery

Recorded the shared React replacement, scoped 43-unit/49-browser validation, Settings/Search comparisons, source-filter difference, and immutable sync/PR workflow in TV_WEB_UI_REBUILD.md (removed; see git history). Physical TVs and other matched-content visual states remain pending.

## 2026-09-14 — Responsive history and populated-card corrections

Specified RUI-023 in RESPONSIVE_PRODUCTION.md (removed; see git history): actual page history and return context, top-left Back, OLED in Settings, direct live-channel activation, real Continue Watching semantics, stacked hero focus stability and contained live logos. These are owner-requested corrections under implementation; browser and hardware results remain separate evidence.

## 2026-09-17 — Shared platform matrix and playback consolidation decision

Recorded the accepted platform matrix (shared tv-web UI for web, Tizen, Vizio and desktop; Android keeps its own UI; no transcode on Android and desktop, probe-first on web, native-preferred on Tizen, managed-allowed on Vizio), the WebCodecs-not-WebAssembly browser gate, the verified absence of a deployed Vizio cast receiver, and the decision that tv-web's player stack becomes the canonical implementation moved into the video package while video's guest-js backends are replaced. No behavior changed; Roku remains the frozen baseline. See [docs/adr/0003-shared-platform-matrix-and-playback-consolidation.md](docs/adr/0003-shared-platform-matrix-and-playback-consolidation.md).

## 2026-09-18 — Desktop-first layout specification
 
Recorded the desktop shell decisions: a non-expanding left sidebar, no max
width with a window minimum instead of mobile breakpoints, hover/focus card
affordance, a hero with its own catalog-mix data decoupled from Continue
Watching, and card selection navigating directly to the info page instead of
mutating the hero. The layout shares tv-web components per the
shared-platform matrix; implementation is tracked separately.

## 2026-09-19 — Desktop frameless titlebar and sidebar refinement

Specified the integrated 30px desktop titlebar spanning the full width of the
window with isolated drag regions and no-drag button isolation, a 54px compact
left sidebar anchored beneath the titlebar, and scrollbar slot containment
starting beneath the header.

## 2026-09-20 — Desktop window decorations, player overlay, and selector UX

Specified frameless Wayland window resizing via 8-zone directional handles and
native outline/rounding (`10px`), titlebar focus elimination (`tabIndex={-1}` and
transparent focus override), back navigation in desktop header, windowed player
titlebar retention with fullscreen toggle, 2.5s player controls timeout, grey
buffered seekbar progress, live TV mute toggle semantic, sleek anchored audio and
subtitle popup cards with active track indicators, fixed 44x44 action buttons, and
compact 60px live TV channel rows.



## 2026-09-21 — Proposed local addon mode contract

Added [docs/archive/LOCAL_MODE.md](docs/archive/LOCAL_MODE.md) proposing account-free operation of the shared viewing client from an on-device addon registry: build-level availability (never in the backend-hosted flavor), sign-in-screen entry, a versioned registry schema with install/remove/error states, discover reuse of the RUI-030 hierarchy with the shared negotiation rules, direct-first playback without server sessions, and privacy rules treating manifest URLs as credentials. Watch-state is explicitly out of scope. Status: proposed; no adoption is claimed for any platform.

## 2026-09-21 — Local addon mode schema amendment

Amended docs/archive/LOCAL_MODE.md LM-002: the registry stores `nextOrdinal` and each addon a stable `ordinal` (a monotonic install counter, never reused) so addon selection survives restarts and removals. No other behavior changed.
## 2026-10-02 — AND-043 Title source summary

Specify Android Title discovery lifetime, shared Core ranking, safe source summary
copy and manual-picker adoption, with empty/failure/cancellation acceptance. The
TvTitle positive-progress WATCHING marker now has explicit state semantics and
geometry; completed episodes retain the existing Watched badge. Proposed scope
for design#6; emulator and physical parity remain independently unverified.
