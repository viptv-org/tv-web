# PLAY-TRACKS-001 — Player Audio & subtitles panel and inline subtitle settings

Status: **proposed**, owner request 2026-11-04
([app#647](https://github.com/viptv-org/app/issues/647)). Source revision is the
app branch `feat/647-subtitle-panel-redesign` targeting `edge`
(`features/player/PlaybackTrackPicker.kt`,
`features/player/PlaybackTrackChoice.kt`); it becomes baseline once the PR
merges and device evidence is recorded.

## Intent

The player's **Audio & subtitles** panel looked cramped. Labels wrapped onto two
or three tight lines, the selected row clipped at the bottom, row heights were
uneven, the check column did not line up between columns, and the Audio column
showed an empty-state block. This contract fixes those rows and puts the
profile's subtitle settings — the same ones the **Subtitles & audio** Settings
page edits — compactly inside the panel, so a viewer changes them without
leaving playback.

## Panel

One panel serves desktop and web (the same component), with a phone sheet and a
TV panel for the focus model ([playback parity](#platforms)). It opens from the
transport **Audio & subtitles** button and closes with the same rules as before:
the ×, Escape/Back (key up), or the scrim. Desktop keeps its pointer behaviour;
the popover is focusable and keyboard focus stays inside on web.

- **Header:** the panel title **Audio & subtitles** and the × (accessible
  **Close track selection**). The panel's pane is titled **Audio and
  subtitles**.
- **Audio:** when zero or one audio track is known the column collapses to one
  quiet line, **Default audio**. With two or more tracks it lists one row per
  track; the selected one carries the check. A row's primary line is the
  track's name, or its language in full words when the file names none
  (**Japanese**), or **Audio track [n]** with neither. The secondary line is
  the language when a name is shown, then the channel layout — **Mono**,
  **Stereo**, **5.1**, **7.1**, otherwise **[n] channels** — joined with
  ** · ** (**Commentary** / **English · Stereo**). The language never appears
  twice and never as a raw code. TV's single-line rows join both lines with
  ** · **.
- **Subtitles:** **Off** as the first row, followed by one row per language.
  Provider sources that offer the same language are grouped into that single
  row: the primary line is the language in full words, the secondary line names
  the source or sources. Every embedded track is its own row: a track the file
  names shows that name as the primary line and its language in full words as
  the secondary line (**Signs & Songs** / **English**, **Full Subtitles** /
  **English**); an unnamed track shows its language alone, and a track with
  neither shows **Subtitle [n]**.
- The column shows **No subtitle tracks available** only when the player
  reports no subtitle track at all; a file whose text tracks are all off still
  lists them under **Off**.
- **Inline settings:** the compact settings below the two columns edit the
  profile's subtitle preferences and apply immediately (see
  [apply](#apply)). They are **Show subtitles** (mode), **Language**,
  **Size**, **Background**, **Text colour**, **Edge style** and **Position**:
  on D the first four in one row under both columns and the last three in a
  second row, stacked on P. On D a divider separates the Audio and Subtitles columns, and a
  horizontal divider separates the columns from the inline settings row.
- **Footer:** the **Subtitles & audio settings** link stays and opens the full
  page, unchanged.

## Track rows

Every subtitle row is a fixed height, never wraps, and never clips:

- The primary line is the language name in full words (**English**,
  **Croatian**); the secondary line is the source, quieter and smaller
  (**OpenSubtitles v3**). A single source shows it alone; several sources of
  one language join with ** · **.
- Both lines ellipsize at the end (`TextOverflow.Ellipsis`, one line each). A
  long name that would clip is cut with an ellipsis, never wrapped.
- The selection mark sits in a fixed-width slot at the start of the row, so the
  checks in the Subtitles and Settings columns share one vertical line.
- Selecting a grouped language selects the first source of that language;
  **Off** selects no subtitle. The existing selection note
  (PLAY-SUBTITLE-MODE-001 #3) still holds: a manual choice stops automatic
  choices for that playback.
- While the picture is on a TV through AirPlay, provider rows are disabled and
  their secondary line reads **Not available on the TV**; under the inline
  settings one line says that subtitle styles don't apply there
  ([Direct AirPlay](cast-to-tv.md#direct-airplay)).

## Inline settings

The panel edits the profile preferences the **Subtitles & audio** Settings page
owns (`subtitle_mode`, `preferred_subtitle_language`, `subtitle_font_scale`,
`subtitle_background_color`, `subtitle_text_color`, `subtitle_edge_style`,
`subtitle_lift`). Values and copy are shared; the panel is the short form and
the page the full one:

| Setting | Values | Preference |
|---|---|---|
| **Show subtitles** | **Always** · **When audio isn’t [language]** · **Never** | `subtitle_mode` (+ `subtitles_enabled`) |
| **Language** | **Default** then the language list | `preferred_subtitle_language` |
| **Size** | **Small** (0.75) · **Medium** (1.0) · **Large** (1.25) | `subtitle_font_scale` |
| **Background** | Panel: **None** · **Box**. Page and TV: **None** · **25%** · **50%** · **75%** · **100%** | `subtitle_background_color`, `#AARRGGBB`; None is `#00000000`, the steps are alpha `40`, `80`, `BF` and `FF` |
| **Text colour** | **White** (`#FFFFFF`) · **Yellow** (`#FFE16B`) · **Blue** (`#7AE0EC`) · **Green** (`#B5EF98`) | `subtitle_text_color` |
| **Edge style** | **Outline** · **Shadow** · **None** | `subtitle_edge_style` (`auto` · `outline` · `shadow` · `none`) |
| **Position** | **Bottom** (0) · **Raised** (10) · **High** (20) | `subtitle_lift`, a whole percent of the player's height, 0–40 |

- **Defaults** are Medium, None, White, `auto` and 0: white text with a black
  outline at the usual size and place. A missing preference is its default.
- **Edge style** `auto` is what a profile has until its viewer picks one: an
  outline without a box and nothing with one. The control has no fourth choice;
  it selects what is drawn, so **Outline** without a box and **None** with one.
- **Background** steps keep the colour of the box on screen and change its
  opacity. The control selects the step nearest to a stored opacity, and only a
  press stores the step's own value: a box stored at 70% is drawn at 70% until
  then. **None** stores no box, so **Box** in the panel brings back the box this
  player session last showed, or a black one at 75% when it showed none.
- A stored value between the choices (a custom colour, a lift of 15) is drawn as
  stored. Text colour then selects nothing and reads **Custom** on TV; Size and
  Position select the nearest choice.
- A server that doesn't send `subtitle_edge_style` and `subtitle_lift` can't
  store them. **Edge style** and **Position** are then left out of the panel and
  the page, and subtitles are drawn with the defaults.
- **Size**, **Background**, **Edge style** and **Position** are segmented
  controls shown inline, **Text colour** is a row of swatches named by colour. Each
  segment is measured to its label, so segments take proportional width, labels
  stay on one line and never reach the pill edge; the selected segment has a
  light fill with dark ink. **Show subtitles** and **Language** are radio rows
  whose value opens the same one-choice dialog the Settings page uses; choosing
  a value returns to the panel.
- **Extra large** (1.5) stays on the full page only, so the panel's Size stays
  three segments.
- What each choice draws is in [Caption look](#caption-look).
- Baseline paths without live cue correction do not offer subtitle timing.
  The capability-gated provider-caption prototype is specified separately in
  [PLAY-SUBTITLE-SYNC-001](subtitle-synchronization.md); it does not imply support
  in every renderer or delivery.

### Caption look

One look applies on every platform, to embedded and provider subtitles alike:

- **Outline** (the default without a box) is a solid black outline of even
  width on every side. It is 5 % of the text size on each side, so it
  stays thin at **Small** and grows with **Extra large**; it is not a one-sided
  shadow. libmpv keeps its own outline width.
- **Shadow** is a black shadow below and to the right, offset by 6 % of the text
  size, with a soft edge of the same size where the renderer can blur.
- **None** draws the text alone.
- A **box** is drawn behind the text and its edge. Until the viewer picks an edge
  style, a box has none.
- A stored background that is fully transparent or cannot be read counts as
  **None**.
- The outline stays when the viewer picks another text colour and when a cue
  carries its own colour, size or background; an authored cue background is
  drawn behind the outline.
- A styled ASS script drawn by libass keeps its authored outline and shadow.
  When libass is unavailable, the fallback renderer cannot read them and draws
  the black outline.
- Bitmap subtitles (PGS, DVB, VobSub) are drawn as they came.
- The sample on the **Subtitles & audio** page draws every choice, Position
  included, the same way as the player, and changes in the frame of the press.

### Position

- Subtitles rest at the renderer's usual place, and Position lifts them from
  there by its share of the player's height.
- While the controls show, and on T while the Audio & subtitles panel shows,
  subtitles sit just above them when their own place is lower. They return when
  the controls hide. Nothing the player draws at the bottom ever covers them.
- They never leave the screen: in **Fill** they are placed on the visible part
  of the picture, and neither the lift nor the controls push them past the middle
  of the player. This holds for letterboxed, pillarboxed and cropped pictures and
  for a phone held either way.
- A cue the file places itself (WebVTT line settings, a positioned script line)
  keeps its place. Only the controls move it.

### What keeps its own style

- **ASS/SSA** scripts keep their authored fonts, colours, edges and places.
  Edge style and Position never restyle one. On desktop a chosen text colour or a
  box still overrides the script, and its edge style goes with it. Without libass
  on Android the fallback renderer follows the profile.
- **Picture subtitles** (PGS, DVB, VobSub) have no text to style. No setting
  changes them.

### What each renderer can do

| | Android, Android TV (Media3) | Desktop (libmpv) | iPhone, iPad | Web |
|---|---|---|---|---|
| Size, Text colour, Background | Yes | Yes | Yes | Yes |
| Outline, None | Yes | Yes | Yes | Yes |
| Shadow | Yes | Yes, with a hard edge | Yes | Yes |
| Shadow with a box | Yes | No: the box is drawn alone | Yes | Yes |
| Position | Yes | Yes | Yes | To the nearest text line |

- Where a shadow can't be drawn with a box, the choice stays and one quiet line
  under **Edge style** says **No shadow with a background here.**
- While the picture plays on a TV through AirPlay, or in the iPhone's picture in
  picture window, the system draws the file's subtitles in its own style.

### Apply

- **Size**, **Background**, **Text colour**, **Edge style** and **Position**
  show the new choice in the frame of the press, restyle the subtitle on screen
  at once and save to the profile. When the save is refused, the control and the
  subtitle go back together.
- The same holds on T, where a size picked in the panel is saved too.
- **Show subtitles** and **Language** save immediately and the panel shows
  the saved value at once. They govern auto-selection, which runs when a track
  changes or the next playback opens; a track already chosen is
  left alone (the manual-choice rule).

## Geometry

Platform keys follow [components.md](../../viptv-design-system/components.md)
(P phone, D desktop app and web, T TV). Reference frames are desktop 1440 × 900
and 1280 × 800.

| Layout | Panel |
|---|---|
| D (desktop app, web) | Bottom-right popover above the transport bar: end inset 150, bottom inset 76, width up to 680, height up to 600. It stays inside the player at 1280 and 1440 wide, and every inline setting is visible without scrolling. In a player too short for that, the panel's content scrolls as one. |
| P | Full-height end sheet, 0.82 × window wide, single-column stack (Audio, Subtitles, inline settings) |
| T | Bottom focus panel, 1920 × 1080, 540 × scale tall: Audio, Subtitles and Subtitle style columns, 520 × scale wide each |

On D the two track columns sit side by side, divided by a vertical rule, above
the inline settings, which take two rows under a horizontal rule; on P they
stack vertically so the grouped two-line rows have room on a 390-wide screen.

The transport bar the popover sits above skips **−10** and **+10** seconds on
every platform (`components.md` §10).

## Platforms

- **P (phone):** the end sheet keeps the pointer model (tap to choose, swipe/×
  to dismiss). Inline settings stack at the bottom of the sheet.
- **D (desktop app, web):** one component; tab focus and Escape behave as on the
  web Details dialog (focus stays inside, Escape closes only the panel).
- **T (TV):** Up/Down walk the Audio, Subtitles and **Subtitle style** columns.
  Subtitle style lists **Size**, **Background**, **Text colour**, **Edge style**
  and **Position**, each with its value. OK on one opens its values in the same
  column, under its name, with focus on the current one and with every value the
  page has. OK on a value applies it and keeps the list open, so the viewer can
  compare on the subtitle that is playing above the panel. Back returns to the
  five rows, on the one that was opened; Back there closes the panel. Mode and
  language stay on the full page, behind the **Subtitles & audio settings** link.
  At larger text sizes a column scrolls and no label is cut.

## Copy

All strings live in [copy.md](../../viptv-design-system/copy.md#player-audio--subtitles-panel-play-tracks-001).

## Superseded

- The `W3PlayerAudio` canvas board draws the old panel: three narrow columns,
  single-line track names with no grouping, no inline settings, and no header.
  It stays exported until the canvas re-exports it.
- The existing D popover (520–560 wide, 300 tall, three columns) and the phone
  end sheet (0.56 wide) are replaced by the geometry above.

## Acceptance

1. **PLAY-TRACKS-01:** at 1440 × 900 and 1280 × 800 the panel is fully inside
   the player; no subtitle label wraps or clips (long names ellipsize), every
   subtitle row has the same height with the check in the same column, and all
   seven inline settings are fully drawn below the two columns.
2. **PLAY-TRACKS-02:** two provider sources of English show as one **English**
   row whose secondary line names both sources; an **English (SDH)** embedded
   track stays its own row.
3. **PLAY-TRACKS-03:** one or no audio track shows **Default audio**; two audio
   tracks list their names.
4. **PLAY-TRACKS-04:** changing Size re-scales the live captions and persists
   `subtitle_font_scale`; changing Background restyles live captions and
   persists `subtitle_background_color`.
5. **PLAY-TRACKS-05:** changing **Show subtitles** or **Language** persists
   the preference and the panel reflects it at once; the value survives an app
   restart and a profile switch back.
6. **PLAY-TRACKS-06 (phone):** the end sheet lays Audio, Subtitles and the
   inline settings out vertically; choosing Size or Background updates captions
   live; the sheet closes with the ×, swipe, Back or a scrim tap.
7. **PLAY-TRACKS-07 (TV):** the remote reaches Audio, Subtitles and Subtitle
   style. OK on **Size** lists **Small** to **Extra large** with focus on the
   current one; picking one keeps focus, restyles the subtitle above the panel and
   saves; Back returns to **Size**. The **Subtitles & audio settings** link opens
   the full page.
8. **PLAY-TRACKS-08:** the **Subtitles & audio settings** link still opens the
   full page, and returning from it reopens the player without losing the
   changes the panel already saved.
9. **PLAY-TRACKS-09:** a dual-audio anime file with English **Signs & Songs**
   (forced, default) and **Full Subtitles** tracks lists two rows, **Signs &
   Songs** and **Full Subtitles**, each with **English** as its secondary
   line, on Android (Media3) and desktop (mpv).
10. **PLAY-TRACKS-10:** a file with Japanese and English stereo tracks named
   **Japanese** and **English** lists **Japanese** / **Stereo** and
   **English** / **Stereo**; an unnamed 5.1 Japanese track reads **Japanese** /
   **5.1**, on Android (Media3), desktop (mpv), web and iOS.
11. **PLAY-TRACKS-11:** over a white frame, a white subtitle with Background
   **None** is readable at **Small**, **Medium**, **Large** and **Extra
   large**, with a black outline of even width on all four sides of each
   letter, on Android phone and TV (Media3), desktop (mpv), web and iOS;
   **Box** draws the box and no outline; switching between them restyles the
   subtitle on screen; and both Settings previews match the player.
12. **PLAY-TRACKS-12:** a profile that never touched these settings, and one on a
   server without the new preferences, has the same subtitles as before: white,
   black outline, usual size and place. On that server **Edge style** and
   **Position** are not shown and every other setting still saves.
13. **PLAY-TRACKS-13:** each edge style with each background step, in every text
   colour, is drawn as chosen over a light and a dark frame, on the sample and on
   each renderer, within [what each renderer can do](#what-each-renderer-can-do).
14. **PLAY-TRACKS-14:** with **Bottom**, **Raised** and **High**, a two-line
   **Extra large** subtitle is fully on screen and clear of the controls on a
   4:3, a 16:9 and a 2.39:1 picture, fitted and filled, on a phone held upright
   and sideways, on desktop and on TV with the panel open.
15. **PLAY-TRACKS-15:** a save the server refuses puts the control and the
   subtitle on screen back to the last saved look.
16. **PLAY-TRACKS-16:** with **White** and Background **None**, an ASS script
   looks the same with every edge style and position. On desktop another text
   colour or a box replaces the script's own, edge included. A PGS track looks the
   same with every setting.

## Unknowns

- No device evidence yet (web browsers, desktop app windows, phones, Android
  TV).
- The `W3PlayerAudio` board still shows the old panel until the canvas
  re-exports it.
- Whether any renderer can re-run auto-selection live for mode/language is
  per-renderer and not part of this baseline.
