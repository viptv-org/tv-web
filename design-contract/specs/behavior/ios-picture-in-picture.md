# PLAY-PIP-001 — Picture in picture on iPhone and iPad

Status: **accepted** for [app#1887](https://github.com/viptv-org/app/issues/1887).

The video keeps playing in the iOS picture in picture window: when the viewer
leaves the app, or from a button in the player. The window is drawn by iOS. It
shows the video and iOS's own controls, never VIPTV's panels, prompts or
subtitles.

Android's window has its own rules in
[AUTOPLAY § Picture-in-picture](next-episode-autoplay.md#picture-in-picture).

## Where the picture is

There is one picture, in one of four places:

| Place | When | The phone shows |
|---|---|---|
| **Player** | The app is in front | The video |
| **Window** | Picture in picture | [The placeholder](#the-placeholder) |
| **TV** | AirPlay, [PLAY-CAST-001 § Direct AirPlay](cast-to-tv.md#direct-airplay) | **Playing on [device]** |
| **Sound only** | The app is in the background with neither of the above | The lock screen entry |

The window and the TV never show the picture at the same time.

## The button

**Picture in picture** is the control the web player has, in the same place:

- below 1000 wide (every iPhone, iPad portrait): in the transport row, after
  **Next episode** (or **Next channel**) and before **Mute or unmute**;
- from 1000 wide (iPad landscape): the last control of the row, after **Fit**.

It is a 44 round target with a 22 glyph: `text.primary`, or the accent on an
accent 0.16 disc while the window shows. Its accessible names are **Enter
picture in picture** and **Exit picture in picture**.

- A device without picture in picture has no button, and no gap for it.
- While iOS can't open the window the button keeps its place, dimmed and
  disabled: before the first picture, while a TV plays, and while another app
  such as FaceTime holds the window.

## Opening

- Pressing the button opens the window over the app.
- Leaving the app while a title or channel plays opens it too. VIPTV has no
  setting for it. iOS has: Settings › General › Picture in Picture › **Start
  PiP Automatically**. With it off, leaving the app keeps the sound only.
- Leaving while paused, before the first picture, on a failure page or while a
  TV plays opens nothing.
- Locking the phone keeps the sound only.

## The placeholder

While the window shows, the player keeps its place in the app. `color.bg`
covers the picture and the controls work as usual. The label takes the place
and the type of **Playing on [device]**
([components §10](../../viptv-design-system/components.md#10-player-controls)),
with the picture in picture glyph:

- **Playing in picture in picture**
- under it, only while a provider subtitle is selected: **These subtitles
  can’t show in the window**

Back closes the player, and the window with it.

## Subtitles

- iOS draws the subtitles inside the file, in the window's own style. The
  viewer's size and background don't apply there.
- VIPTV draws provider subtitles over the player, so they can't reach the
  window. The placeholder's second line says so. A viewer who left the app sees
  no note, because the window can't hold one.
- The choice is kept. The subtitles are back in the frame the picture returns
  to the player, for the position it is at.

## Leaving the window

| What happens | The picture | Playback |
|---|---|---|
| The window's restore button | Back in the player, the app comes to the front | Unchanged |
| The viewer opens the app | Back in the player | Unchanged |
| **Exit picture in picture** | Back in the player | Unchanged |
| The window's close button | Window gone | Paused, position saved |
| AirPlay starts | On the TV | Unchanged |
| Another app opens its own window | Window gone | Paused, position saved |
| A FaceTime call takes the window | iOS hides it for the call and brings it back | As for any call: paused, and on again after it |
| Back, sign-out, another profile (Kids and PIN profiles included) | Window gone | Stopped, position saved |
| The session expires | Window gone | Stopped. The last regular save is what remains: the server has rejected the session, so the app can't save again |

A window closed outside the app stays silent. Closing it during the Up Next
countdown, or while the next episode or another source opens, stops the
countdown and leaves what opens paused, until the viewer opens the app or
presses play.

The window belongs to the profile that opened it. It never outlives that
profile's player, so it never shows on **Who's watching?**, a PIN page or
another profile.

## While the window shows

- Play, pause and the skips in the window are the viewer's: the app, the lock
  screen, tracking and the saved position follow them at once. The same holds
  for the remote of an AirPlay TV.
- **Next**, **Previous** and autoplay keep the window. The next episode starts
  in it. The window has no Next button of ours; the lock screen has one.
- [Autoplay](next-episode-autoplay.md#picture-in-picture) follows the rules of
  Android's window: the countdown runs unseen, and with the setting off or at
  the still-watching cap nothing plays until the viewer comes back.
- On **Always ask**, the next episode waits in the source picker. Nothing plays,
  so the window ends.
- A live channel shows play and pause without skips.
- A source that fails keeps the window while VIPTV tries the next one.
- [Close an idle player](idle-player-close.md) counts a paused window like a
  paused player.

## Acceptance

1. **PLAY-PIP-1:** the button shows only where iOS supports picture in picture,
   and is disabled while iOS can't open the window or a TV plays.
2. **PLAY-PIP-2:** leaving the app while playing keeps the picture in the
   window; leaving while paused opens nothing.
3. **PLAY-PIP-3:** restoring, opening the app and **Exit picture in picture**
   each bring the picture back without a pause or a jump.
4. **PLAY-PIP-4:** closing the window pauses and saves the position. Continue
   Watching resumes there. Closed between two episodes, nothing starts by itself.
5. **PLAY-PIP-5:** with the window open, AirPlay moves the picture to the TV,
   the window ends and playback goes on. While a TV plays, neither the button
   nor leaving the app opens a window.
6. **PLAY-PIP-6:** Next, Previous and autoplay keep the window.
7. **PLAY-PIP-7:** sign-out and choosing another profile end the window and save
   the position under the profile that was watching. An expired session ends the
   window too, and the last regular save remains.
8. **PLAY-PIP-8:** play and pause in the window, or on the remote of an AirPlay
   TV, show in the app and on the lock screen, and a pause saves the position.
9. **PLAY-PIP-9:** the placeholder's second line shows only while a provider
   subtitle is selected. Subtitles inside the file show in the window.

## Unknowns

- No device evidence. The simulator has no window, so 2 to 6 and the subtitles
  in the window need an iPhone.
- The window shows one player at a time over the app. Browsing VIPTV with the
  window open needs a player that outlives its page, which no VIPTV client has.
