# PLAY-NEXT-AUTOPLAY-001 — Next-episode end panel and autoplay countdown

Status: **proposed**, owner decision 2026-10-27
([app#65](https://github.com/viptv-org/app/issues/65)). The KMP app (phone,
desktop, web and TV) already implements it; it becomes baseline once device
evidence is recorded.
Source revisions: the end panel is app `c4d6696`
([app#48](https://github.com/viptv-org/app/pull/48)), and the countdown and
setting are app `f3bd256` ([app#77](https://github.com/viptv-org/app/pull/77)).
The start of the next episode is app `f19e0dc6`
([app#417](https://github.com/viptv-org/app/issues/417)), its last-three-minutes
preparation app `9e236f52`
([app#420](https://github.com/viptv-org/app/issues/420)) and the remembered
source choice app `5e4ebbc7` ([app#419](https://github.com/viptv-org/app/issues/419)).
The owner decided after implementation, so this contract records what
shipped rather than leading it. The evidence is desktop UI tests that
drive the countdown with a test clock. No device evidence is recorded yet.
Roku and other clients follow through their own pins.

This contract resolves an old conflict. The [Roku baseline](roku-ux-contract.md#next-episode-behavior),
[AND-037 Up Next](../../docs/platforms/ANDROID_DESIGN.md#up-next) and
[`decisions.md` #1](../../viptv-design-system/decisions.md#settled-with-the-product-owner)
asked for an auto-advancing countdown. The TV, phone and desktop boards and
research notes said "Nothing plays on its own." For the KMP app this contract
replaces both: the end panel counts down 3 seconds and then plays the next
episode, unless the viewer turned **Autoplay next episode** off or chose
something else.

The countdown at the credits, the narrower cancel rule, the removed TV
footnote and the start without the picker follow the owner on the Fire TV,
2026-12-05 ([app#1260](https://github.com/viptv-org/app/issues/1260),
[design#257](https://github.com/viptv-org/design/issues/257)): "on the next
episode screen it says nothing plays on its own like why is that even there
that's some like random AI slot that was added I swear but like yeah it should
skip to the next episode automatically as well yeah it should play on its own
and then whenever I click play next episode and then it goes to choosing a
source I feel like it takes a long time to still checking sources and it
doesn't actually auto play like our mobile autoplay is a lot better than what
the TV autoplay is I don't think the TV actually even has autoplay"

The 3-second length follows the owner, 2026-12-10
([app#1363](https://github.com/viptv-org/app/issues/1363),
[design#273](https://github.com/viptv-org/design/issues/273)): "we should go
to next episode after 3s instead of 10".

## Intent

When a series episode reaches its credits or ends, offer the next one over the
picture. If the viewer does nothing, play it after 3 seconds. Moving focus
around the panel is not a choice; choosing something else stops the countdown
for that end. A viewer who
never wants this turns it off once, on that device.

## Next episode during playback

The player's **Next episode** control (phone and desktop transport, the TV
Next pill) plays the next episode at once. It goes through the same path as
the panel's play action and does not open the panel. The panel belongs to the
end of the media only.

## How the next episode starts

Next, the TV pill, the panel's primary action and the countdown start the next
episode through one path. A profile on **Always ask** opens the Sources picker
for the successor, unless a [remembered
source](source-best-match.md#remembered-source) answers for the series: a
viewer who set it wants to choose. Every other profile starts the next episode
without the picker. Only the successor takes this path; every other episode
keeps the ordinary source flow (see [Picking an episode](#picking-an-episode)).

A playback speed picked in the player stays for the next and picked episodes,
another source and every reopening of the same film until the player closes; a
live channel plays at 1× and the speed is never written to the profile.

The start stays on the player. In the same frame as the action, the player
shows the opening screen with the next episode's art and its startup progress
(`Finding sources`, then `Still checking sources`, `Opening …` and
`Buffering…`; [components.md
§9](../../viptv-design-system/components.md#9-feedback)), on TV too. The
picker opens only when nothing can start: no row after the hard filters, a
failed ranking, a remembered source with no row in its audio, or three failed
starts. Back from the opening screen leaves the player.

The start, in order:

1. **The prepared source**, when the last three minutes prepared one (see
   [Preparation](#preparation)): playback opens on it, with the rows and groups
   the preparation ranked. No picker, no second discovery.
2. **The series' remembered source**, when one is stored and nothing was
   prepared (see [Remembered
   source](source-best-match.md#remembered-source)): a fresh discovery starts
   the first row in the remembered audio. A discovery with no row in that
   audio opens the Sources picker and plays nothing.
3. **The best match**, otherwise, as [SRC-BEST-MATCH-001](source-best-match.md#start)
   defines it: the target starts as soon as a ranking reports that it fully
   meets every preference, the best [instant row](source-best-match.md#start)
   not above the Preferred quality starts 2.5 s after discovery began, and the target starts
   at the end of discovery otherwise. The picker opens, playing nothing, when
   no row is left after the hard filters, when the ranking request fails, and
   after three failed starts.

A start that fails falls back like any Best match start: the notice with the
next ranked row, at most three attempts, then the picker with the `Didn’t
start` labels ([Fallback](source-best-match.md#fallback)). A prepared handoff
walks the rows the preparation ranked.

### Preparation

The app prepares the next episode's source during the episode's last three
minutes and opens no stream: no lease, no player and no interruption of the
episode playing (app `9e236f52`).

It starts on a progress tick when all of these hold:

- the player is on screen and an episode is playing under the current
  profile;
- the media is not live and the card is a series episode with a parent title;
- the next episode is already resolved from the server's continuation;
- the duration is known and 3:00 or less is left. Seeking into the last three
  minutes starts it; an unknown duration, a movie, a live channel and a finale
  never prepare.

A profile on **Always ask** without a remembered source prepares nothing.

Discovery for a preparation gets **30 s**. A provider that has not answered by
then is left out, and the rows that arrived are ranked and used.

The prepared target is the first of:

- **the series' remembered source**, matched against a fresh discovery: a row
  from the remembered add-on in the remembered audio, then any row in that
  audio (see [Remembered source](source-best-match.md#remembered-source)). With
  no such row nothing is prepared;
- **the best match**, when a ranking reports that it fully meets every
  preference;
- **the best instant row not above the Preferred quality**, the same row an
  [early start](source-best-match.md#start) would take;
- **the best match** of a discovery that finished within its 30 s.

None leaves a prepared target; Next then takes the second or third start
above.

One preparation runs per next episode, profile, preference revision, source
selection and connection, with 45 s to finish. A ready source is used for 15
minutes; after that it is prepared again while the episode is still in its last
three minutes. Using it consumes it. Leaving the player, changing the profile,
card, preferences or connection, or a next episode that is withdrawn releases
the preparation and its request.

### Picking an episode

The player's Episodes list asks for every episode that is not the resolved
successor, whether the profile is on **Best match** or **Always ask**: the best
match starts on its own on **Best match**, the picker opens on **Always ask**.
tv-web (owner clarification 2026-11-08) first uses a successful
[remembered series choice](source-best-match.md#tv-web-remembered-source-proposed)
for that activation and falls back to the ordinary flow without one.
The episode lists in Details, and **Choose source** in a title menu, always ask.
The picked episode starts playing, also when the old one was paused or had
ended. If it does not start, the old episode comes back as it was, paused or
playing.

## When the end panel opens

The panel opens when the player reports that the media has **ended**
(Media3 `STATE_ENDED`, mpv `eof-reached`, `<video>` `ended`). All of the
following must hold:

- the media is on demand, not live;
- a next episode is known (the server's continuation, never guessed). Only
  series episodes have one. Phone, desktop and web also check that the title
  is a series episode; TV relies on the next episode alone;
- playback has not failed and, on TV, is not the undecodable state;
- the viewer has not dismissed the panel for this end.

Reaching a marked credits segment opens the panel the same way, before the
media ends. With **Skip credits and outros automatically** on, credits that end
more than 10 s before the media's end skip instead, and the panel opens at the
end ([auto-skip-segments.md](auto-skip-segments.md#when-a-segment-skips)).

A next episode that resolves only after the end still opens the panel. If the
next episode is withdrawn while the panel is open, the panel closes and
nothing plays. A finale (no next episode), a movie or a live channel never
opens it. In a finale, phone disables its Next control and TV omits the Next
pill.

The controller has already saved the episode as watched (position = duration)
when the panel opens. Closing the player afterwards does not save a partial
position.

## Panel layout and copy

The video keeps its full frame. The last frame stays visible under the panel:
Media3 `PlayerView` keeps it, mpv runs with `keep-open=yes`, and `<video>`
keeps it after `ended`. No app background is drawn behind the panel.

### TV (1920×1080 reference)

- Scrim: a horizontal gradient over the frame, black at 35 % (left edge),
  55 % (45 % across) and 82 % (right edge).
- Caption `[Title] · Credits` at (96, 616), 22/32, secondary text. The title
  is the series name once its details have loaded, otherwise the episode
  title.
- Panel column at (1040, 120), 784 wide, 18 gap:
  - eyebrow `Next episode`, 24/35 semibold, secondary;
  - heading `[N]. [Episode title]`, 52/59.8 bold, −1.04 tracking;
  - metadata `S[s] E[e]` · subtitle facts, 30 line height;
  - description, 26/37.7 body text, at most 3 lines;
  - a 2 px spacer, then an action row with 16 gap. Every action is at least 72
    high with 28 side padding and sizes to its label on one line: no label
    wraps, clips or ellipsizes at any TV text size.
    - Primary action: the play glyph in a 40 slot and the label (26/37.7 bold).
      While the countdown runs the label is `Next episode in [N]`; otherwise it
      is `Play next episode`. The action keeps the width of the widest of those
      labels for as long as the panel is up, with the glyph and the label
      centred, so neither the actions nor the column move as the count changes
      or stops.
    - Glass action `Keep watching credits`, at least 340 wide, growing with its
      label.
    - When no next episode plays, `Back to details` takes the glass action's
      place.
  - When the padded action row is wider than 784, the column takes the row's
    width and starts further left, keeping its right edge at 1824. At 1× and
    1.15× it stays at (1040, 120), 784 wide.
- Arrival: the caption and column fade in and rise 16 px over 450 ms after a
  350 ms delay, standard easing `cubic-bezier(.2, 0, 0, 1)`. With reduced
  motion they appear in place.
- Initial focus: the primary action. Left/Right moves between the two actions.

### Phone, desktop and web

Desktop and web use the phone panel. This is a provisional platform exception:
the `D3PlayerNext` card (`Play next episode` / `Back to the series`) is not
built yet. The same actions stay available, and the desktop parity test is
`NextEpisodeEndPanelUiTest`. Measurements are in dp (phone) and px (desktop
and web window).

- Scrim: black at 35 % over the whole frame. The content sits inside the system
  and cutout insets.
- Content sits at the bottom, with 26 vertical padding. Side padding is 56 when
  the window is at least 800 wide and 24 otherwise. Below 640 wide the
  information stacks above the actions with 16 gap. At 640 and wider they sit
  in one row with 20 gap, information first.
- Information (at most 360 wide, 12 gap): a 128×72 thumbnail (landscape art,
  else poster; radius 8; surface colour when there is no art), then `Up next`
  12 semibold secondary, `[N]. [Episode title]` 15 bold at most 2 lines, and
  `[runtime]m` 12 secondary.
- Actions (10 gap, 44 high, radius 12, 16 side padding, 14 bold):
  `Watch credits` (raised fill) then the primary action (off-white fill, dark
  ink) with the skip-forward glyph and its label.
- Initial focus: `Watch credits`. Escape on desktop and web dismisses the
  panel instead of closing the player.

Dismissing the panel shows the player controls again. On phone, focus returns
to the Next episode control. On TV the panel closes with the controls hidden,
and the next key reveals them.

## Countdown

The countdown runs from the moment the panel opens, at the credits or at the
end, when all of these hold:

- **Autoplay next episode** is on for this device;
- the title is a series episode: not a movie, and not a live channel (card
  kind `channel` or `tv`).

At the credits the countdown runs while the credits keep playing.

Each opened panel gets one countdown:

1. It lasts **3 s**, timed from the frame clock. Phone, tablet, desktop, web
   and TV read one shared duration.
2. The primary action reads `Next episode in [N]`, where N counts down
   3, 2, 1 (whole seconds left, rounded up).
3. A ring around the glyph empties continuously as the time runs out. The
   full track is drawn in the label colour at 28 % opacity, and the remaining
   arc starts at 12 o'clock with round caps. The glyph shrinks while the ring
   shows. On TV the ring is 40 with a 3 stroke and the glyph shrinks from 24
   to 18. On phone the ring is 26 with a 2.5 stroke and the glyph shrinks from
   18 to 12. The ring follows the label colour of the primary action: dark
   ink (`assets/player/countdown/ring-*`) while it has focus and its fill is
   light, and `color.text.primary` (`ring-light-*`) while focus sits on
   another action and its fill is dark glass. Both sets are 101 frames
   (0–100 % remaining) plus a 10×11 atlas from
   `assets/player/generate.py`. With the setting off the ring is never drawn, so the panel keeps
   its earlier layout. When a countdown stops, the ring goes and the glyph
   returns to full size.
4. **Reduced motion:** the number still counts down, but no ring is drawn and
   the glyph keeps its full size. The TV panel also skips its fade-up. Every
   platform reads the device's Display **Reduce motion** record when the
   player opens: On and Off apply as chosen, and Follow TV (the default, and
   the only value off TV, where the setting has no row) uses the platform
   setting: Android animator scale 0, iOS Reduce Motion, browser
   `prefers-reduced-motion`. The desktop app has no portable query, so it
   counts as motion allowed.
5. At 0 the next episode plays through the same path as the primary action:
   the prepared source when the last three minutes prepared one, otherwise the
   best match over a fresh discovery on the player's opening screen, and the
   picker on **Always ask** (see [How the next episode
   starts](#how-the-next-episode-starts)). That start owns its loading and
   failure states, and Back from it follows its own rules. It plays only
   if the panel is still open. A tick that lands in the same frame that closed
   the panel plays nothing.
6. Activating the primary action during the countdown plays at once.

Once cancelled or expired, a countdown never runs again for that panel. The
panel stays and its primary action reads `Play next episode` (TV) or
`Next episode` (phone).

### What cancels it

Only an explicit choice cancels the countdown for this end:

- `Watch credits` / `Keep watching credits`, which also dismiss the panel;
- Back, and Escape on desktop and web, which dismiss the panel;
- the TV's play/pause key, the media keys and any other key that is not
  navigation;
- any pointer or touch press over the panel;
- seeking away after the media ended (it is no longer ended);
- pausing playback, including the picture-in-picture window's pause action
  and the app leaving the screen.

Moving focus does not cancel: the D-pad and arrow keys, Select and Enter
(which activate the focused action instead), Tab, hover and the initial focus
placement. A dismissed panel stays
closed until the media ends again. Seeking back and reaching the end again
opens a new panel, with a new countdown if the setting is on.

## Picture-in-picture

The owner, 2026-12-15 ([app#1491](https://github.com/viptv-org/app/issues/1491)):
"also when picturing picture it does not automatically go to the next episode
i feel like it should".

The iPhone and iPad window is in [PLAY-PIP-001](ios-picture-in-picture.md).

The Android picture-in-picture window follows the full-screen rules. The panel
opens at the credits or the end as above, but the window shows only the video:
no panel, ring or prompt is drawn in it.

- With **Autoplay next episode** on, the same 3-second countdown runs and the
  next episode starts through the same path as the primary action. It keeps
  playing in the window. The opening screen and, on **Always ask**, the
  Sources picker show when the viewer expands the window.
- With the setting off, nothing plays. Expanding the window shows the panel,
  with no countdown.
- The [still-watching check](#are-you-still-watching) runs as in full screen.
  At the cap nothing plays; expanding the window shows the prompt.
- Expanding the window during a countdown shows the panel with the time that
  is left; it does not restart the countdown.
- While a next episode is known, the window offers a **Next episode** action.
  It is the Next control: the next episode starts at once and counts as input.
  - A device that allows 4 or more actions shows Back 10 seconds, Play or
    Pause, Forward 10 seconds and Next episode the whole time.
  - A device that allows 3 shows Back 10 seconds, Play or Pause and Forward
    10 seconds. While up next is open (the credits or the end is reached and
    not dismissed), Next episode takes Forward 10 seconds' place. Forward
    returns when up next closes: the viewer dismisses it, seeks back before
    the credits, or the next episode starts.
  - A stream that can't seek shows Play or Pause and Next episode.

## Are you still watching?

Autoplay stops after a run of episodes nobody touched
([app#1231](https://github.com/viptv-org/app/issues/1231)).

- **Input** is any key going down (remote, D-pad, keyboard), a touch or
  pointer press, or a scroll, anywhere in the app: the player, its panels
  and menus, the Sources picker and every other overlay. Pointer movement
  alone is not input. Input resets the run. Starting an episode by hand also resets it; a source retry
  of the same episode does not.
- **The run** counts episodes started by a countdown that reached 0. The
  primary action, Next and the TV pill are input, so they never count.
- **The check** runs when a countdown would start. With the setting on, it
  asks instead of counting down when the run has reached the setting's number
  of episodes (default 3), or when 90 minutes have passed since the last
  input, whichever comes first. With 3, three episodes autoplay and the
  fourth waits.
- **The prompt** replaces the end panel, full screen over the next
  episode's still (landscape art, else poster) under a black scrim from 62 %
  at the top to 88 % at the bottom. Centred: `Are you still watching
  [Series]?` (`Are you still watching?` when the series name is unknown), the
  next episode as `Up next · S[s] E[e] · [Episode title]` in secondary text,
  then
  **Continue watching** (primary, initial focus) and **Back to the show**.
  - TV (1920 reference): heading 52/59.8 bold, −1.04 tracking, at most 2
    lines in a 1200 column; episode line 26/37.7; 20 spacer; actions 72 high,
    32 side padding, 16 gap, the second a glass action.
  - Phone, desktop and web: heading 24/30 bold below 560 wide, 30/36 from
    560; episode line 15; actions 48 high, radius 12, 20 side padding,
    15 bold. Below 560 wide the actions stack full width with 10 gap; from
    560 they sit in a row with 12 gap. The column is at most 560 (stacked)
    or 760 wide.
- **Continue watching** plays the next episode through the primary action's
  path and starts a new run. **Back to the show**, Back and Escape close the
  player. Nothing starts while the prompt is open.
- The episode that ended keeps the position it reached; the next episode has
  no progress until it plays. Streamed, downloaded and offline playback
  behave the same.

## Setting: Ask if I’m still watching

- Label `Ask if I’m still watching`, description `Stops autoplay after this
  many episodes or 90 minutes without input.` Values `Off`, `After 2 episodes`, `After 3 episodes` (default),
  `After 5 episodes`. `Off` never asks.
- Per device, in the same record as **Autoplay next episode**; a record
  without the value reads as 3.
- Placement: on TV the row after `Autoplay next episode`, opening the value
  list; on phone a row in the `Next episode` group with the description
  under the group, opening a choice dialog; on desktop and web a select under
  the autoplay switch with the description below it.

## Setting: Autoplay next episode

- Label `Autoplay next episode`, description
  `Plays the next episode after a 3-second countdown. Applies to this device.`
- A switch, **on by default**. A change applies and saves at once, with no
  Save step.
- **Per device:** it is a device-local record next to the TV Display record.
  It is not stored with the profile, because the profile preference API
  (`/api/profiles/:id/preferences`) rejects unknown fields and the old
  `viewing_settings.autoplay` endpoint is not routed. Two devices on one
  account keep their own value. A profile-level field needs a backend contract
  change first. A missing or unreadable record reads as on.
- Settings › Playback placement:
  - **TV:** a switch row in the Playback list, after the `Next episode button`
    row. That row and `Skip intros and recaps` are preview placeholders and
    are hidden on a real connection, so the autoplay row comes first there and
    takes the page's initial focus. The page heading
    `These apply to [name]’s profile.` is unchanged. The row's description
    says it applies to this device.
  - **Phone:** a group headed `Next episode` at the top of Playback, holding
    only this switch. It shows even while the profile's preferences fail to
    load.
  - **Desktop and web:** a switch row with label and description on the
    preferences page. The Playback and Subtitles & audio sections share that
    page, so the switch shows on both.
- With the setting off, the end panel opens as before with no countdown and
  nothing else in its place.

The `Next episode button` row's description is `Shows during the credits`.
Its old suffix, "Nothing ever plays on its own" (Tv3SetPlayback,
D3SetPlayback; the phone and tablet boards' "During the credits — nothing
plays on its own"), is retired.

## Copy

| Where | Copy |
|---|---|
| TV eyebrow | `Next episode` |
| TV primary, counting | `Next episode in [N]` |
| TV primary, not counting | `Play next episode` |
| TV secondary | `Keep watching credits` |
| TV caption | `[Series] · Credits` |
| Phone/desktop eyebrow | `Up next` |
| Phone/desktop primary, counting | `Next episode in [N]` |
| Phone/desktop primary, not counting | `Next episode` |
| Phone/desktop secondary | `Watch credits` |
| Picture-in-picture action | `Next episode` |
| Setting | `Autoplay next episode` |
| Setting description | `Plays the next episode after a 3-second countdown. Applies to this device.` |
| Phone settings group | `Next episode` |
| Still-watching heading | `Are you still watching [Series]?` |
| Still-watching episode line | `Up next · S[s] E[e] · [Episode title]` |
| Still-watching actions | `Continue watching`, `Back to the show` |
| Still-watching setting | `Ask if I’m still watching` |
| Still-watching values | `Off`, `After 2 episodes`, `After 3 episodes`, `After 5 episodes` |

Neither panel has a footnote.

## Accessibility

While the ring shows, the primary action exposes a progress value (the share
of whole seconds gone) that changes once a second, not every frame. With
reduced motion the visible number is the only progress.

## Superseded

- **Boards.** These boards are superseded until the canvas re-exports them:
  - `Tv3PlayerNext`: the footnote "Nothing plays on its own — the credits keep
    running until you choose", and the 880×495 shrunk frame on the app
    background;
  - `Tv3Motion` **Play next**: "Credits shrink to the corner… Nothing plays
    until you press OK";
  - the `Next episode button` descriptions on `Tv3SetPlayback`,
    `M3SetPlayback` and `D3SetPlayback`;
  - the same description on the tablet `T3Settings` board;
  - `M3PlayerNext` and `D3PlayerNext`, which have no countdown state;
  - every Playback board, which lacks the autoplay row.

  The `size.player.up-next-*` tokens describe the retired card and do not size
  the end panel.
- **AND-037 Up Next** (old Android client): the countdown starts at the end of
  the media, not in the final ten seconds. It sits on the end panel's primary
  action, not a separate `Starts in` card with Play now / Cancel. It cannot
  pause or buffer, because the media has ended.
- **`decisions.md` #1 and the components Up Next card**: same as AND-037. The
  countdown is 3 s, not the placeholder `[8]`.
- **Roku baseline:** the [Roku contract](roku-ux-contract.md#next-episode-behavior)
  still records the frozen Roku `7d6b413` behaviour (auto-start in the last
  ten seconds). Roku, including the ROK-REMOTE-001 rebuild, adopts this
  contract only through its own pin.

## Acceptance

1. **PLAY-NEXT-AUTOPLAY-01:** on phone, desktop and TV, a series episode
   reaches its end with a known next episode and the setting on. The panel
   opens over the last frame, the primary action counts 3 down to 1, and at 0
   the next episode plays exactly once. Neither panel has a footnote.
2. **PLAY-NEXT-AUTOPLAY-02:** activating the primary action mid-countdown plays
   at once, exactly once.
3. **PLAY-NEXT-AUTOPLAY-03:** each of these stops the countdown and nothing
   plays at 0:
   - phone: Watch credits, a pointer press, Escape, Back, a seek away from the
     end;
   - TV: play/pause, Back, Keep watching credits, a seek after the end, a
     pointer press.

   Where the panel stays open, it reads `Play next episode` / `Next episode`
   with no footnote. D-pad moves between the two actions keep the countdown
   running, and at 0 the next episode plays.
4. **PLAY-NEXT-AUTOPLAY-04:** Back closes the panel in the same frame as the
   last tick. Nothing plays.
5. **PLAY-NEXT-AUTOPLAY-05:** with the setting off, the panel opens with no
   ring and no countdown, and nothing plays until the viewer chooses.
6. **PLAY-NEXT-AUTOPLAY-06:** a finale, a movie or a live channel reaches its
   end. No panel opens and nothing counts down.
7. **PLAY-NEXT-AUTOPLAY-07:** with reduced motion, the number counts down but
   no ring is drawn, and the TV panel appears without a fade-up.
8. **PLAY-NEXT-AUTOPLAY-08:** dismiss the panel, seek back and reach the end
   again. A new panel opens with a new countdown. A next episode that resolves
   after the end still opens the panel. A withdrawn next episode closes it
   without playing.
9. **PLAY-NEXT-AUTOPLAY-09:** the setting is on for a fresh install and for an
   unreadable record. Turning it off on one device persists across restarts
   and leaves another device on the same account unchanged. On TV, on a real
   connection, it is the first Playback row and takes focus. On phone it shows
   while profile preferences fail to load.
10. **PLAY-NEXT-AUTOPLAY-10:** during playback, the Next control plays the next
    episode at once, with no panel.
11. **PLAY-NEXT-AUTOPLAY-11:** a profile whose **Default source** is **Always
    ask** and that has no remembered source for the series plays a series
    episode. Nothing is prepared, and the Next control, the TV Next pill, the
    panel's primary action and a countdown that reaches 0 each open the
    picker for the next episode, which records the outgoing episode as
    watched. On **Best match** they start the next episode on the player with
    no picker, showing the opening screen in the same frame. Any other episode
    picked from the player's list follows the profile's mode.
12. **PLAY-NEXT-AUTOPLAY-12:** with 3:00 or less left the app prepares once,
    opens no stream, holds no extra lease and does not interrupt the episode
    playing; Next hands off to that source with a single open and no picker.
    Seeking into the last three minutes prepares. An unknown duration, a
    movie, a live channel and a finale prepare nothing. Leaving the player, a
    preference change or a withdrawn next episode releases the preparation,
    and an expired one is prepared again.
13. **PLAY-NEXT-AUTOPLAY-13:** with nothing prepared, a series whose remembered
    source has no row in its audio in a fresh discovery opens the picker. A
    discovery with no row left after the hard filters, or a ranking request
    that fails, leaves the picker open and plays nothing.
14. **PLAY-NEXT-AUTOPLAY-14:** the prepared source and the best-match target
    fail to start. The fallback notice and the next ranked row appear as in
    any Best match start, and the third failure returns to the picker with the
    `Didn’t start` labels.
15. **PLAY-NEXT-AUTOPLAY-15:** with the setting at 3, three countdowns play
    three episodes with no input and the fourth end shows the prompt with
    nothing playing; an input in between restarts the run; Continue watching
    plays the next episode; `Off` never asks; 90 minutes without input asks
    at the next end; on TV Continue watching has focus.
16. **PLAY-NEXT-AUTOPLAY-16:** on TV and phone, a series episode with a credits
    segment reaches the credits with the setting on. The panel opens over the
    playing credits, the primary action counts 3 down to 1 and at 0 the next
    episode starts. On TV the panel shows no footnote.
17. **PLAY-NEXT-AUTOPLAY-17:** one provider never answers during the last
    three minutes. After 30 s the rows that arrived are ranked; an instant
    1080p row on a 1080p profile that does not fully meet every preference is
    prepared, and Next hands off to it with no picker.
18. **PLAY-NEXT-AUTOPLAY-18:** on an Android phone, a series episode reaches
    its credits or end in the picture-in-picture window. With the setting on,
    the next episode starts after 3 s and plays in the window; with it off,
    nothing plays and expanding shows the panel; at the still-watching cap,
    nothing plays and expanding shows the prompt. Full screen behaves as in
    PLAY-NEXT-AUTOPLAY-01 to 17.
19. **PLAY-NEXT-AUTOPLAY-19:** on an Android phone that allows 3
    picture-in-picture actions, a seekable series episode with a known next
    episode shows Back 10 seconds, Play or Pause and Forward 10 seconds. At
    the credits the window shows Back 10 seconds, Play or Pause and Next
    episode; dismissing up next, seeking back before the credits or starting
    the next episode brings Forward 10 seconds back. A device that allows 4
    shows all four actions throughout.
20. **PLAY-NEXT-AUTOPLAY-20:** a playback speed picked in the player stays
    through the next and picked episodes, another source and every reopening
    of the same film; closing the player starts the next film at 1×. A live
    channel plays at 1× and the speed is never written to the profile.

## Unknowns

- No device evidence yet (Android TV, phone, web browsers). Physical TV
  key handling of the play/pause cancel is unverified.
- Web: a gateway VOD playlist that arrives without `ENDLIST` may be treated
  as live by hls.js. Then `ended` never fires and the panel does not open.
- iOS reduced-motion and storage code has not been compiled on the Linux host.
- No device evidence for the controlled start, the preparation or the
  remembered source; desktop tests are the evidence.
- A prepared successor can hand off a source outside the remembered audio,
  while the same next episode taken without a preparation opens the picker
  ([app#475](https://github.com/viptv-org/app/issues/475)).
- Canvas boards for the countdown state, the cancelled state and the
  Settings › Playback row are still needed.

## Shared TV implementation assets and segment actions (2026-11-08)

Proposed TV-web/Roku adoption: the authored 40 px countdown ring is packaged as
a 2x atlas and tiny native PNG frames under assets/player/countdown. The native
view uses bounded packaged-frame updates; the browser reuses one atlas texture.
No SVG rasterization or network image loading is required by the native host.
The end-panel scrim is the authored horizontal alpha ramp in assets/player.
Generated assets come from assets/player/generate.py, never app captures.

On tv-web, Skip intro and Skip recap are manual actions from server segment
markers: tv-web does not implement the automatic skips of
[PLAY-AUTO-SKIP-001](auto-skip-segments.md), which the KMP app follows, so it
behaves as that spec's setting-off prompt. With controls hidden, a glass
shortcut appears at (1596,746), 228×56, using the shared 24 px button text. Up reveals the transport and focuses the same skip
action; OK activates it. Existing play/pause meanings remain unchanged. With
controls visible, the action stays in the transport tools. Its seek preserves
paused intent and selected tracks. No marker or an unavailable seek action
means no shortcut; markers are never guessed from elapsed time. Invalid marker
intervals are ignored, and source changes/seeks clear obsolete markers.

A new Up Next panel uses the TV column geometry above and rounds its exposed
corners per [Rounded viewing
surfaces](../../docs/platforms/TV_IMPLEMENTATION.md#rounded-viewing-surfaces).
Any key-down, pointer/touch press, Back, profile/title change, error, hidden document or seek-away cancels its countdown.
A last-tick cancellation wins before the next-frame handoff. Device autoplay is
on by default and persists independently of profile preferences.
