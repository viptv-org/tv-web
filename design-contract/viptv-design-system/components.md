# Components

Each section gives the rules first, then sizes per platform, then the states that are drawn on the component sheets (`reference/components/CmpPhone1-3`, `CmpDesk1-3`, `CmpTv1-3`). The sheets come from the 2026-09-23 canvas export; the 2026-10-18 screen boards in `reference/screens/` are newer. When a board and a sheet disagree, the board wins; this file needs a follow-up pass against the new boards.

Platform keys: **P** = phone, **D** = desktop app and web, **T** = TV.

**Native Android TV and Fire TV (proposed).** For buttons, pills, segmented
controls, filters and action rows that turn off-white on focus, the fill
and contrasting ink show focus. Omit the additional focus ring in the TV
rules below. Keep the same shape, size, selection marks and pressed state.
Cards and controls that rely on an outline keep it. The
[seek thumb](../specs/behavior/player-playback-controls.md#native-tv-seek-bar--play-tv-seek-001)
shows focus on the timeline.

---

## 1. Buttons

**Rules**
- There is one accent **primary** per screen. TV has no accent buttons: the primary action wins by its position and by getting default focus.
- The **pill rule**: radius = height ÷ 2.
- Kinds: `primary` (accent fill, `on-accent` text), `secondary` (surface-3), `light` (off-white fill, `on-light` text), `outline` (transparent, 1 px 0.14 line, secondary text), `destructive` (surface-3 fill, danger text), `quiet` / text link.
- Weights: primary 700, others 600. All TV buttons are 700.
- Icons: P 20, D 18, T 28. The Play icon is a filled triangle.
- **Room on both sides (T, proposed, TV-BUTTON-ROOM-001):** a TV button that is wider than its content centres the icon and label together, so both sides have the same room. This covers **Play** on Home (at least 220 × scale wide), **Play** and **Resume** on a title (at least 260 and 420) and the calendar's button (at least 300). A **Resume** that also shows the time left puts the icon and label at the start and the time at the end, each at the side padding. The spinner takes the icon's place and size, so neither the button nor its label moves while the play is pending. A settings or list row that fills its column still starts at the left. The boards `Tv3Home`, `Tv3HomeToRows`, `Tv3Movie`, `Tv3Sources*` and `SkTvCalendar` draw these buttons with the label at the left; this rule replaces that.

| | P | D | T |
|---|---|---|---|
| Height | 54 (58 on title detail) | 48 | 72 (small pill 52) |
| Text | 17 primary / 16 | 16 | 26 |
| Side padding | 22 | 22 | 34 |
| Icon-only | 54 round | 48 round | 72 round |

**States**
- Hover (D only): secondary / destructive move to surface-4, the primary brightens 8%, light goes to pure white, outline / quiet get a 0.06 white wash.
- Pressed: scale 0.97. The primary darkens to 90%, secondary / destructive move to surface-2, light goes to `#DDDBD6`.
- Keyboard focus (D): `0 0 0 2px bg, 0 0 0 4px text-primary`. Never accent.
- TV focus: off-white fill, `on-light` text (destructive: `#B42318`), 4 px white ring and 0 24 60 shadow. Geometry stays fixed.
- TV unfocused: white at 0.12. TV pressed (OK held): `#DDDBD6`.
- Disabled: opacity 0.4. A switched-off destructive button also drops its danger colour (proposed) and looks like any other switched-off button. The danger colour means that a press works, so it stays only while the button's own action is running.
- Loading: a spinner replaces the icon and the label reads "Saving…" / "Signing in…".
- **TV, read-only (proposed):** a row, card or button in a list keeps its place in the D-pad path when the viewer may not use it. It takes focus and does nothing on press: only the action itself is dimmed, and what the row says reads in full. The remote is the only way to scroll a TV page, so a list whose rows cannot take focus cannot be read past the first screen.

**Special buttons**
- **Favourite (icon-only toggle):** the star is an outline in the control's own ink while the channel is not saved and a filled star in `accent` once it is, so the state reads without the label. The label names the action — **Favourite channel** / **Remove favourite channel** (`copy.md` §Live) — and **Saving…** replaces it while the write runs.
- **Split button (D):** Play plus a chevron that opens the source drawer. Each half hovers separately, and there is one focus ring around the pair.
- **TV source pill:** quality badge + provider name ("1080p LordStreams"). It opens the source panel.

---

## 2. Chips and segmented controls

**The single filter pattern (FILTER-CHIP-001).** The dropdown chip and the choice list it opens (§5) are the one way a page filters, on every platform and on every page that filters: Browse / Discover / Movies / Series / Anime, Live, Calendar, My List and the source picker. Status: implemented on phone, tablet, desktop and web in app#117 ([app#130](https://github.com/viptv-org/app/pull/130)) and on TV in app#121 ([app#148](https://github.com/viptv-org/app/pull/148), `90d6e47`). Live and Calendar use the shared row in app#172 (`6234c3eacf30f8c1c12de1c0daa1af1aeabeca6b`) and app#302 (`7731d46c9f268e8f29d33a6ecb2b844ab23b5e96`). The Live row reads "Group: All · Source: [feed] · Favourites"; Calendar reads "Type: All · Shows: Your shows · ‹ [Month Year] › · Today". That is one row on tablet, desktop and TV. On web and desktop with the month grid, the arrows move into the grid header. On P the month bar is a row of its own above the filters. Type offers All (default, TV, anime and movies together), TV, Anime and Movies. Shows defaults to Your shows (the profile's library, My List and Continue Watching) and offers All. When nothing from the viewer's list releases in the visible week, show every public release with "Nothing from your list this week — showing all releases." above the list; keep the chosen Shows value so either option remains reachable. The month bar is ‹, the month label, › and **Today**. The arrows are icon-only action chips named **Previous month** and **Next month** for assistive technology, and each moves one month. The label is 15 sp bold primary text, centred in a minimum width so the arrows never shift between months. At the ±12-month ends an arrow is disabled in place, never removed. **Today** returns to the current month and day, and it is filled while another month or day is shown. A server without month support keeps the week actions (Previous week · This week · Next week, then the range). TV also composes the same row in place of its retired Catalog + Filters chips, applied-chip strip and "Show results" full-page surface: Browse reads "Catalog: Popular · Sort: Required · Genre: Any · Languages: Any · Free only · Search: Any", My List "List: My List · Type: All · Sort by: Last watched · Status: Any · Genre: Any" and the source picker "Quality: All · Source: All sources". Only the container the list opens in differs there (§8).

- **One bar, one row.** The top of the page holds one horizontal, scrolling row of dropdown chips, one per filter ("Genre: Any ⌄", "Sort: Popular ⌄"), 8 px apart. The catalog chip (or My List's list chip) comes first, then a group divider when facets follow, then one chip per facet. A **Clear** chip ends the row while any filter is set. On a browse or list page the row pins above the grid and scrolls sideways; a wheel over it scrolls the row, not the page.
- **The phone Calendar pins the month bar.** On P the month bar (‹ [Month Year] › · Today) is pinned under the page header. Below it, the filter row (**Type: All · Shows: Your shows**, with **Clear**) and the day strip collapse as the release list scrolls down and come back as soon as it scrolls up. Taps and jumps to a day never collapse them. The rows are 8 dp apart. Jumping to a day puts that day's heading at the top of the list, including the month's last days. Tablet, desktop and T keep one row, filters first, then the month bar. With the month grid (desktop and web at 880 dp and wider), the grid header reads ‹ [Month Year] › with **All month** at its end, and the control row keeps the filters and **Today**, so the month label appears once ([app#249](https://github.com/viptv-org/app/issues/249), [app#1058](https://github.com/viptv-org/app/issues/1058), [app#1457](https://github.com/viptv-org/app/issues/1457)).
- **A chip opens its list** (§5): the anchored popover on D and tablet, the bottom sheet on P (§8), the right panel on T. A list with more than 8 rows, "Any" included, adds a search field at its top; that field takes focus on pointer layouts only, so a phone sheet never raises the keyboard by itself. A multiple choice uses checkboxes, stays open and respects the provider's cap (`maximum_selections`); at the cap the unticked rows are disabled. A single choice ticks, reads "Current" and closes.
- **Picking applies immediately.** There is no "Filters" toggle, no second filter panel and no Apply or "Show results" button.
- **Every shape is the same chip.** A set of 2–3 options is the chip, never segments. An on/off filter is a chip that toggles, with a check while on. A text, number or date filter is a chip whose list holds one field and applies on Enter, or Done on a soft keyboard; a set value leaves an "Any" row that clears it.
- **Filled means changed.** A chip is filled (surface-3 with a 0.22 border and primary text) while its value differs from the page default, and unfilled (transparent, 0.10 border, secondary text) while it is at the default. A catalog or list chip always has a value, so it is never filled.
- **Clear resets the filters, not the page.** Browse keeps the chosen catalog and drops every facet; My List keeps its list and returns to the default query; the source picker clears Quality and Source; Live returns to Group: All, Source: [feed] and Favourites off; Calendar returns to Type: All and Shows: Your shows without changing the selected month.
- **Live's channel search.** Live carries the page's search field above the chip row — the §4 search field at the page gutter, capped at 460 wide off phone — and it filters as the viewer types, asking the server for the same source and group with the term. On T the field is the first stop of the chip row (the §4 TV text field), so Left from **Group: All** reaches it and Down leaves it for the selected-channel panel ([LIVE-TV-001](../specs/behavior/live-native-tv.md#tv-grid-guide)). A term that matches nothing draws the page state block with **No channels match your search.** and **Clear search**, and the chip row stays visible. It is not a chip: no value of it is a filter the row reports.
- **Live and Calendar actions.** Live's Group and Source chips open their choice lists; Favourites toggles in place. Calendar's Type and Shows chips open their choice lists. Each month action applies immediately and leaves focus on that chip while the row remains visible. Returning from a release restores the same month, filters and focused release. Acceptance: All Type shows TV, anime and movie releases together; Your shows shows matching profile releases; an empty matching week shows all public releases and the fallback line while retaining Your shows; Shows switches between both values; Clear restores All + Your shows and keeps the week. Previous month and Next month each load their month, Today returns to the current month and day, an arrow at a ±12-month end is disabled in place, and return navigation restores the prior selection. Failed reloads retain the chosen range and filters beside the error line.
- **Applying reloads from the first item.** A failed reload keeps the bar, the chosen values and the rows already shown beside the page's error line. An empty result keeps the bar and offers the page's clear action ("Clear all filters" on Browse).
- **Return keeps the filters.** Coming back from a title or playback returns to the page with the same values, so the bar still shows them.
- **Closing returns to the chip** that opened the list. On P the ×, the scrim and Back close only the sheet; on D, Escape or a click outside close only the popover. On T the panel has no close button: Back, Escape, the scrim or a pick close it and the remote lands back on the chip that opened it, with the page and its applied values untouched.

This supersedes the segments-or-dropdown threshold of app#57 / app#59 (`useSelect`: more than 5 options, or labels over 30 characters), the applied-chip strip and the phone "Filters" toggle, the canvas dictionary §A3 table's segmented-control and removable-applied-chip rows and its whole TV column, and the `W3Browse` board's filter rail with its facet segments, toggles and segmented type chips. The reference files still document those retired forms until the canvas is re-exported. TV's retired filter surface is the last of them: `Tv3Movies` and `Tv3MoviesCatalogs` still draw the Catalog + Filters chips and the applied-chip strip, `Tv3MoviesFilters` and `Tv3MoviesFilterText` the full-page facet surface with "Show results", and `Tv3MyList` the type segments and Sort pill of the old My List header (the drawer that header opened had no board; it was self-designed, and app#121 deleted it).

**Chip geometry and states**
- **Filter chip:** unset = transparent with a 0.10 border and secondary text. Set = surface-3 with a 0.22 border and primary text. P 44 tall, D and tablet 40, T 56 × scale.
- **Clear chip:** an action, not a filter: no border, an × and the word in secondary text, in the row's own chip geometry.
- **Dropdown chip:** "Genre: Any ⌄". "Genre: " stays secondary; the value is secondary while it is the default or "Any" and primary once it is set. Pill radius, 14 sp (P) / 13 sp (D) semibold text, a 14 chevron. The chip is as wide as its full text, up to the room its parent gives, and never ellipsizes: in a column the value wraps and the chip grows taller with the same corner radius; in a horizontally scrolling filter strip it stays on one line at full width.
- **Required chip:** an unset required chip reads "Genre: Required" in its value slot and offers no "Any" row; app#130 draws no separate "Required" tag. An empty required filter shows the empty state "Choose the required filters to browse this catalog."
- **Catalog chip:** always reads "Catalog: [name]", for example "Catalog: Popular". A row carries its add-on name on the right when that differs from the catalog name, which tells apart two add-ons' "Popular".
- **Quality and source chips (source picker):** "Quality: All ⌄" and "Source: All sources ⌄". Each row carries its source count in tertiary text on the right ("1080p 5"), and the clearing row carries the total ("All 12").
- **Segmented control:** a surface-1 track with 4 px padding. The selected segment is an off-white fill with `on-light` text. P 44 (full width), D 40. It never filters: it only switches modes inside one control, such as the phone remote's Buttons / Swipe (§11). Every label reads in full at 360 dp and at the text size the system asks for (P and D, proposed): the segments share the room by the length of their labels, with the side padding going from 20 down to 8; when that is not enough the labels wrap between words, and when a single word does not fit the segments stand under each other at full width. A label never ellipsizes, breaks inside a word or shrinks.
- **Group divider:** a 1 px × 20 vertical hairline with 4 px either side, between the catalog or list chip and the facets.
- **Motion:** a chip's fill, border and text change over 120 ms (`motion.response`); the chip never moves or resizes, and its list opens with its container's motion (§8, [MOTION-001](../specs/behavior/motion.md#4-opening-and-closing-sheets-drawers-popovers-and-filter-chips)).
- **TV:** 56 × scale tall with 22 × scale text, 24 × scale start and 20 × scale end insets, a 22 × scale chevron and at most 420 × scale wide. A chip is a focus stop in the row: focused it takes the off-white focus fill with dark ink, "[Title]: " in `on-light` at 0.62, and the board's 4 px ring drawn outside it; a set but unfocused chip is surface-3 with the 0.22 border, the same as P and D. The row reserves the outside ring's room so scrolling never clips it at either end. The "Clear" action chip is a focus stop too, with no border and no fill until it is focused.

---

## 3. Badges and indicators

- **Quality badge:** "1080p", "4K", "SD". 4 px radius (D) or 8 px (T), with a 0.16 white fill.
- **LIVE:** red `#FF5A4E` is used only here, and only as the badge's dot. One glass badge, on every layout: `bg` at 0.72, a 6 px dot in `#FF5A4E`, then the word **LIVE** in `text.primary`. There is no solid red block: white at 11/700 reads 3.9:1 on the red the app used to fill it with and 3.1:1 on `#FF5A4E`, and the glass grounds the word at 7.3:1 over a flat white frame and over the brightest artwork. Geometry: 6 radius, 8 × 4 padding, a 6 gap after the dot; the label is 11/700 on P and D and 18 × scale extrabold with 1.08 × scale tracking on T, the dot 6 or 9 × scale. It is one component wherever it draws: the Live preview on every layout, a TV channel card's art and a TV search result. It marks only the programme that is on air: the Live preview draws it, with the progress bar and "[N] min left", while `now` is inside the programme, and reads "Starts at [time] · [N] min" before it and "Ended" after it (`copy.md` §Live, LIVE-PREVIEW-001). The word is measured against the badge's own fill (§14). A card's own **LIVE** tag — the add-on's word in the badge row beside "1080p" — is dropped wherever the glass badge is drawn, so a surface never says it twice; the row keeps every other tag.
- **UP NEXT** and **WATCHING:** uppercase eyebrow badges on episodes.
- **Android completed episode (proposed, AND-EPISODE-WATCHED-001):** a noninteractive check + `Watched` pill beside the episode-number caption on TV and wider phone layouts. On a narrow phone text column, wrap the full badge onto the next caption line when the complete episode number and badge cannot fit together; retain their reading order and never ellipsize the badge or episode number. Keep existing artwork and the 44 dp episode-options target. Use surface-3 ground and text-primary, accent check, pill radius, height 32 px on TV or 24 dp on phone, 8 px/dp horizontal padding and 4 px/dp icon gap. TV text is 18 px with a 20 px icon; phone text is 11 sp with a 14 dp icon. Render only the current profile's authoritative `watched=true`; no local completion percentage threshold. Completed cards omit the partial-progress bar; incomplete cards retain it. Preserve artwork, title, card geometry and remote focus behavior. Include `Watched` in the card's accessible content without another focus stop. Missing or failed progress has no completed badge; a false fact removes it. Lazy-card reuse and profile switching cannot retain another episode/profile's badge.
- **Watch-activity status badge (proposed, [TRACK-CONSENT-001](../specs/behavior/tracking-addon-consent.md)):** the non-interactive status label on a tracking add-on's list row and in its details/Manage panel. Active **Receives your watch activity** uses a pill on `surface-3` with `text.primary` text (no accent fill or accent icon); muted states — **Not sharing watch activity**, **Watch activity paused**, **Off for this profile**, **Off for kids profiles**, **Off — Simkl is linked** — use a transparent pill with a 0.14 hairline border and `text.secondary`. P/D/tablet: 24 dp tall, pill radius, 8 dp horizontal padding, 12 sp semibold on one line. T: 32 × scale tall, 10 × 14 dp padding, 18 × scale text, never a focus stop. It sits beneath the add-on name on its own line, wraps the row taller when a long name or label needs it, never ellipsizes, and its visible text is included in the row's accessible name/description without a separate focus stop. Full state table and copy: `copy.md` § Watch-activity tracking add-ons.
- **Best match:** an accent eyebrow on the first source row of the **Best matches** group (proposed, SRC-BEST-MATCH-001; previously specified as the first source row).
- **Progress:** P/D 4 px (3 px on small tiles), T 6 px. The track is white at 0.22 and the fill is accent. The player timeline's track is white at 0.16 with the buffered range at white 0.32, so the played fill stays distinct with every accent, Silver included.
- **Accent swatches:** the Display page's **Accent colour** picker (ACCT-SPLIT-001 § Display). P/D: six round swatches in `accent.options` order, each a 44 target and keyboard focus stop, 8 apart; a swatch fills 40 of its target and the current one draws a white 2 ring at the target's edge with a 3 gap around a 34 fill. The current name sits at the end of the **Accent colour** label row in `text.secondary`. T keeps the row's inline swatches (44 × scale, 18 apart, the current one ringed white with a dark gap) and cycles on OK.
- **Live dot:** 8 px, or 12 px on TV.
- **Carousel dots:** the active dot is an 18 × 6 pill, the others are 6 × 6. Premiere uses thumbnails in their place.

### Premiere on Home — HOME-PREMIERE-001

**Proposed for TV, TV Web and wide desktop/web.** Keep phone and tablet
presentations, Details and the focused shelf summary unchanged. Use the
existing featured titles, order, timing and pause/return rules. Scope all
images to the current profile and slide. No new catalog calls.

On the 1920 × 1080 TV canvas, retain navigation and the first shelf. Place
the backdrop toward the right, fading into the background at the left,
top and bottom. Keep faces bright. Align copy at x 96. Fit the transparent
logo to 680 × 172 above metadata, badges, rating and two lines of synopsis.
Use the readable title fallback. At y 662 show a 76-high Play pill, My List
pill with plus or check, and round info control. Grow copy upward for larger
type. A press, long hold, Back, and Up/Down from the actions keep their
existing destinations. Exactly one action shows focus.

Show up to five landscape previews at the lower right, ending at x 1824.
Inactive tiles are about 148 × 84 with 14 gaps. The active tile is about
164 × 92 with a progress line at the bottom. These indicators add no new
D-pad stops. Omit them for a single feature. Main artwork takes priority.
Keep preview decodes small and give missing art a fallback. Preserve title
and controls on errors. Allow the text and preview row to reflow at smaller
desktop sizes. Verify a long synopsis, wide and tall logos, absent art,
busy/saved/retry states and navigation from the hero to a shelf and back.

**Standalone carousels.** Double Feature pairs a large selection with a
peek at the next card. The Lineup places a selected item beside a short
vertical list. Filmstrip expands one selection among narrow poster panels.
They are independent building blocks with their own navigation and host
actions. No Home placement or hero selector is implied.
- **Spinner:** 12 (P/D) or 18 (T). The track is `#45454B` and the arc is accent. The one exception is the pull-to-refresh indicator (§9, REFRESH-PULL-001).
- **Buffering ring:** 48, centred over the video.
- **Key hints:** D uses `kbd` keycaps. T uses a legend: bottom-right, keycaps with a 2 px 0.28 outline and radius 10, for example "OK Select · BACK Close".
- **Status words (TV player):** PLAYING / PAUSED / BUFFERING / LOADING, 20/700 with +0.1em tracking.

---

## 4. Inputs

- **Text field:** surface-1 with a hairline border. P 54 tall with radius 16, D 48 with radius 12, T 80 with radius 20 (0.07 fill). Focus raises the border to 1.5 px at 0.22 and shows an accent caret. D also adds the keyboard ring. Error = a 1.5 px danger border plus an inline error line (an alert icon and danger text).
- **Password:** masked, with a show / hide eye button.
- **PIN:** 4–8 boxes (the drawn example has 6). Filled boxes show a dot, the active box shows the accent caret, and errors turn the boxes' borders danger. Error copy: "Incorrect PIN. Try again." / "Enter a 4–8 digit parent PIN".
- **URL field:** monospace value. Errors: "Enter an HTTPS manifest URL." / "That does not look like an addon URL." / "This addon is already installed."
- **Server address field:** label **HTTPS server address**; every server-address field validates the same way and reports one inline error, "Enter an HTTPS server address, without a page path.", for a non-HTTPS address, a page path, a query or fragment, or embedded credentials (`copy.md` §Server address).
- **Search:** P is a pill field docked above the nav, with a fade behind it. D has a title-bar search (460 × 30, radius 9, "Search movies and series", a clear button once there is text, no shortcut hint) and a page search on web. T has a field with a caret plus the on-screen keyboard; native Android TV uses its device IME under AND-KEYBOARD-001.
- **TV text entry:** Android TV uses a native editable field and device IME with Done/Cancel (AND-KEYBOARD-001); the app renders no character or PIN key grid. Other TV platforms use the full-screen design: the field on the left, the keyboard on the right (a–z, 0–9, `: / . - _ @`, Aa, Space, Delete, Done, Cancel). Digits use the **PIN keypad** (1–9, ⌫, 0, Done, Cancel).
- **Android TV episode jump (proposed, AND-EPISODE-JUMP-001):** a compact `Episode #` chip ends the season strip above the lazy episode row, after every season badge; Right steps the seasons and then reaches the chip, and Down from any badge enters the episode row. It opens a native numeric-input dialog; a successful exact current-season match scrolls to and focuses the card. See [episode-number-jump.md](../specs/behavior/episode-number-jump.md) for input, error and Back rules. Roku and TV-web keep their existing episode controls.
- **Android TV horizontal media rows (proposed, AND-TV-ROW-EDGE-001):** Home, Search, library and Details episode card viewports extend to the right TV viewport edge, retaining each row's small content and focus padding. Row headings and other text keep the right safe inset. See [android-tv-media-rows.md](../specs/behavior/android-tv-media-rows.md) for geometry and focus bounds; this does not alter TV-web's 1824 px final-card bound.
- **Code field (proposed, ACCT-SEC-001):** the 6-digit authentication code is one text field, not six boxes: numeric keyboard, `autocomplete="one-time-code"` on web, monospace digits at +0.2 em, the text field geometry above. Pasted spaces and dashes are dropped; six digits submit once; a wrong code clears the field and keeps focus. Rules in [account-and-profile-settings.md](../specs/behavior/account-and-profile-settings.md#code-field).
- **Secret display (proposed, ACCT-SEC-001):** a recovery code or an authenticator setup key is selectable monospace `text.primary` on surface-1 (radius 12, 16 padding) with a copy action under it, grouped in fours for a setup key. Screen readers spell it character by character; the page is excluded from screenshots where the platform allows.
- **Toggle:** 52 × 32 (T 72 × 42). On = accent track. Off = surface-3 (T 0.2 white). Disabled = 0.4 opacity.
- **Watch-activity consent control (proposed, [TRACK-CONSENT-001](../specs/behavior/tracking-addon-consent.md)):** at install and re-consent this is a checkbox row — a 44 dp tap/click target with the box, the label **Allow this add-on to receive what this profile watches**, and the explanation/upgrade line below it — unchecked on every open, retry, profile switch and manifest change. It is never prechecked or remembered. While it is unchecked the primary add-on install/re-consent action stays disabled (opacity 0.4) and the disabled hint sits inside the block. The native-overlap opt-in **Send watch activity to this add-on as well** is a second checkbox in the same block, also unchecked by default; the warning above it is static text, not another control. On TV the row is one D-pad focus stop (OK toggles; focus ring uses the standard TV focus treatment) and Back/Cancel leaves without saving; the install action cannot be focused as enabled until the required box is checked. In add-on details the same permission is the shared §4 switch row with the label as its accessible name, its note as description, optimistic change and inline error with **Try again**. A kids profile shows the note in place of the checkbox/switch; a read-only session shows no active control.

---

## 5. Selection and settings rows

- **Choice list:** the list a filter chip opens (§2). The current value shows a check and "Current". Unavailable options read "· unavailable" in tertiary text and cannot be selected. A multiple choice ticks checkboxes and disables the unticked rows once the cap is reached. More than 8 rows adds a search field that filters as you type ("Search genre") and reports "No matches for [text]" when nothing matches. On TV the same rows are the right panel's focus stops: focus opens on the current option (scrolled into view), the D-pad walks the rows, Up reaches the search field past 8 rows, and OK or Enter picks. A single choice reads "Current" and closes the panel; a multiple choice stays open and keeps the remote in the panel. Each row keeps its radio (single) or checkbox (multiple) role, and the panel's title is its heading.
- **Radio rows:** used for settings choices such as Subtitle size (Small / System default / Large).
- **Settings group:** a surface-1 card with rows split by hairlines. Each row is icon + title (+ note) + value + chevron. Values never wrap. Rows that hold a toggle have no chevron.
- **Destructive row:** danger text, for example "Sign out" or "Remove addon".
- **Section nav (D settings):** a left list with uppercase group labels (Profile, Playback, Account, This device, About & Help; a group with no rows is left out with its label). The current item has a surface-2 fill. The rows inside each group, and the Profile and Account & security pages they open, are [ACCT-SPLIT-001](../specs/behavior/account-and-profile-settings.md).
- **Phone Settings page title:** the Settings root and every sub-page (Playback, Subtitles & audio, Add-ons, Watch on TV, Profile, Account and the information pages) share one header row — the 44 back control at the leading edge and a centred 17/700 page title — never a large left-aligned heading.
- **Settings groups and their labels:** every layout shows the same groups in the same order, Profile, Playback, Account, This device, About & Help, and leaves out a group with no rows together with its label; About and Help are always the last rows. Phone and tablet put each group in a card (radius 14 on phone, 16 on tablet) with a label above it; desktop and web put the labels in the rail (12/700, +0.06em, uppercase, `text.tertiary`, 8/12 padded on desktop, 12/16 on web); phone uses 11/700, +0.08em, `text.tertiary`, 8 above its card and 2 below the previous one, and tablet 11/700, +0.08em, 12/16 padded with 12 above and 16 below the group. Labels are headings for assistive technology, never focus stops. No board draws them; the type is the eyebrow role and the spacing follows each board's group gap.
- **Settings rows:** icon + title + note + value + chevron, and a switch row has no chevron. The value takes a share of the row and wraps end-aligned when it does not fit; it never ellipsizes. A disabled row keeps its label and carries the reason as its note; a row a platform does not implement is absent, never disabled.
- **Device row (proposed):** a 40 platform icon tile (`Globe`, `Smartphone`, `Tv`, `Laptop`, `MonitorSmartphone`), the device name 15/600 on one line, then **[Platform] · VIPTV [version]** and **[Activity] · Signed in [date], [time]** at 13/500. Phone ends the row in a 44 **More** button that opens a sheet with **Rename** and **Sign out**; tablet, desktop and web end it in inline 32-high **Rename** and **Sign out** actions; TV rows are 120 tall and OK opens the row's panel. **This device** sits in its own card above **Other devices**. Rules, copy and states: [ACCT-SPLIT-001 § Devices and sessions](../specs/behavior/account-and-profile-settings.md#devices-and-sessions).
- **TV settings rows** are 80 tall with radius 22. The focused row is off-white. A description panel on the right explains the focused row.
- **Tracking add-on row and details (proposed, [TRACK-CONSENT-001](../specs/behavior/tracking-addon-consent.md)):** the existing Add-ons inventory row keeps its name, profile enable switch and actions, and adds the watch-activity status badge (§3) beneath the add-on name. On P/tablet/D/web, activating the row body outside the switch/actions opens add-on details: a bottom sheet on P and tablet, the 460 centred dialog on D and web (§8), titled with the add-on name, containing a **Watch activity** section with the current badge, the consent control/warning/upgrade block or read-only/kids note, and the existing actions where applicable. The section title is a heading, the toggle is a settings switch row (§4), and the overlay opens with focus inside and returns focus to the opening row on close/Back/Escape/scrim. On TV, OK on the row keeps its existing enable/disable meaning; hold-OK opens the **Manage [Addon]** panel, which carries the badge, the tracking action as a focus stop with **Saving…** while pending, then the existing actions, and returns focus to the row on Back. Rows grow vertically rather than clipping long add-on names or labels on 360–390 dp phones and short windows. States, warnings and exact labels: `copy.md` § Watch-activity tracking add-ons.

---

## 6. Cards and tiles

| Card | P | D | T |
|---|---|---|---|
| Poster | 3-column grid, 2:3 (111 × 167 at 390 wide), radius 16, proposed | 172 × 258 (web 164 × 246), radius 14 | grid 360 × 202 still; My List: 2:3 poster 200 × 300, 7 columns (Home My List shelf 160 × 240), proposed; + caption (title 24/600, meta 20, 1 line each, 76 box) |
| Continue watching | 292 × 96 (thumb + text + play disc) | still 256 × 128 + caption | still 320 × 180 + caption |
| Episode | row | 272 × 150 + number, title, 2-line synopsis | 360 × 200 |
| Live | live-now card 200 wide | live tile 220 × 124 with a text monogram | guide blocks |
| Source row | quality badge + provider + the add-on's own text (two lines) + tag chips + ▶ | same, in the drawer | same, in the panel (focused = off-white) |
| Profile tile | 120 square, radius 22 (M3Profiles) | 140 square, radius 22 (D3Profiles); web and tablet 150 at radius 12 (W3Profiles) | 200 square, radius 28 (Tv3Profiles), focused = ring without scale |

- **Caught-up Continue Watching card (`copy.md`):** the card keeps the episode the profile finished and names the one it waits for. A caught-up card (a series episode, watched, with no progress bar and no caption of its own) draws **`S3 E4 · Watched`** under its title on P, D and web, then a second line **`S3 E5 · Nov 4`**, or **`S3 E5 coming soon`** while the next episode has no air date; with nothing announced it draws the first label alone. TV keeps its board's coordinate caption **`S3 E4`** and the corner check, and puts the awaited episode on the same meta line: **`S3 E4  S3 E5 · Nov 4`**. The caption box stays one meta line tall, so TV geometry is unchanged. A card the profile is still watching keeps its progress bar and its own caption. Pressing it follows the finished-card rule below.
- **Finished Continue Watching card (proposed, `copy.md`):** a press on the card of an episode the profile finished continues with the next episode, on every page that lists Continue Watching cards (Home and its hero, the Continue Watching page, My List) and from **Play** in the card's menu, on every layout. The card shows its pending spinner from the press until the next episode starts the way every other Continue Watching card does, a downloaded copy included. With no next episode, or none found within 8 seconds, the show's Details opens on the finished episode; the finished episode never starts by itself. A next episode with an announced date opens Details at once. Offline, the next downloaded episode plays, and without one Details opens. Playing a watched episode from the Details episode list or Downloads, **Watch from the beginning** and **Choose source** still use that episode; below 5 % of its length it stays finished and the card stays as it is ([WATCH-REOPEN-001](../specs/behavior/reopen-finished-title.md)). Back returns to the card.
- **Details episode-row air date (proposed, EPISODE-AIR-DATE-001):** in the Details episode selector every episode row shows its release date under the episode caption — month, day and year in the device's locale. An episode with a future date, or with no date while later than the last released episode, is upcoming: the row shows **`Upcoming · Airs [month day]`** (or **`Upcoming`** with no date), mutes its title, drops the play affordance, and opening it explains **`This episode isn't out yet.`** instead of fetching sources. The row height is the same whether or not a date exists, and a no-date row that is not upcoming shows no date line. Player episode pickers are unchanged.
- **Episode filler label (proposed, [EPISODE-FILLER-001](../specs/behavior/episode-filler-labels.md)):** every episode row (Details selector, player Episodes panel, TV shelf) draws **Filler** or **Mixed** in the still's top-end corner: text-secondary on black 0.75, 4 dp radius; 11 sp semi-bold with 6 × 2 dp padding and a 6 dp inset on phone, desktop and web, the TV art-badge metrics (18 px, 10 × 4 px padding, 12 px inset) on TV. Height-neutral, not focusable, no accent; canon and unknown episodes draw nothing.
- **Details hero title without logo art:** a title with no transparent logo sets its name in text where the logo would sit: phone 28/34 bold, tablet 30/36, desktop 44/48, web 30–32/36–38, `text.primary`. The name wraps at its column and the title area grows to every line it takes — metadata, buttons and the rest of the page move down with it, and no header caps the name at a set number of lines or cuts a glyph. The TV hero's title region is pinned by its board (800 × 134 × scale for a series, 190 for a film, bottom-aligned at 250 × scale), so a name that needs more than the two complete lines that fit ends with an ellipsis on the last complete line.
- **A title logo is always readable:** wherever the app draws title logo art (Home hero, Details, player opening screen; phone, tablet, desktop, TV and web), art too dark to read on `bg` is drawn in `text.primary` with the same shape when it is one colour, and gives way to the text title when it has several colours and the dark part carries the name. Art that reads is drawn exactly as supplied, a dark logo is never shown first and then changed, and its slot stays as it is while a logo loads.
- **Title Starring line:** in the detail hero on every platform, a muted **`Starring [names]`** line sits directly under the description and lists up to three top-billed cast names, comma-separated in billing order; it is omitted when the title has no cast, and it is always one line with a trailing ellipsis. Phone: 14 sp on a 21 sp line height. Tablet: 14 sp on a 20 sp line height in the pane column. Desktop: 14 sp on a 20 sp line height under the description, above the actions. Web: 14 sp on a 20 sp line height under the description in the dialog's information block. TV: 22 × scale sp on a 30 × scale line height, at the hero's 96 × scale left and 586 × scale top coordinate, 800 × scale wide. All are secondary text.
- **TV My List posters (proposed, TV-MYLIST-POSTER-001):** My List stores only each title's portrait poster, so TV My List cards show it in a 2:3 frame instead of cropping it to a 16:9 still: 200 × 300 in a 7-column grid on the My List segment, 160 × 240 on the Home My List shelf. Continue Watching and every other TV card keep their landscape shape. See [tv-my-list-posters.md](../specs/behavior/tv-my-list-posters.md) for geometry, scrolling, focus and acceptance.
- **Missing art:** a surface-2 block with a film icon and the title set in display type. Never stretch a small image to fill.
- **Source row content (proposed, SRC-ROW-TEXT-001):** A row shows what the add-on returned and only the tags that can be read with confidence; nothing else is parsed for display. In order: the quality badge, from the add-on's declared or name height (`4K` for 2160); the provider's name; the add-on's own `title`/`description` lines exactly as returned, emoji and flags included, in the two-line window below (SRC-OVERFLOW-001); a tag chip for each tag in one fixed set — **Dubbed**, **Multi audio** (`MULTI` or `DUAL`), **HDR**, **Dolby Vision**, **Remux**, **3D**, **CAM** — each shown only when its token is present as a whole word, case-insensitively, and each only when unambiguous; and the size, from the add-on's declared `videoSize` or its own `💾 <size>` text, never from a word elsewhere in the release name. A row never shows a release-group heading, an audio or subtitle language label or chip (`Audio …`, `Subs not listed`), a codec, a tracker, a 10-bit marker or a season-pack label, because the add-on returns none of those as data. Ranking still reads the normalized release facts (SRC-BEST-MATCH-001); this rule changes only what the row displays. Copy in `copy.md`; the full text stays in Source details and in the row's accessible description.
- **Source row badges (proposed, SRC-ROW-BADGES-001):** On phone, tablet, desktop, web and Android TV the provider's name is the row's title and gets its room first. The badges follow it on the same line in this order: the cache chip (TV only), **Best match**, **Downloaded**, **Didn't start**, **Playing**. A badge stays beside the name only when the whole name and the whole badge fit; a badge is never cut and never shortens the name. Every other badge moves to the front of the tag line, at the tag chips' height, in the order **Best match**, **Downloaded**, **Didn't start**, **Playing**, cache chip, then the tags and the size. A name wider than the whole line has the line to itself and ends in an ellipsis. Labels that do not fit on the tag line are left out whole; while the row has TV or keyboard focus, or the pointer hovers it, a tag line or name that does not fit scrolls sideways so all of it can be read (not with reduced motion). Badges never change the row's height (SRC-OVERFLOW-001). Acceptance: with a short, a medium and a longer-than-the-line name and every badge on one row, at TV text sizes 1.0, 1.15 and 1.3 and on phone, desktop and web, the name is whole or has the full line, **Best match** and **Downloaded** are visible, nothing is cut, and as many rows are in view as without badges.
- **Source description window (proposed, SRC-OVERFLOW-001):** Every source row, for every provider and on phone, desktop/web and TV, reserves exactly two visible text lines for the add-on's own text beneath its quality badge, provider and tag chips (SRC-ROW-TEXT-001). Wrap at the row's available width, including long unbroken filenames, hashes or URLs; clip overflow within that fixed two-line window. Increase the row's fixed height where needed so the title/badges, two full description line heights, padding and focus ring fit without overlap; all rows in a given picker use that same height, including blank and one-line descriptions and the Best match row. If the full wrapped description exceeds two lines, only the focused TV/keyboard row or hovered pointer row moves its text *upward inside the stationary two-line viewport*, revealing the final lines below. Start at the top, dwell 1.5 seconds, traverse at approximately one text line per 1.5 seconds, dwell 1.5 seconds at the bottom, then reset to the top and repeat while active. Stop and reset immediately on blur, pointer exit, row replacement or filter change. Touch rows do not animate without focus. Motion never changes row height, focus order or list position. With reduced motion enabled, leave the first two lines static. The full description remains available to assistive technology and Source details, without placing raw source URLs or secrets in logs.
- **Source groups (proposed, SRC-BEST-MATCH-001):** In every source-selection mode the source list opens with a **Best matches** group, the top-ranked rows (at most five) that pass the hard filters, followed by **All sources**, every other row in ranking order with hard-filtered rows last. Membership is computed before the provider and quality filters, which then hide rows in either group. Each group has a non-focusable uppercase group-label header, exposed as a heading to assistive technology; a header shows only while its group has a visible row, and both hide when Best matches has none. Rows are ranked and grouped as they arrive, never shown in arrival order and reshuffled at the end; re-ranking keeps TV/keyboard focus on the same source and the touch/pointer scroll anchor in place once the viewer has navigated. Header geometry needs a board. See [source-best-match.md](../specs/behavior/source-best-match.md#source-groups-best-matches-and-all-sources).
- **Source row menu (proposed, SRC-ROW-MENU-001):** every source row carries the shared popover menu (§8) on every layout. It opens on a long-press on phone and tablet, a secondary (right) click on desktop and web, the row's 44 dp ⋯ target on touch and pointer layouts, and a 700 ms hold of OK on TV. A short activation still starts that source, and the release that ends a hold never also starts it. The menu anchors to its row and opens on **Play this source**; a divider, then **Source details**, **Configure [add-on]** and **Hide this add-on's sources**; a divider, then **Cancel**. **Configure** is present only for a producer the app can open in Settings, and opens the page that owns it: Settings › Add-ons for a stream add-on, Settings › Account › Source integrations for IPTV/Xtream accounts, M3U playlists or VIPTV Sources. **Hide** drops every row of that add-on from the open picker for the rest of that picker only: the Source chip stops listing it and the counts follow, and reopening the picker brings it back. Hiding the last visible add-on shows the filtered-out empty line, never the no-sources empty state. Escape, Back, the scrim, a pick or Cancel close the menu and return focus to the row that opened it. Copy in `copy.md`.
- **Source discovery status (proposed, SRC-OVERFLOW-001):** Keep the existing accent spinner visible beside **Finding sources** while the picker is open and discovery is pending with no rows. Once at least one row arrives, show the same spinner beside **Still checking sources** until the actual in-flight discovery finishes or is cancelled. The status occupies a stable place above the list, is not focusable and does not displace or disable arriving rows. On completion remove the spinner/status; if no sources arrived, use the existing empty state. Announce state changes politely to assistive technology without repeatedly announcing each animation frame.
- **Producer outcomes (proposed, SRC-PROVIDERS-001):** The Provider choice includes each distinct account-owned producer observed in this discovery, including producers reporting zero playable sources or a safe failure. Identify installed add-ons by their stable configured add-on ID and display their configured name; never group on upstream branding or source title. A producer with no row is still selectable and its filtered view explains its observed outcome. While discovery is pending, say **Still checking [provider]** when no final outcome is known; after completion, say **No playable sources from [provider]** for a zero-result producer. For the safe `source_format_unsupported` outcome, say **[provider] returned formats this app cannot play. Choose another source.** The revised format copy and opt-in torrent acquisition/delivery rules are proposed by [SRC-TORRENT-GATEWAY-001](../specs/behavior/torrent-gateway-sources.md); review and immutable adoption remain pending. Other safe producer failures use their server-projected message without exposing raw source data. A producer with playable rows keeps those rows usable even if another producer fails. Preserve the selected provider and focused source identity as events arrive; a disappearing account-owned producer must not leave a stale selectable filter. Do not show fabricated percentages, pending counts, torrent/magnet playback promises, or an automatic replacement source. The global discovery spinner follows the actual in-flight job, and Back cancels it.
- **Channel logos** are always text monograms (CNN, CNBC, abc) in display type.
- **Phone title source-summary row (AND-043):** on the phone title page a full-width 58 dp row under the primary Play/Resume action summarizes the exact Play/Resume target's sources and keeps its 58 dp height in every state. It is one tap target with the accessible name **Choose source**; activating it opens the source picker and never starts playback. With a best source it draws an outlined quality badge (17 dp tall, 1 dp border at 0.5 alpha, 4 dp radius, bold 10 sp text) reading the best source's quality, or **Auto** when it has none, then **`[provider] · [N sources]`** (**`1 source`** singular) in 13 sp / 18 sp secondary text and a trailing 16 dp chevron in tertiary. Before a source arrives it shows the chevron beside two layout-matching skeleton blocks (38 × 17 dp badge and 142 × 14 dp text). A settled discovery with no rows reads **No sources found**; a failed or timed-out discovery with no rows reads **Sources unavailable**. Both stay actionable and open a fresh picker attempt. A failure after partial rows keeps those rows and their summary. Only safe display facts are exposed — no stream URLs, headers or tokens — and a title that issues no discovery (a series without an available episode, a live channel) keeps the skeleton. See [AND-043](../docs/platforms/ANDROID_DESIGN.md#and-043--title-source-summary-and-episode-watching-marker-2026-10-02).
- **Hover (D):** art dims to 0.38, an accent play disc appears, and an inset 2 px off-white ring is drawn (inset, so the card's clipping never cuts it). The scrim, ring and disc fade in and out over 120 ms (`motion.response`); the card does not scale, lift or move.
- **Press (P, tablet, D):** the art frame scales to 0.98 (`motion.pressed-scale-card`) under the press and returns on release; the caption and the card's slot in the grid never move. A press that becomes a scroll returns the scale and does not activate.
- **Focus (D):** the keyboard ring outside the tile. **Focus (T):** a 4 px white ring and a lift: a shadow and a 1.03 scale drawn on the art's own layer, so the layout never moves; a card wider than 640 dp lifts without scaling. The caption brightens.
- **TV captions:** every TV catalog card (Home shelves, Movies/Series/Anime, My List, More Like This, Continue Watching) always carries its caption under the art: 14 art-to-caption, title 24/29 semibold on one line with an ellipsis, meta 20/26 `text.secondary` on one line, in a 76 box. Unfocused titles are `text.body`; focus brightens the title to `text.primary` and changes nothing else, so card bounds are identical in both states. A focused title too long for its line marquees after 1.2 s unless reduced motion is on. Above font scale 1.3 the meta line is dropped and the box stays 76. A landscape logo is decoration on the art; the text title still draws under it. This matches the below-art captions on native Roku ([ROKU_DESIGN.md](../docs/platforms/ROKU_DESIGN.md)) and tv-web ([TV_POLISH.md](../docs/platforms/TV_POLISH.md)).
- **TV Details title and pinned rows ([TV-DETAILS-001](../specs/behavior/tv-details.md)):** the TV hero keeps the title logo as decoration and draws the title as text under it — 36/44 bold, up to two lines with an ellipsis, `text.primary`, in the 800 × scale column — with a 12 × scale gap and a top spacer 56 × scale shorter so a one-line title keeps the actions at their 1× height; a title without a logo keeps its 52/60 bold text in the logo slot. A focused/pinned Episodes or More Like This row shows the page title in one shared 154 × scale header (96 × scale side and 56 × scale top insets, 36/44 bold, up to two lines with an ellipsis); pinned More Like This is at least the viewport height minus 96 × scale. TV hero Save and Restart always show their labels beside the icon — **Add to My List** / **Remove from My List** (pending **Saving…**) and **Play from the beginning** — at 24/30 bold with a 12 × scale icon gap; focus changes only the colours.
- **TV names read in full:** a single-line name that does not fit scrolls (marquee) while its element is focused, so it is never left as an ellipsis, and stays still under reduced motion. A non-focusable surface, such as the channel banner, scrolls while shown. Shared guide cells, preview panels and search cards on desktop and web use the same rule.
- **Touch overflow (P):** a ⋯ button (44 target) on posters and continue cards opens the title menu. Long-press does the same.
- **Profile tiles:** a lock glyph on PIN-protected profiles, with the accessible name **Locked** and no visible word. **Add a profile** shows as a dashed tile and is disabled at 12 profiles.
- **Avatar tiles:** the selected tile shows a check badge; a named character shows its name as a one-line secondary caption under the tile. Worlds are shown as chips, one grid page at a time (P 15, D and T 18) with Previous / Next.

---

## 7. Navigation

- **Phone bottom nav:** a floating glass bar (`rgba(32,32,35,0.94)`, 20 px blur), 64 tall, 28 px above the edge, 16 px side insets. Tabs are Home, Live, Calendar and My List (Discover is reached from the Home pills, Downloads from the Profile menu, not the bar). The current tab is an off-white pill with dark text. Search is a separate 64 round button. It appears on tab screens only, with a 150 px fade behind it. Scrolling the page down slides the bar out of view (translate down plus fade, about 200 ms); scrolling back up about 48 dp, or reaching the top, slides it back in. The bottom clearance is list content padding (80 dp while the bar is shown, 0 dp while hidden) and animates with the bar so nothing jumps; the list's bottom fade turns off while the bar is hidden. The last row still scrolls clear of the bar when it is visible, and the bar stays on pages that don't scroll, while a sheet or dialog is open, and when the content is shorter than the screen. The bar keeps its height and all its tabs in one row at every text size: the labels, 10 at text size 1.0, all grow together and stop at the size where the longest one still fits its tab on one line, 5 clear of each side (DOCK-TEXT-001 below).
- **Phone headers:** a wordmark + avatar (Home), a screen title, back + sub-page title, or a glass back button over art.
- **Phone browse header (Home, Movies, Series, Anime, Discover):** a 44 dp wordmark/avatar row. On the pill scopes (Home, Movies, Series, Anime) the All / Movies / Series / Anime pills sit directly beneath it at the same spot on every scope. The page title sits 8 dp below the pills (a Discover page with no pills sits the title below the wordmark instead). The wordmark row and the pills stay pinned while the page scrolls; the page title collapses — its height shrinks and it fades, about 200 ms — as soon as the list scrolls, and returns at the top with no jump. Home has no separate title (the wordmark names it).
- **Back control (P, tablet, D and web):** a page or sub-page back is always the `Lucide.ChevronLeft` icon, plus an optional label, in a fixed top-left header slot — never a bare text "Back" button. P and tablet: 24 icon in a 44×44 hit target. D and web: 20 icon in a 44-tall hit target, with a 14/600 label when one is shown. The chevron glyph's left edge aligns with the page content edge (P/tablet 16 dp gutter); the hit target extends outward so the glyph never sits inset. The same control, size and slot appear on a page and on every page it opens.
- **Desktop title bar (Tauri):** 40 tall + hairline. It holds the wordmark, Back / Forward, a centred 460 search, and window controls. It is hidden in the fullscreen player. It has a pairing variant for sign-in (no search).
- **Rail (D):** 84 wide. Items are 64 × 58 with radius 14: Home, Discover, Live, My List (web adds Search). The bottom holds Settings and the avatar. The current item has a surface-2 fill. No rail, on tablet or desktop, has a Downloads item.
- **Profile menu (DOWNLOADS-001):** the avatar on phone headers, the tablet and desktop rails and the web title bar opens one anchored popover menu (§8): the profile header (avatar, **Watching as**, name), a divider, then **Downloads** (`Lucide.Download`, only where the platform has downloads), **Switch profile** and **Settings**. It opens below a header avatar and beside a rail avatar, bottom-aligned. The trigger is named **Profile menu**. Layouts, rows and dismissal are in [downloads.md](../specs/behavior/downloads.md#profile-menu).
- **TV top bar:** a 132 × scale band across the top over a vertical scrim (ground at 0.94, 0.82 at 72 %, then clear). The wordmark sits at 96, 44 × scale; from x 300 × scale one row 56 × scale tall with 8 × scale gaps holds **Search** (a 30 search glyph, a 10 × scale gap, then the label), then the text items **Home**, **Movies**, **Series**, **Anime** (only where anime is available), **Live**, **Calendar**, **My List**; the profile item sits 96 × scale from the right: a round 48 avatar (a 30 user glyph without a profile), a 10 × scale gap, then the profile name, one line up to 240 × scale that reads in full while focused (**Profile** without a profile). Every item names itself in text; no item is an icon alone. Items are 26/32 with 18 × scale side padding, `text.body` at rest; the current item is bold `text.primary` with a 3 × scale underline, and the focused item gets a `raised` fill with radius 8 and the 3 px TV ring. Left/Right walk the row and stop at Search and the profile item; Up from the page lands on the current item, and Up from the bar reaches an outage banner's Retry. The profile item opens a menu with **Switch profile** and **Settings**. At large text, once the wordmark no longer clears the tab row it hides; the row starts at the 96 gutter, ends 16 before the profile item and scrolls horizontally only if it still overflows. A scrolling row fades out over 96 × scale at each edge it can still scroll towards, and the focused item always sits clear of the fade. At 1× and 1.3× text nothing changes.
- **TV Settings list:** the Settings page's left column carries the group labels (18/700, +0.08em, uppercase, `text.tertiary`, 24 × scale above a group's first row and 8 × scale below its last) and holds, in order, **Profile**, **Switch profile**, Parental controls, Playback, Subtitles & audio, Account, Add-ons, Source integrations, VOD matches, Playback gateways, Sign out, Display, About, Help where built; nothing is pinned below About & Help ([ACCT-SPLIT-001](../specs/behavior/account-and-profile-settings.md)).
- **TV Back and page entry:** Back on a scrolled page scrolls to its top and focuses its top control; Back there focuses the navigation. Entering a page from the navigation focuses its first control. [LIVE-TV-001](../specs/behavior/live-native-tv.md) applies it to the Live guide.

---

## 8. Overlays

| | P | D | T |
|---|---|---|---|
| Container | Bottom sheet, auto height, radius 28 top, grabber | Centred dialog 460 (radius 18, padding 24); right drawer 460 (source drawer: min(720, 55 % of the window), never under 460, SRC-DRAWER-001); anchored popover | Right panel 820, padding 64 / 96 / 120 / 64 |
| Scrim | 0.62 black | 0.55, body row only (title bar and rail stay bright) | 0.6 |
| Actions | Stacked full width, 54 tall | Stacked 48 tall | Rows 80 tall; a panel with more actions than fit one row wraps them, every action on one line |
| Close | Grabber, or tap the scrim | × disc top-right, Esc | BACK |

- **Motion:** on P, tablet and D a sheet rises its own height over 300 ms (`motion.panel`), a drawer travels its own width in from its edge over the same 300 ms, and a dialog or popover fades in from 0.98 scale over 200 ms (`motion.arrive`). Every exit takes 200 ms (`motion.leave`) with `motion.easing-exit`. The scrim fades with its container; the page behind it never moves. A pick applies in the frame it is made and focus is set at the start of an exit, so nothing waits on the motion. Durations, reduced motion and the per-container table are in [MOTION-001](../specs/behavior/motion.md#4-opening-and-closing-sheets-drawers-popovers-and-filter-chips).
- A destructive action uses danger text on surface-3. Cancel stays neutral and gets default focus on D and T.
- **Add-on details (proposed, [TRACK-CONSENT-001](../specs/behavior/tracking-addon-consent.md)):** uses the existing containers — P and tablet bottom sheet, D and web 460 dialog, TV **Manage [Addon]** right panel — with the add-on's track-consent status, control, native-overlap warning and kids note inside the **Watch activity** section. Close/Back/Escape/scrim dismisses and returns focus to the add-on row; a failed consent write keeps the details open with the inline error and **Try again**.
- **Source drawer (proposed, SRC-DRAWER-001):** on desktop and web the source drawer is min(720, 55 % of the window) wide, never under 460 (a window under 640 gets the phone sheet). Other D drawers and the tablet source drawer stay 460. On web, a drawer opened from the Details dialog opens over it behind the 0.55 scrim, and closing it returns to the unchanged dialog. **Streams** in the player opens the picker over the player on every layout: playback keeps going behind the scrim, closing it returns to playback untouched, and a different pick replaces the stream in place. No layout shows a hint about how Play picks a source; TV keeps its status line only while add-ons answer or a stream opens. Geometry, focus, Escape, scrim, return paths, acceptance and the superseded `D3Sources`, `D3SourcesEmpty`, `D3SourcesTorrent`, `CmpDesk3`, `M3Sources`, `Tv3Sources` and `Tv3SourcesLoading` boards are in [source-drawer.md](../specs/behavior/source-drawer.md).
- **TV Play source panel (proposed, [TV-PLAY-DELIVERY-001](../specs/behavior/source-best-match.md#verified-tv-delivery--tv-play-delivery-001)):** keep the shared TV client's existing 800 × 430 panel in the source picker, with three 752 × 64 rows, 12 between rows, and the footer below. Use the existing TV scale, source summary and focus fill. The delivery contract defines the initial focus and return to the source row.
- A **popover** belongs to one control (a menu for a card, a filter chip's list, the catalog, the genre, the provider or the engine) and has no scrim.
- **Popover menu rows (proposed, MENU-ROW-WRAP-001):** every row of an anchored popover menu on every layout keeps its whole label at every text size: the label wraps at the row's width, on two lines or more, instead of ending in an ellipsis, and the row grows to the lines it takes. The leading icon stays vertically centred beside the label, an optional note sits under the label and wraps the same way, and the row keeps its minimum height and padding. TV keeps its metrics (MENU-TV-001) and wraps the same way. App change: [viptv-org/app#2254](https://github.com/viptv-org/app/pull/2254).
- **Filter chip list (FILTER-CHIP-001):** the same list in the containers above: the anchored popover on D and tablet, a bottom sheet on P holding up to 80 % of the screen with 48 tall rows, the chip title as a heading and a × close, and the right panel on T — 760 × scale wide over the 0.6 scrim, narrower than the 820 overlay panel, with the chip's title as its heading at 44 × scale, 56 × scale side and 72 × scale top padding, and 72 × scale rows 10 × scale apart. On P nothing raises the keyboard until the viewer types; the ×, the scrim and Back close only the sheet. On T focus opens on the current option, a pick applies at once (a single choice closes the panel, a multiple stays open), and Back, Escape, the scrim or a pick close only the panel and return the remote to its chip.
- **TV dialog actions (proposed, DIALOG-TV-ACTIONS-001):** a TV dialog panel's actions sit in one row while they fit. When they do not — three or more actions, or long labels at a small canvas — they wrap onto further rows inside the panel: every action keeps one line with no ellipsis, all of them stay fully inside the panel's padding, and the rows are 16 × scale apart. No action is cut off or pushed outside the panel, and the named first stop is still the one that takes focus. The **Manage [Addon]** panel (Enable / Disable · Reconfigure · Remove add-on · Cancel) is the case that defines it.
- **TV full-screen text panel:** long text (More info, Source details) scrolls inside an opaque surface-1 box with a scroll bar and the legend "▲▼ Scroll".
- **Update prompt (proposed, AND-APP-UPDATE-001):** the phone bottom banner and TV corner card ask before anything downloads (**Update** · **Later**), then show the download in the same surface: a determinate accent bar on `color.surface.3` (phone 6 tall, TV 8 × scale) with `{done} of {size}` and the percent on one line under it, and **Hide** · **Cancel**. On TV the new primary takes focus at once when the card changes form; only its first appearance waits 700 ms. Copy, states and acceptance are in [app-updates.md](../specs/behavior/app-updates.md#update-prompt).
- **Update action on sign-in and startup (proposed, AND-APP-UPDATE-001):** the first sign-in step and the startup screen with its reason end in **Check for updates**, a text button under the other choices on phone, tablet and desktop and the last button of the row on TV. It has About's labels; the status line under it stays empty until the viewer checks or an update waits. Placement and states are in [app-updates.md](../specs/behavior/app-updates.md#sign-in-and-startup-screens).
- **Updating screen (proposed, AND-APP-UPDATE-001):** a full-screen opaque cover, not an overlay on a page, while Android writes, confirms and installs an update. It covers the update prompt too. One centred column: V mark, title, what is happening, a progress bar with a percent, the restart line and, on the permission step only, a primary action and **Later** (on the one-time TV reopen step, **Open settings** and **Skip**; on either step whose setting was just turned on, **Continue** and **Later**). Phone: 32 inset, column max 420, 16 gaps. TV: 120 × scale side inset, 120 × scale mark, 320 × 80 primary. Copy, states, focus, Back, failure, timing and acceptance are in [app-updates.md](../specs/behavior/app-updates.md#updating-screen); no board exists yet (app `docs/DESIGN_GAPS.md` GAP-065).
- **Full-screen covers and the keyboard (proposed, COVER-KEYBOARD-001):** on every layout, a surface that hides the whole page (the Updating screen, the expanded cast controller, the TV remote, and the iOS "Hidden while your screen is shared" cover) takes focus from the page in the frame it appears, and the keyboard closes with it. While it is up, nothing behind it can take focus or open the keyboard: not a tap, a key, a screen reader or a return to the app. When it goes away and the app didn't restart, focus is back on the control that had it, without a key press: on TV always, elsewhere for a hardware keyboard. If that control is gone, TV focus goes to a control of the page, never nowhere. A field keeps its text; on phone and tablet it doesn't get focus back, so the keyboard stays closed until the viewer picks the field again. The plain cover iOS puts over the app in the app switcher keeps the field's focus, because password AutoFill needs it.
- The **title menu** (⋯ / right-click / long-press / TV hold OK) holds, in order: Resume previous episode for a Continue Watching episode that has a position, otherwise Resume (a title with a position) or Play; Choose source; Mark watched / Mark unwatched; Watch from the beginning; Add to My List / In My List, with Saving… while the write runs; Remove from Continue Watching or Remove from My List (danger); More info; Cancel. [copy.md](copy.md#home) owns the words and says which actions a movie, a single episode or a Continue Watching card offers. On TV it draws at the TV menu metrics below.
- **TV menu metrics (proposed, MENU-TV-001):** on TV every anchored popover menu — the title menu above and the source row menu (§6, SRC-ROW-MENU-001) — draws at the TV geometry instead of the phone geometry: 600 × scale wide, rows at least 72 × scale tall with 26 × scale text on a 32 × scale line and 26 × scale icons, 24 × scale horizontal and 12 × scale vertical row padding, a 16 × scale icon gap, 14 × scale row radius, 20 × scale menu radius, the hairline border and a 40 × scale shadow. The focused row carries the TV focus ring, 2 × scale wide and 3 × scale outside the row. The line that says why a row's change failed (REFUSED-WRITE-001, §9) stands 10 × scale from the row above it and the row or divider below it, clear of the ring. Rows, their order, dividers, dismissal and the anchored position (below the control, above it when it does not fit) are the pointer menu's, unchanged. Pointer and touch layouts keep the geometry they have.

---

## 9. Feedback

- **Toast:** P sits above the nav (bottom 116), D sits bottom-centre 24 from the edge, T sits top-centre. It never covers a docked bar or another notice (NOTICE-DOCK-001 below). Surface-3, radius 20. Notices last 5 s with text only. Errors last 4 s and carry Dismiss (a startup error carries "Try again"). A removal carries **Undo** for 8 s: the action is a text button at the end of the copy's line, Undo puts the title back where it was and dismisses the notice, and the same notice answers every trigger of the removal. A change with no control left on the page to say why it failed says so here (REFUSED-WRITE-001 below): with **Retry** for 8 s where that can help, otherwise as text for 5 s. One notice shows at a time; a newer one replaces the old one and its timer. A toast never takes focus by itself: on T, Up from the page's topmost control reaches its action and Down returns to the page, as the offline banner's Retry does. With the offline banner up too, Up reaches the toast's action first and then the banner's Retry. Once the action is pressed or the toast ends under the remote, the remote is back at the top of the page, below the header. The width is the page less 16 each side, at most 560 (T 980 × scale). On P and D the text wraps to at most five lines.
- **A title card's refused change on TV (proposed, REFUSED-WRITE-001):** a My List add or remove, a mark watched or unwatched, a place set in History, and a removal from Continue Watching made from a TV title card, its title menu or History are never drawn in, under or over the card. If the title menu is still open when the answer comes, it says the reason beside the row and no toast appears; reopening the title menu shows the reason again. With the menu closed, the TV toast says it once at its top-centre place, naming the title because the remote may be elsewhere by then. A long title is shortened inside the sentence so the reason and **Try again.** stay readable at text sizes 1.0, 1.3 and 2.0: **Could not add [title] to My List. Try again.**, **Could not remove [title] from My List. Try again.**, **Could not mark [title] watched. Try again.**, **Could not mark [title] unwatched. Try again.**, **Could not set where [title] resumes. Try again.**, **Could not remove [title] from Continue Watching. Try again.** A refusal gives its own reason without **Try again.** or **Retry**. **Retry** appears only when the write can be tried again and follows the toast's focus rule (never takes focus by itself; Up from the page's topmost control reaches it), with the title menu still the way to try again when the remote cannot reach it. It covers every TV title card surface: Home shelves, Browse, My List, Continue Watching, Search, recommendations, and History with its row menu and the actions under its list, which follow the remote. Phone, tablet and desktop cards keep the failure line in place, and a TV surface that keeps its own control on screen (the Details buttons) keeps its line there and does not also toast.
- **Notices and docked bars (proposed, NOTICE-DOCK-001):** on every layout and at every text size, a notice never covers what is docked at an edge (the bottom nav, the tablet or desktop rail, the cast mini player, the offline banner) or another notice. The notices are, from the bottom up on P and D: **Updated to [version]**, the update prompt, the crash report prompt, **Finding a matching source…** and the toast. Each has its own place and leaves it only when a bar or a notice before it in that order is in the way; it then sits 8 clear of it (T 20 × scale below it). When that bar or notice arrives or leaves, the others move in the same frame (one frame later for the update prompt on T, which is a popup), and each goes back to its own place. In a window too short for that, the gaps shrink to 4 and:
  1. The toast takes another free stretch of the page that holds its whole text: over the page header, or under a prompt.
  2. If none does, it takes the tallest one and its text shrinks, to no less than its size at text size 1.0. Its vertical padding shrinks from 14 to 2. Only then does it end in an ellipsis.
  3. If not even one line fits anywhere, it covers a docked bar rather than a prompt, because the answer to a press is always shown.
  4. A prompt with buttons is never cut. It takes any free stretch that holds it; with none, it covers the offline banner first, and the bottom bars last.
- **Docked bars and text size (proposed, DOCK-TEXT-001):** on a phone, at every text size, no label, button or line of a docked bar is cut. At text size 1.0 nothing changes.
  - The offline banner and the cast mini player grow with their text, and never cover each other.
  - The bottom nav keeps its height, and its labels stop growing instead (see Phone bottom nav).
  - Page content ends above the bars' real height, and notices are placed from it (NOTICE-DOCK-001).
  - The fade above the bottom nav covers page content only. The cast mini player is one solid colour down to the nav, so the nav draws no fade while the player is up. A control that floats over the page (**Jump to now** on Live) sits above the fade.
  - The cast mini player and the bottom nav move as one. When the nav slides away or comes back, the player's bottom edge stays on the nav's top edge at every frame, also when the slide turns round halfway and when the keyboard hides the nav. The nav stays opaque while the player is up, and under reduced motion both jump in the same frame.
- **TV pages and text size (proposed, TV-TEXT-001):** on T no text is cut by, or drawn over, another part of the page at any text size: the app's own setting (1.0, 1.15 or 1.3) times the system font size, checked up to 2.0.
  - The positions and heights given for a T page are those at text size 1.0. A block that needs more room pushes everything below it down by the same amount. A page that then no longer fits scrolls and follows the focus.
  - A row whose height is given grows until its lines and padding fit. The guide then shows fewer whole rows.
  - A focus ring never runs through a text. The player's time labels start 4 × scale below the seek bar's ring and grow downward; the still preview sits above the ring and grows upward.
- **Player notice pill:** 4 s, for example "The stream could not seek there." A longer text or a larger text size wraps it; no line is cut. An audio choice or a subtitle setting that was not saved says why here once the **Audio & subtitles** panel is closed (proposed, REFUSED-WRITE-001 below). A film that can't be opened at its saved place says so here and plays from the beginning (proposed, [PLAY-START-MISSED-001](../specs/behavior/missed-start.md)). During a wait of more than 10 s it stays until the wait ends and says what the player is doing (proposed, [PLAY-LONG-WAIT-001](../specs/behavior/long-wait.md)).
- **Idle player close (proposed, [PLAY-IDLE-CLOSE-001](../specs/behavior/idle-player-close.md)):** a player paused, buffering, starting or failed with no input for 30 minutes closes to Home, which shows the 5 s text-only toast **Closed after 30 minutes paused** (paused) or **Closed after 30 minutes without activity** (buffering, before the first frame or on a failure) at its usual place (P above the nav, D bottom-centre, T top-centre). No new component.
- **Error-slate notice (proposed, SRC-ERROR-SLATE-001):** over playback, 30 s, when the first three samples of the presented picture are identical: **This source might not be working.**, the add-on line, **Configure source** (Settings › Add-ons, returning to the player) and **Choose another source** (the picker). P bottom centre above the timeline (max 650, the filled action first), D bottom centre 104 above the bottom edge (max 560), T above the control row at 264 × scale (max 1100 × scale); radius 12, `color.surface.2` at 0.86 (T 0.82), the quieter action before the filled one, both 44 tall (T 64 × scale). It is not modal, never stops playback and never takes focus by itself; on T Up from the controls reaches it. Rules, detection and acceptance are in [error-slate-detect.md](../specs/behavior/error-slate-detect.md).- **Preparing playback:** a pill on P/D ("Preparing playback…") and a centred panel with a spinner on T, while the request that hands a source to the player is still in flight.
- **Player opening screen (proposed):** the player's own opening state, shown **only before the first frame of a playback**. One shared surface on every platform: the title's logo art, or the title in display type when it has no logo, centred over the player ground; on layouts with room (D, T) the title's landing image (the backdrop Details shows) fills the ground behind it, dimmed enough for the art to read. The art **fills from left to right** with startup progress: the unfilled part is the same art muted to about 25 % opacity, the filled part is the art at full strength, and the edge between them moves only rightwards. The fill is the progress. It is driven only by real signals, in three stages: discovery and ranking, the source opening, then buffering toward the start threshold (the player's cache fill, or a torrent's prebuffer bytes). It never moves backwards and never invents a value; while the current stage has no measurable signal the fill holds still. There is no shimmer and no vertical motion. The current stage's status line stays under the art and no percentage or byte counter appears. The edge eases to each new value over `motion.standard`; reduced motion moves it without easing. Back closes the player at every stage, and P/D keep the back control at the top start. T has no visible close control, so a second line, **Press Back to cancel** in `color.text.tertiary` at the status line's size, sits centred under the status line and leaves with the opening screen at the first frame; P/D show no such line. **After the first frame** of a playback — through seeks, quality, audio or source-settings switches and stream reopens of the same source — the opening screen never returns: buffering shows only the **buffering ring** centred over the last frame, the player controls stay visible and usable, and seeking is never blocked: every further seek is accepted at once, the timeline follows the latest target and the ring stays until that target plays. A new playback (another episode or another source) starts with the opening screen again. Owner, 2026-11-17 ([app#1151](https://github.com/viptv-org/app/issues/1151)): "When I said I wanted it filled in I wanted it to basically show the text or the landing image art of the content and have that get filled in from left to right." and "once the video has actually started to show and render, we could simply show a normal buffering icon in the UI." First decided 2026-11-06, [design#142](https://github.com/viptv-org/design/issues/142); the stage signals are the tracker's and the native torrent runtime's, and [SRC-TORRENT-GATEWAY-001](../specs/behavior/torrent-gateway-sources.md) applies the same rule to gateway delivery.
- **Offline banner and page state (proposed, OFFLINE-001):** one server-down banner on every layout: a cause icon, the cause message and **Retry**, plus **Change server** when the server can't be reached (not on W) and **Downloads** where the layout has Downloads, max width 520, radius 20; on T one row above the page and its header, with focusable **Retry** and **Change server**, that takes its own room so nothing lies under it (TV-BANNER-ROOM-001). It has no Dismiss and clears itself when the server answers. Started offline, pages that need the server draw the shared page state with the cause title, an explanation, **Retry** (primary), **Downloads** and **Change server**. **Retry** reads **Checking…** while it checks. Rules and acceptance are in [offline.md](../specs/behavior/offline.md).
- **Inline error:** an alert icon + danger text under the field.
- **Status line:** a spinner + tertiary text, for example "Still checking 2 addons".
- **Empty state:** a 52 round icon, a title and one line of help, sometimes with one action (for example "Browse Discover").
- **Loading more:** a spinner + "Loading more titles…" / "Loading more channels… [120] of [860]" at the end of a list. There are never Load more buttons.
- **Skeletons:** these have the real layout's shapes (featured card, posters, continue cards, list rows) and appear on every layout, TV included. A navigation draws its destination's skeleton in the same frame as the input, never the previous page's content; a revisit to a page whose content is still current shows that content. **Same start (proposed, SKELETON-PLACE-001):** the first skeleton row starts at the x and y where the first loaded row starts, so nothing moves when the content arrives. The page's margins, title and controls are in place from the first frame, a heading or chip that isn't known yet has a skeleton of its own size, and rows and cards are as high as the loaded ones. While skeletons stand in, a progress line lies over the page or is left out; it never takes room. TV launch shows the "Starting VIPTV…" cover, then real content.
- **Pull-to-refresh (proposed, REFRESH-PULL-001):** phone and tablet layouts only, on Home, My List, History and Details. Pulling down at the very top of the page past the threshold shows the Material 3 indicator (a 40 disc in `color.surface.2` with a `color.text.secondary` spinner, top centre) over the shown content and reloads the page at once. There is no cover, skeleton or text, and a failure keeps the shown data with no error. D and T have no gesture. Gesture, reload scope, failure, return and acceptance are in [pull-to-refresh.md](../specs/behavior/pull-to-refresh.md); its motion stays the library's, and a finished reload re-animates nothing ([MOTION-001](../specs/behavior/motion.md#7-pull-to-refresh)).
- **Downloads (proposed, DOWNLOADS-001):** only where the platform has downloads. The episode row's download control is a 44 hit target with a 24 glyph: download icon, an empty ring (queued), a spinning ring (finding a source), a ring filled to progress in `color.accent`, the ring with a pause glyph (paused, waiting for a network, storage limit reached), a check, or an alert icon in danger. It changes in the frame of the tap; while active it opens Pause/Resume and Cancel, when done Play, Delete and Keep. The Downloads page (Profile menu → **Downloads**, an entry atop My List) has a storage bar (6 high, radius 3, `color.surface.2` track, accent fill to used/limit) over rows grouped by series and season. On an adult profile the other profiles' downloads follow, each under a 20 bold heading with the profile's name and a 13 `text.secondary` line with count and size, 24 above; their rows end in a **Delete** pill instead of the download control. The offline banner ([OFFLINE-001](../specs/behavior/offline.md)) carries **Retry** and **Downloads**. States, eviction, expiry and copy are in [downloads.md](../specs/behavior/downloads.md).
- **Updated to [version] (proposed, AND-APP-UPDATE-001):** after Android installs an update and the app reopens (by itself on Android 9 and older, from the **VIPTV updated** notification on Android 10 and newer), a semibold bar at the bottom centre (radius 12, `color.surface.2`, 20 × 12 padding, 16 from the edges) for six seconds. It has no action and never blocks the page. TV currently draws the phone's density sizes instead of scaling them, so the board has to set the TV size; the copy and timing are in [app-updates.md](../specs/behavior/app-updates.md#updating-screen).

**Instant feedback.** No action may show nothing for more than about 100 ms (app `ApplicationController.run` clears `busy` only when the operation settles, and several writes now ship on the explicit Save button, so the rule applies to every handler that waits on the network, the player or storage). Every action answers in the frame it is made:

1. **A pressed state, always.**
2. **An optimistic change where the result is predictable** — a selection, a toggle, a chip pick, a slide or segment value, a My List add, a track or source choice — applied to the state immediately, before the network, the player or storage answers. The optimistic value draws in the frame of the press and reverts only on a real failure.
3. **Otherwise a pending indicator on the exact element acted on** — a spinner replacing the icon or label ("Saving…" / "Signing in…", §1 button state), a progress ring over a card, a thin bar inside the row or sheet — never a spinner somewhere else, and never a global busy alone.
4. **De-duplicate repeat taps:** a second press on an action already in flight is ignored, not re-sent, and every pending element stays cancellable where cancelling is safe.
5. **On failure, revert and say why in place (REFUSED-WRITE-001, proposed):** put the element back to its previous state (or the known-good snapshot) and show an inline error on that element or surface. The element stays where it is and usable, and on TV the remote stays on it, also when the revert puts back a card or moves a row. What the line says and offers follows the answer ([words](copy.md#errors)):
   - **No answer** (no connection, a timeout, a server error): what failed, ending in "Try again.", with **Retry**.
   - **Refused** (not allowed, not valid, no longer there, or refused by the app itself): what failed and the reason, without **Retry**, because the same request gets the same answer. The line stays until the control is used again.
   - **Changed on another device:** the element shows the value the server holds now, and the line says it was changed elsewhere, with **Retry**. Only **Retry** sends the viewer's choice again, never the app on its own. No line when the server already holds that choice. A current value that can't be read counts as no answer.
   - **The button that was pressed is the retry** in a form or dialog that stays open on the failure: Save, Install, Delete, and on TV **Enable**/**Disable**, **Move up** and **Move down** in **Manage [Addon]**. The line stands there without a second button, and on TV the remote stays on the button that was pressed.
   - **An Undo that fails** takes the title away again, because the server doesn't have it, and the toast says why, with **Retry** where it can help.
   - **A choice in the player's Audio & subtitles panel** says why where it was pressed. On an audio track P and D add **Try again**, and on T the row is the retry. A subtitle setting has **Retry** under the settings, on T directly under the row that was pressed. The track goes on playing when only the profile did not keep it; a subtitle setting goes back. When the answer comes after the panel closed, the player notice pill says it once; after the player closed, the toast does, with **Retry** where it can help. Nothing pauses, covers the picture or takes the remote.
   - **Already gone:** removing something the server no longer has is done, without a line.
   - **Saved, but the page can't be read again:** the change stays, and the page shows its own load failure.
6. **A value that could not be read can be asked for again where it is missing (proposed, PART-RETRY-001).** A page that reads its parts one by one says which part is unavailable in that part's own place, and offers **Try again** there. The press shows **Loading…** on that button in the same frame and reads only that part: the page's other parts stay as they are, keep their place and stay usable, and an open dialog stays open. A control that needs the missing value stays off, so a guessed value is never shown or saved. A value read before stays shown and usable when a later read of it fails. What a session or profile may change is such a value: while it is unknown the page offers no control that needs it and never says the page is read-only. On TV the part's own row shows **Try again** as its value, OK asks again, and the remote stays on the row.
7. **One shared mechanism per action.** Every surface that can trigger the same action reads one pending state keyed by the action's identity, so the pending indicator, the de-duplication and the revert are written once and shared by every trigger of that action.

**Where the failure line sits.** The one line — alert icon, `copy.md`'s message and, where rule 5 offers it, **Retry** — sits beside the control that failed: under a hero's save control, on the title menu row that was pressed, under a profile's avatar, and under the card or row itself, which keeps it once the preview or menu that triggered the write has closed. A surface narrower than a menu row drops **Retry** under the message instead of squeezing both onto one line. On TV the failed control becomes a **Retry** pill in the Home and Details heroes, or keeps its own label after a refusal; a title card's failed change is said in the TV toast (REFUSED-WRITE-001 below), and a TV surface that keeps its own control on screen, such as the Details buttons, keeps the line in place and does not also toast. A card that left its list comes back with the line, scrolled into view. The TV full guide has no room in a channel's cell: the selected channel's line stands beside **Show preview**, and **Retry** in the channel's menu.

---

### TV Web playback identity and seeking — PLAY-WEB-LOGO-001

**Proposed for Tv3PlayerBuffer.** On TV Web the 800 × 220 loading area
centred at (960, 420) always contains transparent artwork. Prefer the
matching series logo for episodes and the movie logo for movies. The
bundled transparent VIPTV mark covers pending, missing and failed art.
Keep the episode caption below, the real startup stage, the progress
fill and **Press Back to cancel**. A new item clears the old artwork.
Sound-only retains the mark without loading copy. Keep source choice,
cancel, retry, first frame and return focus as defined in §9.

**Review only for Tv3PlayerScrub.** During a preview keep the played
edge visible and place a single thumb at the destination. Above it show
the target clock with a signed offset from the current position.
Clamp the readout to the safe insets. Preserve intro, recap, credits,
buffer ranges, elapsed and remaining time. Left, Right, repeat, release,
commit and Back keep their transport behavior. No frame decoding, new
focus stops or changes to live TV. Check both directions, edges, hour-long
titles, unknown duration, seek cancellation and a rapid track change.

**TV Web playback header.** For on-demand video the same transparent
artwork identifies the series or movie above the player controls and
during seeking. Fit the logo in a 440 × 108 slot at (96, 54) and put
the episode caption below. Keep the delivery badge, live channel names
and live status. If the artwork is unavailable, use the transparent
VIPTV mark and retain the title in the smaller information line.

**TV Web control row.** In Tv3PlayerControls use a single
light pill for the focused action. Keep Play or Pause, Episodes, Audio
& subtitles, Source and Fit or Fill in a compact icon group at the left.
Reveal the focused name in place. Keep Next episode and Skip intro or
Skip recap labelled on the right while offered. Preserve available
actions, order, 700 ms hold behavior, Up and Down restoration, edges
and Back. No focus outline around the pill. Allow reduced motion.
Keep the button transitions on the browser compositor and respect
reduced motion. If a rapid sequence competes with video, apply focus
immediately until the sequence ends. Check the full row, film and live
layouts and a disappearing skip.

### Catalog collections — TV-COLLECTIONS-001

**Proposed for TV Web and wide app layouts.** Use Double Feature for
movies, The Lineup for series and Filmstrip for saved titles within
catalog browsing. Preserve Home, hero rotation, profile scope, filters,
item order, full grid access, Back and return focus. Skip empty or
unavailable collections. Reuse the current page of cards, keep a bounded
window, and retain the selected item while its replacement loads.
Keep transitions brief, honour reduced motion and avoid offscreen images.
Check empty lists, long titles, both edges, held keys and returning
from details. Phone and tablet layouts stay as they are.

## 10. Player controls

| | P (portrait) | D | T |
|---|---|---|---|
| Layout | Header (back, title, S·E), video with the transport centred over it, timeline, tools rows | Overlay: header top-left, timeline, left group (−10, play, +10, next) and right group (Episodes, Streams, Audio & subtitles, mute, volume, speed, Fit, Fullscreen, Close) | Status top-right, NOW PLAYING + title, timeline, controls row, legend |
| Play / Pause | 54 accent disc | 52 accent disc | 72 pill (focused = off-white) |
| Other buttons | 44 transparent | 44 transparent | 72 round, white at 0.12 |
| Volume | Hidden | Slider (disabled when the engine cannot set it) | None |
| Track popups | Bottom sheet, viewport − 32 wide, maximum 80% player height | Bottom-end popover, up to 680 × 600, two track columns and wrapping settings; contained scrolling | Bottom focus panel, maximum 600 × scale high, three columns and pinned timing/footer row |

- **Audio & subtitles (proposed, PLAY-TRACKS-001):** persistent transport access,
  distinct Audio, Embedded tracks, Provider subtitles, Appearance and
  Synchronization groups. Language groups expand into exact release choices;
  show pending intent immediately and keep the selection check on the
  renderer-confirmed track until acknowledgement. This qualifies track-selection
  optimism in §9. Fixed two-line rows, check slots, geometry and nested focus are
  owned by [the panel contract](../specs/behavior/player-audio-subtitles-panel.md).
- **Timing overlay (proposed, PLAY-SUBTITLE-SYNC-001):** one compact surface,
  signed acknowledged effective correction and operational status above
  Earlier/Later and Auto/Reset/Undo. Audio sync is separate, without Auto. Use
  [timing geometry and input rules](../specs/behavior/subtitle-synchronization.md)
  for 100 ms press, accelerated hold, pending values and return focus.
- **Player episodes/settings/recovery (proposed, PLAY-CONTROLS-001):** dedicated
  thumbnail/coordinate/title/progress rows, independent Playing status, one focus
  target and contained scroll. Settings separate Language, Appearance with live
  sample, and Synchronization. Native desktop stays local; Roku exposes Fix
  missing sound with bounded same-source audio-first recovery. Exact geometry,
  errors and acceptance: [playback controls](../specs/behavior/player-playback-controls.md).

- **Skips:** **−10** and **+10** move ten seconds back and forward on P, tablet and D.
- **Timeline:** accent played fill, a lighter buffered segment, and a white knob. The time labels are `[12:48]` / `[52:10]`. While a seek is in progress both labels follow the knob — the current label reads the target time, the remaining label the time left from it — and on commit they read playback again. A preview bubble sits 6 dp above the bar: a surface chip with a 6 dp radius reading the target time in tabular figures, centred on the knob and clamped so it stays inside the player. It shows while dragging on P, tablet and D and while hovering the bar with a pointer on D, and hides on release or when the pointer leaves; a stream with no duration shows neither. T keeps its own still preview.
- **Narrow phones (P):** the tools row wraps onto as many lines as its labels need — a label may wrap between words, never inside one. Every tool stays drawn and reachable at any width; nothing hides behind a scroll.
- **Phone transport position (P, phone landscape):** the play button's centre is the player's centre, horizontally and vertically, on every phone size and orientation, whatever the tools rows' height. It moves up only when the centred transport would come within 12 dp of the chrome (the timeline block with its 12 dp top padding), and then only by that overlap, keeping the 12 dp gap; it moves sideways only to stay out of a display cutout. Acceptance: at 390×844, 412×915, 844×390 and 320×640 the play centre equals the player centre (±1 dp); in a frame too short for that, the transport sits 12 dp above the chrome and keeps the horizontal centre ([app#1139](https://github.com/viptv-org/app/issues/1139)).
- **Font scale (P, tablet, D):** the overlay's own text follows the system font scale up to 1.3×. Beyond that the transport and tool rows keep their bands so no label breaks mid-word and the transport never meets the timeline; the map, sheets and every surface outside the player keep the full scale. The player's popovers share the cap, and the Audio & subtitles sheet scrolls so no setting is lost.
- **Showing and hiding (P, tablet, D):** the whole control layer fades in over 200 ms (`motion.arrive`) and out over 200 ms (`motion.leave`) as one layer; nothing slides or scales, and the video frame never dims, zooms or letterboxes. The 5 s idle timer and the paused, buffering, failed and open-panel rules are unchanged, and a key or a tap starts the fade in that frame. Reduced motion switches it in one frame. TV keeps its own 200 ms fade in and 300 ms fade out. [MOTION-001](../specs/behavior/motion.md#8-player-controls-showing-and-hiding).
- **Skip prompts and automatic skips (PLAY-AUTO-SKIP-001):** inside a marked intro, recap or credits segment the **Skip intro** / **Skip recap** / **Skip credits** prompt sits at the bottom end (P, tablet, D: 44 high, 24 from the end, 12 above the timeline and at least 104 from the bottom; T: 280×72, 96 from the right, 112 from the bottom). With **Skip intros and recaps automatically** or **Skip credits and outros automatically** on, a segment that playback runs into skips itself and the same slot shows `Skipped intro` · **Undo** for 5 s; a segment the viewer seeks or resumes into plays. Rules, geometry and acceptance are in [auto-skip-segments.md](../specs/behavior/auto-skip-segments.md).
- **Up Next (end panel, PLAY-NEXT-AUTOPLAY-001):** when a series episode ends, a panel over the last frame. TV: a right-hand column with "Next episode", the episode, its facts and description, **Play next episode** and **Keep watching credits**, and a footnote. Phone, desktop and web: a bottom strip with a 128×72 still, "Up next", the episode and runtime, **Watch credits** and **Next episode**. With **Autoplay next episode** on, the primary action reads "Next episode in [N]" for 3 s inside a ring that empties (number only with reduced motion), then plays. Any viewer action cancels it. Geometry and copy are in [next-episode-autoplay.md](../specs/behavior/next-episode-autoplay.md#panel-layout-and-copy); the earlier "Starts in [8]" card with Play now / Cancel is retired. After the setting's run of countdown-played episodes with no input (3 by default) or 90 minutes without input, the panel is replaced by the full-screen **Are you still watching [Series]?** prompt over the next episode's still, with **Continue watching** and **Back to the show** ([spec](../specs/behavior/next-episode-autoplay.md#are-you-still-watching)).
- **Playback info:** key / value rows in monospace (decoder, transport, container, delivery, codecs, resolution).
- **Responsive picture mode:** a 44 px toggle labelled with its mode, **Fit** or **Fill**, with no icon: on D the last control before Fullscreen, on P the last fixed control of the tools row, after **Lock**. It carries the accent while Fill. Fit (the default) contains the full picture; Fill covers the viewport with centered crop. Its state and transitions are in [WEB-PLAYER-FIT-001](../specs/behavior/responsive-player-fit-fill.md). Existing static player renders predate this control.
- **Caption appearance (PLAY-TRACKS-001):** inline preferences save to the profile
  and restyle the subtitle immediately. Until an edge style is picked, no box
  means an even black outline, 5% of text size per side; a box means no outline.
  Captions stay above bottom controls. Values, renderer limits and rollback are
  owned by [Caption look](../specs/behavior/player-audio-subtitles-panel.md#caption-look).
- **Streams (SRC-DRAWER-001):** opens the source picker over the player (D drawer, P sheet, P landscape end sheet, tablet drawer, T panel) with the playing source marked **Playing**; the player stays mounted and keeps playing, Escape / Back / × / scrim close only the picker, the playing row closes it, and another row replaces the stream in place. **Choose another source** on the failure page opens the same picker. Rules and acceptance are in [source-drawer.md](../specs/behavior/source-drawer.md#in-the-player).
- **Errors:** one page on every platform, from the same state: **"This source stopped working"**, the source's failure (`[Source] didn’t respond. Choose another source.`, adding `to continue from [time]` when playback had a position above 0), then **Try [next source]** / **Choose another source** / **Back**. Phone and tablet keep the title and the back chevron in the header; desktop and web put **Back** in the row. On phone and tablet the header stays put on the player and on every page that replaces it in place: the arrow on the 24 dp gutter with its 44 dp target extending outward, its centre 46 dp below the status bar, and the title beside it. There is no Details disclosure. "Playback could not be restored" appears on resume. A source that served a "still being prepared" clip instead of the title uses the same page with **"This source isn't ready yet"** and **Try again** / **Choose another source** / **Back** (proposed, [SRC-STAND-IN-001](../specs/behavior/stand-in-clip.md)). When the video arrived but no picture came, the headline is **"This device couldn't show the video"**; for a download that can't be played it is **"This download stopped working"**. Both put **Try again** first (proposed, [PLAY-LONG-WAIT-001](../specs/behavior/long-wait.md)). A downloaded file that ends too early reads **"This download is incomplete"** without a connection, or when no stream is found, and has no **Try again**; otherwise a stream takes over (proposed, [DL-INCOMPLETE-001](../specs/behavior/incomplete-download.md)).
- **Playing on a TV (iPhone and iPad, proposed, [PLAY-CAST-001 § Direct AirPlay](../specs/behavior/cast-to-tv.md#direct-airplay)):** `color.bg` covers the picture. The label is centred, up to 460 wide with 24 side padding, and ends 20 above the play button's place, so it never moves when the controls show or hide: the AirPlay glyph (20), 10, then **Playing on [device]** 16/600 on one line, ellipsized. A provider subtitle adds a second line 4 below, 13 `text.secondary`, centred. Where two lines don't fit between the title and the play button (568 × 320), the label shows only while the controls are hidden, in the middle of the screen; while they show, the title's second line (12/16 `text.secondary`) reads **Playing on [device]**, or the subtitle note alone when there is one. It is one polite live region. The opening screen, the end panels and the failure page replace the label.
- **Web player AirPlay (proposed, [PLAY-CAST-001 § Web player AirPlay](../specs/behavior/cast-to-tv.md#web-player-airplay)):** the web player's cast slot, before picture in picture: in the right group from 1000 wide, in the first row below 1000. A 44 round target, Apple's AirPlay glyph 24, `text.primary`; the accent on an accent 0.16 disc while a TV plays; shown only while a target is available and no Cast sender is available; accessible name **AirPlay**. While the TV plays, the label **Playing on TV** and its subtitle note stand on `color.bg` as in **Playing on a TV** above. Failure notice **Couldn't play on the TV. Playing here.** in the player notice pill.
- **Picture in picture (iPhone and iPad, [PLAY-PIP-001](../specs/behavior/ios-picture-in-picture.md)):** the web player's control in the web player's place: a 44 round target, glyph 22, after **Next episode** and before **Mute or unmute** below 1000 wide, last in the row from 1000. `text.primary`; the accent on an accent 0.16 disc while the window shows; dimmed while iOS can't open the window; absent on a device without one. While the window shows, `color.bg` covers the picture and the label of **Playing on a TV** stands in its place, with the picture in picture glyph (20), **Playing in picture in picture** and, only with a provider subtitle selected, the note under it. Everything else about that label holds, 568 × 320 included.
- **iPhone and iPad (proposed):** the player fills the window, so it has no Fullscreen button. The status bar hides and the Home indicator hides until the viewer reaches for it, from opening the player until it closes. The system AirPlay button ([PLAY-CAST-001 § AirPlay](../specs/behavior/cast-to-tv.md#airplay-iphone-and-ipad)) sits at the end of the header: a 44 target level with Back, its glyph on the 24 gutter as Back's is, `text.primary`, the accent while a TV plays. It fades with the controls, and the title ends 12 before it.
- **Live:** no timeline or next. It shows the channel name, "Live TV" and the live dot, and audio / exit only on TV.
- **Live guide and banner ([LIVE-TV-001](../specs/behavior/live-native-tv.md)):** TV Live: the web/desktop Live layout at TV scale — the search field (460 wide) and one chip row with **Group**, **Favourites** and **Organize**; the selected-channel panel, a 320 × 180 tile on the left with **[number] · [name]**, the quality badge and the **Watch**, **Favourite channel** and **Full guide** buttons to its right; then the grid: a **Channel** header over the channel column (number, logo, clean name with the quality badge under it), 276 wide at web type and scaled with the TV name type (16/13 × the TV text size, about 340 at 1×) so full names fit, 60-tall rows with 6 gaps, taller at a larger text size so both lines of every cell fit (TV-TEXT-001, §9), about 2.5 h across the rest of the width in 30-minute columns, a 2-wide `#FF5A4E` now line; programme and Live blocks radius 8 with the title over the start time, `raised` while on now, `surface` after, the selected row ringed 2.5 in the accent across its channel cell and block (§7). Every gap in a row is a Live block; gaps under 3 minutes are absorbed by the block before. Banner: a bottom scrim 420 tall (0 → 0.94), the number 54 display over a 150 × 96 logo, title 38 display, a 620 × 5 bar between start and end times, clock and the **Last** pill on the right. Phone Live: the same controls, panel and grid at phone size — the search field across the page and the chip row under it (one line in landscape); the panel's 132-wide 16:9 tile beside **[number] · [name]**, the guide and time lines, with **Watch**, **Full guide** and the icon-only favourite star under them, collapsing to a 48-tall strip in landscape; a sticky **Channel** column 56 wide (64 in landscape) with the logo over the number, and above each row's 48-tall blocks a name strip that stays put while the timeline scrolls: the clean name (wrapping, never truncated), the quality badge, the favourite star and the group; rows with 4 gaps, the tile, strip and blocks one tap target ringed together when selected, the TV blocks and now line, **Jump to now** floating at the bottom.


## 11. TV remote (phone, Watch on TV) — Android phone and tablet

**Status:** shipping for the KMP app on Android phone and tablet
([AND-038](../docs/platforms/ANDROID_DESIGN.md#and-038--android-phone-and-tablet-vizio-remote-2026-11-02)),
superseding the earlier exclusion. The **Watch on TV** settings row ships on app
`main` at `09fef5c7` (app#486, [app#512](https://github.com/viptv-org/app/pull/512)):
`SettingsRow.WatchOnTv` in the This device group, gated by
`watchOnTvAvailable()` to non-television Android UI modes (phone and tablet),
reading **Off** until a TV is paired and then the persisted TV name, with
**Use this phone as a Vizio TV remote** as its note. The setup flow ships on app
`main` at `04599d57` (app#487, [app#520](https://github.com/viptv-org/app/pull/520)).
The remote surface — the 44 dp header button, the one-time tip and the
bottom-sheet remote — ships on app `edge` at `cc3684a0` (app#488,
[app#536](https://github.com/viptv-org/app/pull/536)), not yet promoted to
`main`; the tablet's copy of the header button ships at app `c1fdac7b` (app#540,
[app#546](https://github.com/viptv-org/app/pull/546)). TV, iOS, desktop and web
do not adopt it, so the desktop title bar's
cast and remote buttons have no caller and draw nowhere. A TV signs in with
**Settings › Account › Add a device**, which approves the code the TV shows;
that page is the pairing story, not this one. Still proposed: the full **Watch
on TV** settings page (a TV card with **Open the remote**, the Remote-button /
Vibrate / Keep-screen-on toggles, **Change TV** and **Forget this TV**), the
error and permission lifecycle (app#489), and the browser **Watch on TV**
dialog (`PhCastUnavailable`). The rules below describe the remote that ships
and name the parts that remain proposed.

**Rules**
- Off by default. The **Watch on TV** row reads **Off** until a TV is paired,
  then the persisted TV name, with **Use this phone as a Vizio TV remote** as
  its note. It opens the **Watch on TV** page — the setup flow while no TV is
  paired, and a status card (name, value, note) once one is, with no **Open the
  remote** action or toggles yet. The opt-in and the chosen TV (name and
  `https://` origin) persist device-locally, never to a server or profile.
  Nothing else changes for people who never set it up.
- Setup is a pushed page flow, not a dialog: intro → choose your TV (bounded
  search) → manual IPv4 → PIN → connected. The intro says what the remote does
  and does NOT do (nothing playing on the phone moves to the TV) before
  discovery starts, and reads "VIPTV searches your local network only to find
  your TV." The search is bounded (16 results, 30 s) and adds candidates as
  they arrive; a failed search offers manual entry. The manual step takes a
  private IPv4 address (optionally `:7345` or `:9000`) canonicalized to `https`.
  The PIN page pairs as soon as the 4th digit goes in. Android SDK 36 requires
  no runtime local-network prompt.
- **Remote button (phone and tablet):** once a TV is paired, a 44 round button
  (surface-1, remote icon 20) sits next to the avatar in the header of Home,
  Live and My List. Home is the discover surface on phone and tablet, which
  have no Discover page; no other page and no other platform shows the button.
  Its label is "TV remote: [TV name]". It never goes in the bottom nav. The
  first time it appears, a one-time tip (a 260-wide off-white bubble with
  `on-light` text) reads **Your TV remote** / "It stays up here on Home, Live
  and My List. Turn it off in Settings › Watch on TV." with **Got it**;
  dismissing it persists. The tablet's button sits at the top-right of its
  header row.
- **The remote** is a phone bottom sheet (radius 30 top, `Palette.surface`,
  scrim 0.62, navigation-bar padding, scrolls):
  - Header: a 44 TV tile (radius 12, raised) + the TV name (17/700) + a status
    line (**Connected · [host:port]** while online, the host alone while it is
    still checking, **Not reachable** with a wifi-off icon while offline) + a
    44 close button.
  - **Open VIPTV on TV**: the accent primary, full width, 54 tall, shown while
    the TV is reachable or being checked; while offline it is replaced by the
    offline card.
  - A Buttons / Swipe segmented control (232 wide, 40 tall).
  - Buttons mode: a 272 round pad (raised, hairline) with 88 arrow targets and
    a 104 off-white OK. Swipe mode: a 358 × 272 touchpad (raised, radius 28,
    "Swipe to move · Tap for OK"), narrower on small screens; a swipe past
    32 dp sends one direction, a tap sends OK.
  - Bottom row: Back, Play, Pause (64 round, `surface-3`, labels 12/600 in
    `text-tertiary`), and two 64 round volume keys (− / +) under a **Volume**
    caption. Commands serialize into an eight-command bounded queue and are
    dropped beyond it, with no replay on return.
- Vibrate on every key press and keep the screen on while the sheet is open.
  Both ship always-on on the phone remote; settings toggles for them are still
  proposed (see the settings bullet).
- **TV not reachable:** the Open button is replaced by a raised card
  ("Can't reach [TV name]", "Turn the TV on and check it's on the same Wi-Fi as
  this phone.", a **Try again** text button), and every control drops to
  opacity 0.4. Only transport, HTTP-status and authentication failures take the
  TV offline; a single rejected command does not.
- **TV at a new address:** when the paired TV doesn't answer, the remote
  searches the local network once in the background and the card reads "Looking
  for [TV name]…" with a progress ring. **Try again** stays in its place, dimmed
  and disabled, until the search ends, so no button moves. A TV counts as
  the paired one only when it presents the pinned certificate, never by name.
  The pairing, its token and its pin then move to the new address and the remote
  connects without a new PIN. When the search finds nothing the card goes back to
  "Can't reach [TV name]"; **Try again** checks the address and searches again.
- **Pairing PIN:** 4 boxes 64 × 72 (radius 18). It pairs automatically when the
  4th digit goes in, so there's no confirm button. **New PIN** starts a fresh
  challenge and **Cancel** leaves it. The page shows no certificate fingerprint:
  the app pins the TV's certificate on first pairing, and the TV displays
  nothing to compare a fingerprint with, so the four-digit PIN is the only
  pairing proof. The page says that a PIN is showing only once the TV accepted
  the request. When the TV refuses, "Can't pair with [TV name]" replaces the
  title and one line says why and what to do on the TV (copy.md).
- **Forget:** the TV leaves the list in the same frame and its token and pin are
  cleared at once, whether or not the TV is on. The pairing on the TV is ended in
  the background, with no message when the TV doesn't answer.
- **Watch on TV settings (still proposed):** a TV card (name, status, "Open the
  remote"), then Remote (Remote button, Vibrate on press, Keep screen on) and
  TV (Change TV; Forget this TV, danger). Forgetting the TV turns the feature
  off and removes the button. None of this ships yet: the Watch on TV page is
  the setup flow or the status card only.
- Phone **browsers** can't pair: web, desktop, iOS and TV simply have no row,
  and the proposed `PhCastUnavailable` dialog that points to the desktop app
  does not ship.

**Screens (boards only; no layout draws them):** PhTvSetup, PhTvSearch, PhTvNoAccess, PhTvManual, PhTvPin, PhTvDone, PhHomeRemote, PhRemote, PhRemoteSwipe, PhRemoteOffline, PhTvSettings, PhTvForget.

## 12. Motion

Pointer and touch layouts (P, tablet, D) animate; TV keeps the motion it already has, and nothing here is added to it. [MOTION-001](../specs/behavior/motion.md) owns the platforms, reduced motion and acceptance scenarios; this section is the component view.

| Token | Value | Used for |
|---|---|---|
| `motion.response` | 120 ms | What the pointer's own movement causes: hover fills, press scales, a chip filling, a carousel dot resizing |
| `motion.arrive` | 200 ms | Content arriving in place: a list item, a hero slide, a page crossfade, a popover or dialog, player controls |
| `motion.leave` | 200 ms | Everything leaving, at every size |
| `motion.panel` | 300 ms | A sheet or a drawer entering from its own edge |
| `motion.stagger-step` | 30 ms | Between two list items entering in one row, eight items at most |
| `motion.easing-standard` | `cubic-bezier(0.2, 0, 0, 1)` | Everything arriving, every state change |
| `motion.easing-exit` | `cubic-bezier(0.3, 0, 1, 1)` | Surfaces leaving |

| Component | Motion |
|---|---|
| Page area | Crossfade: the outgoing page out over 120 ms while the incoming page comes in over 200 ms. The nav, header, title bar and rail stay still; a page under an overlay, the player, startup and sign-in do not fade. |
| Bottom nav pill, rail item | Fill changes over 120 ms; the pill does not slide between tabs |
| Card | Hover scrim, ring and disc fade over 120 ms; press scales the art frame to 0.98 |
| Button, row, player control | Press scales to 0.97, 0.99 and 0.94; the press returns on release |
| Hero carousel | Art, logo, text and actions crossfade over 200 ms with no travel; the active dot grows into its pill over 120 ms; the hero's footprint never changes |
| Continue Watching preview (D) | Hero crossfades to the preview and back over 200 ms; the carousel pauses and resumes where it paused |
| Sheet, drawer | Container travels its own height or width over 300 ms; the scrim fades over 200 ms; every exit takes 200 ms |
| Dialog, popover, chip list | Fade from 0.98 scale over 200 ms; exit fades out over 200 ms without travel |
| List item | Fade over 200 ms plus an 8 dp rise, 30 ms apart, eight per row; only on a page's first load. A refresh and paging never animate, and a skeleton crossfades in place |
| Player controls | The whole layer fades in and out over 200 ms; the video frame never moves or dims |
| Pull indicator | The library's own drag, settle and return; the one motion VIPTV does not re-time |

Every duration and easing above is read through the app's `motionSpec()`, which snaps under reduce motion: the change happens in the same frame as its state change. Progress bars, spinners, the hero rotation and the Up Next countdown number keep running. No motion delays an action, and no item adds copy.

## 13. Empty states and artwork

**Rules**

- An empty state says what the page is, why it is empty, and the one action that
  fixes it. It is a page, not a dialog: no scrim, no centred card, no
  illustration inside a frame.
- A first-run empty state may carry full-bleed artwork (Live's is a
  photograph); every other empty state is text on the page ground, next to the
  filters it belongs to. A page never draws two empty states at once.
- The artwork sits behind the page area only — under the navigation, the
  phone header, the rail and the title bar, which keep their own grounds. It is
  `cover`-anchored centre, a `bg` scrim is drawn in code over it, and it is
  decorative: no accessible name, because the heading, body and actions carry
  the meaning. The scrim is not part of the image.
- Filter chips are not drawn on a page with nothing to filter. An empty state
  caused by a filter keeps the row, because the row is the way out.
- One primary action per empty state, plus at most one secondary. Loading is a
  skeleton in the page's own row shape, never a "Loading…" line, and never an
  empty state while a request is open.
- An action the signed-in account may not take is replaced by one line naming
  who can take it. The line takes the action's place, so nothing else moves.
- A list page with nothing to show draws one **page state block**: a decorative
  icon, the page's headline, one line of help and its actions, centred in the
  page area on the page ground. It is never a card, a surface, a banner or a
  toast, and never a row above the content. Home, Continue Watching and My List
  use the icon-tile form; a catalog page (Discover, Movies, Series, Anime) uses
  the bare-icon form ([W3BrowseEmpty](reference/screens/html/web/W3BrowseEmpty.html),
  [D3BrowseEmpty](reference/screens/html/desktop/D3BrowseEmpty.html),
  [Tv3MoviesEmpty](reference/screens/html/tv/Tv3MoviesEmpty.html)).
- A failed page load draws the same block in the failure form: a cloud-off
  icon, the page's **Couldn’t load [page]** headline, the message the request
  read and **Try again**. A failed action never becomes a page state: the page
  keeps its content and the failure stays on the control that acted (§9 rule 5).
- **A message that doesn't fit (P, and W in a phone's short window; proposed,
  PAGE-MESSAGE-001):** a page that only says something (an empty or failed
  page or search, Live's set-up page, a title that couldn't load, startup, the
  update page, the player's failed, finished and **Are you still watching?**
  pages) rests where its layout puts it while it is clear of the docked bars.
  When its place is covered, it moves to the middle of the free room above them.
  When it is taller than that room, the page scrolls, and the title, chips and
  dates above the message scroll away with it; the player's back control stays.
  At every text size every line and button can be reached above the docked bars,
  and no line or label is cut. Nothing changes at text size 1.0 on 390 × 844
  while no bar covers the message.

**States**

| State | Artwork | Filters | Actions |
|---|---|---|---|
| Live, no source (T, P, W) | `live-empty-wide` / `-tall` crops of one stadium photograph, full bleed | none | primary and secondary for the owner and local mode; a who line for a member or a paired TV |
| Live, source, no channels | none | Source chip while a second source exists | the retry, and Source integrations when the viewer may change sources |
| Live, source, still loading | none | as above | none; skeleton rows |
| Live, first request failed | none | none: no page names a source | the retry, and Source integrations when the viewer may change sources |
| Live, a search that matches nothing | none | the chip row stays | **Clear search** |
| My List, Discover, Search, Continue Watching | none | per [FILTER-CHIP-001](#2-chips-and-segmented-controls) | the page's own clear or browse action |
| Home, no catalogs | none | none: no catalog to filter | **Open settings** |
| Home, catalogs with no titles | none | none | the retry |
| Home, first request failed | none | none | **Try again** |
| Home, an action failed | none | unchanged | none: the control that failed draws the inline error, with its own Retry where it can help, and the hero and rows stay |

**Geometry** (the block's stack, gaps and copy are
[LIVE-EMPTY-001](../specs/behavior/live-empty-state.md))

| | Block | Headline | Body | Primary |
|---|---|---|---|---|
| T | x 96, width 840, centred in the page area | D 56/700, line 64 | 26/400, line 38 | 72 tall, radius 36, 26/700, off-white |
| W | x 40 (the Live page's own inset), width ≤ 620, centred | D 40/700, line 46 | 16/400, line 24 | 48 tall, radius 24, 16/700, accent |
| P | below the photo band, x 16, width 358, clear of the bottom bar's 80 dp box | D 34/700, line 40 | 15/400, line 22 | 54 tall, radius 27, full width, accent |

**Artwork**

One photograph in `assets/photography/`, inventoried in `assets/FILES.json` and
described in `assets/ASSET_MANIFEST.md`: the Volksparkstadion roof, its blue-lit
truss and the floodlit stands, by Mario Klassen under CC0 1.0, as a 1920 × 1080
wide crop for W and T and a 1080 × 1440 tall crop for P. A page draws the crop
once, `cover` and centre-anchored, then a `bg` gradient in code — wide
left-to-right 92 / 60 % at 45 % / 18 %, tall top-to-bottom 0 / 35 % at 40 % /
90 %, phone band 0 / 30 % at 45 % / 86 % at 80 % / 100 % — so the copy and
actions sit on the darkest part. Decorative: no accessible name.
[LIVE-EMPTY-001](../specs/behavior/live-empty-state.md#artwork) owns the crops,
the exact bytes, the source, the licence and the credit.

**Page state block** (Home, Continue Watching, My List, the Calendar, and a
catalog page's empty or failed state)

The facts are the same at every width: one icon, one headline, one line of help,
one primary action and at most one secondary ([M3MyListEmpty](reference/screens/html/phone/M3MyListEmpty.html)).
The block is centred in the page area on the page ground; it has no surface,
border, shadow or scrim of its own. The icon is decorative and carries no
accessible name; the headline is the page's heading and comes before the help
line in reading order.

The Calendar's two states are a page state and draw the block: a week with
nothing scheduled and a calendar with no source each set the copy.md sentence as
the headline, draw no help line, and offer **Manage integrations** as the
primary action. A single empty day inside a non-empty week is not a page state:
it keeps its inline day line above the list.

| | Block | Icon | Headline | Body | Actions |
|---|---|---|---|---|---|
| T | centred in the page area, width ≤ 980 | 96 round tile, `white .1`, 46 icon | 44/700, line 50 | 26/400, line 38 | one row, 16 apart, 18 below the body; 72 tall, radius 12, 26/700 |
| W | centred in the page area, side 20 | bare 30, or the 72 tile (radius 20) in the tile form | 22/700, line 25 | 14/400, line 20, ≤ 440 | one row, 8 apart, 6 below the body; 38 tall, radius 12, 14/700 |
| P | centred in the page area, side 20 | bare 30, or the 72 tile (radius 20) in the tile form | 22/700, line 25 | 15/400, line 22 | one column, 12 apart; 44 tall, radius 12, 15/700 |

The primary is off-white with `bg` ink. The secondary is `white .12` on P and T
and a 1 px `white .14` border on W. A skeleton in the page's own row shape is
the loading form; the block never says "Loading…". On T the block takes focus
on its primary action and its icon, headline and body are not focus stops. P and
W add no autofocus and keep the normal Tab order.

**Search with no query (T)** is the page's own content rather than a page state
block, and no board draws it: [Tv3Search](reference/screens/html/tv/Tv3Search.html)
draws the typing state. It draws [copy.md](copy.md#empty-states)'s
**Recent** · **Clear** · **Trending searches** at the page's own metrics:

- **Recent heading:** 30 × scale semibold on a 36 × scale line, in a 56 × scale row.
- **Clear:** an action at the heading row's end, 56 × scale tall, 24 × scale
  semibold, 32 × scale side padding.
- **Term row:** 72 × scale tall across the page's full width inside the 96 × scale
  insets, an 18 × scale search icon, the term at 24 × scale semibold on a 30 ×
  scale line; rows 8 × scale apart.
- **Sections:** the recent rows come first, then **Trending searches** 32 × scale
  below the last of them and its rows.

A row focuses like any other TV row — off-white fill, `bg` ink, the 4 px ring
drawn outside it. The field's Down enters the list at its first stop, Left from
any row returns to the field, and Select runs the term. Clear empties the recent
terms only, then returns focus to the field. A page with no recent and no
trending term keeps its normal results area rather than a blank.

## 14. Text over artwork

**Rules**

- Copy drawn over a title's or a channel's artwork keeps 4.5:1 against the
  brightest pixel behind it, and a flat white frame is the test.
- The page draws the scrim in code, in one of the stops below, and it is the
  ground at that opacity: `bg`, the OLED black, or, for the web Details hero,
  the browser dialog's own surface (`#181818`). A surface never invents its own
  stops; the app reads them from `Scrim` (`theme/Scrims.kt`).
- The stop under copy is opaque enough for `text.secondary` and `text.tertiary`
  as well as `text.primary` and `text.body`, because a hero draws all four.
- The scrim is not part of the artwork and adds no copy, motion or focus stop.
- A component's own opaque fill is not the artwork, and its label keeps 4.5:1
  against that fill: the LIVE badge's word is measured against the badge's
  glass, not against the frame behind it.

**Stops** (fraction of the surface, then the ground's opacity)

| Surface | Stops |
|---|---|
| TV hero, wide | 95, 90 at 46 %, 55 at 62 %, clear |
| TV hero, tall | 30, clear at 45 %, 90 at 80 %, ground |
| TV top navigation band | 94, 82 at 72 %, clear |
| Phone hero | clear to 45 %, 84 at 72 %, 98 |
| Phone hero, enlarged text | clear 104 dp above the copy, 70 at its top, 98 at the bottom of the hero |
| Tablet hero | 93, 84 at 50 %, clear at 72 %; and clear to 50 %, 84 at 76 %, 98 |
| Desktop Home backdrop | 30, 78 at 55 %, ground |
| TV Details, wide | 95, 92 at 46 %, 55 at 60 %, clear at 80 % |
| TV Details, lower band | clear, 95 at 60 % of the 480 px band that starts at y 600, ground |
| Phone Details artwork | 55, clear at 30 %, clear at 55 %, ground |
| Tablet Details pane | 30, clear at 30 %, 95 at 70 % |
| Desktop Details | 88, 92 at 50 %, ground |
| Web Details hero | clear to 30 %, 55 at 52 %, 86 at 70 %, the dialog's own surface |
| TV Live preview | clear to 58 %, 90 at 82 %, 97 |
| Live empty state, wide | 92, 60 at 45 %, 18 |
| Live empty state, tall crop | clear, 35 at 40 %, 90 |
| Live empty state, phone band | clear, 30 at 45 %, 86 at 80 %, ground |

On TV only "OK to watch" sits on the Live preview's picture, in the band at
its bottom edge. The LIVE badge keeps its own red fill above the band.

The Live empty state's crops, placement and credit stay
[LIVE-EMPTY-001](../specs/behavior/live-empty-state.md#artwork)'s; this table owns
the stop and the duty under it. Its phone band ends on the page ground and draws
its copy below the band, so only the wide and tall crops carry copy.

`TextOverArtworkContrastTest` in `viptv-org/app` renders every Home hero, every
Details layout, the phone and TV Live previews, the Live empty state and the TV
top bar over flat white artwork, samples the brightest background around every
drawn line and fails the ones under 4.5:1. It skips a line whose ground is a coloured fill
rather than the artwork, which is how the LIVE badge is left to its own colour.

## 15. Casting (proposed, PLAY-CAST-001)

Google Cast from Android phone, tablet and the web app in Chrome; AirPlay from
iPhone and iPad second. Rules, delivery, states and acceptance are in
[cast-to-tv.md](../specs/behavior/cast-to-tv.md). TV, Fire TV and the desktop
app never show these senders' controls.

- **Cast button:** the platform's own button and glyph (Android
  `MediaRouteButton`, web `google-cast-launcher`; iOS uses the AirPlay route
  button) with available, connecting and connected states. It draws only while
  a receiver is discovered. In the Home, Live and My List headers it is a 44
  round surface-1 disc with a 20 glyph, first of the header's round buttons;
  in the phone player's top bar and the web player's right group it is a 44
  transparent player button; the web title bar uses its existing cast slot.
- **Device picker:** the system dialog, not redrawn.
- **Mini controller:** at least 64 tall, `color.surface.2`, above the bottom nav (tablet:
  bottom of the content column; web: bottom bar), 12 side and 8 vertical padding: 48 art
  (radius 8), title 15/600 and **Casting to [device]** 13 `text.secondary`, one
  44 control (play/pause for VOD, Stop for live). VOD adds a 2 accent progress
  line on its top edge. Above text size 1.0 each line may take two rows and the
  bar grows with them, keeping 12 clear above and below the text ([Mini controller](../specs/behavior/cast-to-tv.md#mini-controller)).
  Tap opens the expanded controller. The Live row of the
  channel on the TV carries **On TV** (12/700, `color.accent`) after its name.
- **Expanded controller:** full-screen over the art blurred 40 and dimmed to
  0.4 on `color.bg`. Top bar 56 (down chevron, centred **Casting to [device]**,
  Cast button); art (live: channel logo centred on a 160 surface-2 tile, radius
  24; VOD: 16:9 backdrop, radius 16); title block; transport row (live: 64 round
  surface-3 **Channel down** and **Channel up** around a 72 accent **Stop**;
  VOD: −10, a 72 accent play/pause, +10, then the §10 timeline); a volume
  slider with mute; a tools row of 44 labelled buttons (**Audio & subtitles**,
  **Channels** on live, **Streams**, **Play here**). Disconnected and failure
  states replace the transport row with the message and two 54 tall actions.
- **Receiver (TV, 1920×1080):** **Ready to cast from [device]** under the VIPTV
  mark; the player opening screen while opening; the **Cast from [device]**
  toast top-centre for 4 s (surface-3, radius 20, 28 avatar, 24 × scale padding,
  §9 TV toast position) after a start or a channel change; the channel line
  bottom-left for 4 s on a change.

## Implemented component contracts (2026-10-19)

- **TV focus**: `TvFocusTreatment.kt` — `tvFocusOutline` (content), `tvFocusColumn`
  clamping (settings pages), `tvCardFocusOutline` (inset card ring). The outline
  must be applied *before* `graphicsLayer`/`clip`, otherwise it is clipped away.
- **TV card**: one accessibility node per card; focus only restarts the ring,
  play badge and caption colour; state labels/progress/cert come from `Card`
  fields per the canvas dictionary §A1.
- **TV shelf**: `1` card peeks on the leading edge and `2` on the trailing edge;
  scrolling is driven from `LazyListState.layoutInfo`, never a shadow index.
- **TV settings page**: sidebar 560 wide with the 72 px double-ring row, content
  column at x=640, rows 1184×96 radius 14; Up/Down clamp inside the content
  column, Left returns to the sidebar.
- **TV browse**: `BrowseFilterBar` above a 7-across grid at 1920 with
  232×348 cards, 16/36 spacing, 424 card (348 art + 76 caption), 460 row pitch, 96 inset, appending pages. `TvBrowseChrome`,
  the `TvLibrary*` filter files and `TvSourcesFilters` are deleted, so no TV
  page has a filter surface of its own.
- **Filter bar**: `FilterBar.kt` draws the one scrolling chip row (8 dp gaps, the
  group divider, a trailing "Clear" action chip) and picks the list container —
  the bottom sheet on a phone-width touch layout, the right panel on a TV, the
  popover everywhere else. `SearchableSelect.kt` is the chip and its list, and
  `QueryControlFilter` maps a provider control to a single, multiple, toggle or
  text chip. `BrowseFilterBar.kt`, `LibraryFilterBar.kt` /
  `LibraryControls.kt`, `SourceFilters.kt`, `LiveFilters.kt` and
  `CalendarControls.kt` build it for Browse, My List, the source picker, Live
  and Calendar. Live has no separate filter surface: `TvLiveFilters.kt` and
  `LiveSourceSelector.kt` are deleted. `FilterPatternScanTest` keeps retired
  filter surfaces from coming back and asserts the shared bars are composed;
  `TvFilterBarTest` walks the remote through the row and the panel. The TV row
  is a focus group, so a closing panel or Clear lands the remote back on a chip,
  and it reserves the outside ring's room so the scrolling edge never clips it;
  `LocalTvScale` (`TvFocusScroll.kt`) scales shared chips and the panel to the TV viewport.
- **Phone browse**: 3 cards across, cards fill their cell; the single filter bar
  only exists when the server supplied browsable controls.
- **Desktop browse**: 6 columns at ≥1200 dp, 4 below; cards fill their cell
  (`minmax(0,1fr)`), never a fixed width.
- **Desktop window**: one painted surface under the rounded frame so a host
  without a compositor cannot show an opaque black block.
