# PLAY-IDLE-CLOSE-001 — Close an idle player

Status: **proposed** for [app#1258](https://github.com/viptv-org/app/issues/1258).

The owner, 2026-12-04: "i feel like it shoudl also just go back to the home
after some time instead of just reporting some time over and over".

A player left paused keeps its media session, its playback lease and its
process. After 30 minutes nobody touched it, it closes and the app waits on
Home.

## Rule

- **Idle player:** the player is open and not moving: paused (by the viewer,
  by the system, or at the end of the media), buffering, still starting, or
  showing a playback failure.
- **Input** is the input of
  [Are you still watching?](next-episode-autoplay.md#are-you-still-watching):
  any key going down, a touch or pointer press, or a scroll, anywhere in the
  app, its menus, panels, dialogs and popups. Pointer movement alone is not
  input.
- The window starts when the player becomes idle or at the latest input,
  whichever is later. Input or playing again restarts it.
- At 30 minutes the player saves the position it shows once, closes like
  **Close playback** (player, media session and playback lease released) and
  shows Home with the notice below. Closing in the end credits marks the
  episode watched, as Back does.
- 30 minutes is a constant, not a setting.
- Phone, tablet, TV, desktop and web behave the same. Picture-in-picture is
  the same player and follows the same rule. While the app is in the
  background no frame runs: a device that slept or stayed in the background
  past the 30 minutes closes the player as it comes back, before the paused
  frame can be used.
- Continue Watching resumes the title from the saved position, as after any
  close.

## Notice

Home shows the standard notice toast ([components §9](../../viptv-design-system/components.md#9-feedback)),
text only, 5 s, naming the cause:

- **Closed after 30 minutes paused** when the player was paused on a shown
  frame (by the viewer, the system or the end of the media);
- **Closed after 30 minutes without activity** when it was buffering, had
  not shown its first frame, or showed a playback failure.

It shows once per close and never on another screen.

## Acceptance

1. **PLAY-IDLE-CLOSE-1:** paused with no input, the player is still open at
   29 minutes; at 30 minutes it closes to Home with one progress write at the
   paused position and **Closed after 30 minutes paused**. Buffering, before
   the first frame or on a failure, it shows **Closed after 30 minutes
   without activity** instead.
2. **PLAY-IDLE-CLOSE-2:** an input at 29 minutes keeps the player open until
   30 minutes after that input.
3. **PLAY-IDLE-CLOSE-3:** a player that plays for an hour without input never
   closes; pausing then starts the 30 minutes.
4. **PLAY-IDLE-CLOSE-4:** an app returning from the background more than 30
   minutes after the last input with the player paused lands on Home; less
   than 30 minutes keeps the player.
5. **PLAY-IDLE-CLOSE-5:** after the close, Continue Watching resumes the title
   at the saved position.

## Unknowns

- No device evidence; the app's desktop tests on the frame and test clocks are
  the evidence.
