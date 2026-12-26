# PLAY-CONTROLS-001 — Playback settings, episodes and sound recovery

Status: **proposed**. Source: [playback design request](https://github.com/viptv-org/design/issues/440).
Applies to phone, native desktop, Android TV and TV-web/Roku through their own
immutable design pins. Existing reference boards remain extraction evidence;
these scoped rules govern the changed states. No runtime/device parity is claimed.

## Subtitles & audio settings — SUB-SETTINGS-001

Keep one page with three visibly separated groups in order:

| Group | Content |
| --- | --- |
| **Language** | Preferred audio, Subtitle language, Show subtitles; use the profile's existing language/mode values and manual-track precedence. |
| **Appearance** | Visible sample **This is how your subtitles look.**, then Size, Background, Text colour, Edge style and Position; values and renderer limitations in [PLAY-TRACKS-001](player-audio-subtitles-panel.md#inline-settings). |
| **Synchronization** | **Automatic subtitle timing**, description **Adjusts matching subtitles while you watch. Manual changes take priority.**; **On**/**Off**, route availability, and **Subtitle sync** / **Audio sync** when a player is active. Without playback show **Open a video to adjust timing.** |

Language and Appearance edit profile preferences; synchronization policy uses
an authenticated profile field where supported, otherwise local storage keyed
by profile and device. Do not require a new server field to expose the control
or send an unsupported preference. Apply per-route qualification; corrections
use the exact scope in [PLAY-SUBTITLE-SYNC-001](subtitle-synchronization.md). On defaults only
where qualified. A quality-unqualified but technically working route offers
session-only experimental Auto in the player; the saved preference cannot
silently enable it. Technically unsupported routes show **Automatic timing
unavailable** with their route reason. Neither case overwrites a stored
preference used on another qualified device. Off stops observation, ends any
experimental session opt-in and removes automatic correction while retaining
explicit manual delay; it fences pending results. Turning On begins fresh
qualified analysis only when no scoped manual override is active. Otherwise
manual timing stays frozen; the in-player Auto action explicitly resumes it.

Phone: 16 gutters, 24 group gaps, full-width rows ≥48 high; sample 16:9, minimum
120 high, capped at 200. Desktop 1280/1440: content maximum 720, 24 padding,
24 gaps, rows ≥48; sample 320 × 180 above Appearance choices. TV 1920 × 1080:
96 × 54 safe insets, existing two-pane Settings shell, sample 480 × 270 in the
detail pane, rows ≥72 × scale. Group headings use the existing section role.
Use a neutral contrasting sample ground; Position moves text within this frame,
not the page. Sample stays visible while editing Appearance; small/landscape
windows scroll the choices with the sample reduced to 120 high.

Tap/click or Enter/OK opens a choice; one activation saves once, shows pending
on that choice, and applies appearance to the sample/live captions immediately.
A save failure restores both with **Couldn't save this setting. Try again.**
Missing preferences show in-place retry, never guessed values. TV Up/Down walks
rows, Left returns from a value pane; keyboard Tab walks groups/choices in order.
Row navigation repeats after 400 ms every 100 ms; activation never repeats.
Back/Escape/× restores the originating Settings row or player's footer link;
returning to playback keeps position, pause and selected tracks. No unrelated
Settings page or navigation group changes.

## In-player Episodes — PLAY-EPISODES-001

**Episodes** opens the existing in-player picker with dedicated compact rows over
the playing picture, titled **Episodes**, with series name and close control.
Keep the platform's existing season navigation and source-selection behavior;
do not introduce another selector, or show one for a single season. Do not
reuse a catalog/Details card with a synopsis or release/source tags. Every row
contains a 16:9 thumbnail, **S[s] E[e]** (or **E[e]** without a season), one-line
title with end ellipsis, authoritative partial-progress bar and **Playing** on
the current episode. Watched episodes use **Watched** instead of a partial bar;
missing progress shows neither. Filler/Mixed remains a height-neutral art badge
under [EPISODE-FILLER-001](episode-filler-labels.md). No synopsis, codec or provider
description appears. Missing thumbnails use the existing placeholder.

| Platform | Geometry |
| --- | --- |
| Phone 390 × 844 / 844 × 390 | Bottom sheet with 16 insets, width min(480, viewport − 32), max 80% player height. Rows 88 high, thumbnail 112 × 63, 12 gap, text uses remaining width, 44 minimum controls. |
| Desktop 1280/1440 | End drawer 460 wide, 24 inset/padding, bounded above transport and 16 below top; rows 96 high, thumbnail 128 × 72, 16 gap. |
| Android TV / TV-web/Roku 1920 × 1080 | End panel 720 × scale wide within 96 × 54 safe insets, 32 × scale padding; rows 136 × scale high, thumbnail 192 × 108 × scale, 24 × scale gap, title 26/32, meta 22/28. |

The header and any existing season controls stay pinned; one list scrolls with
complete final-row clearance. Progress is 3 high (TV 4 × scale), thumbnail bottom edge. Keep one
focus target per episode. The accessible row includes coordinates, full title,
progress/Watched and Playing; an image is decorative. Large text expands row
height rather than losing coordinates/status or clipping. Focus uses off-white
TV fill; current status and focus are independently visible.

Opening scrolls to/focuses the current episode; repeated opens restore the last
browsed row/season within that playback. Up/Down traverses episodes; Up from the
first reaches existing season controls, or the header when none exist.
Left/Right selects seasons there (no seek). Navigation
repeats after 400 ms every 100 ms. Tap/click/Enter/OK activates once; no hold menu
or repeat activation. Choosing Playing closes to Episodes without restarting.
Choosing another released episode follows its explicit play/source-selection
intent from [SRC-BEST-MATCH-001](source-best-match.md), preserving the current
playback until replacement is ready. Show pending on the chosen row; duplicate
activation is ignored. Back cancels a pending switch and fences late success;
restore the row and old playback. Opening this picker never starts autoplay.

Before metadata arrives show row skeletons, without stealing focus. Empty reads
**No episodes available**. Failed metadata reads **Couldn't load episodes. Try
again.** with **Try again**. Future episodes read **Upcoming** and explain
**This episode isn't out yet.** without source discovery. A failed switch reads
**Couldn't play this episode. Try again.** on that row with the old picture
retained. Close/×/scrim/Escape/Back restores the transport Episodes control and
the prior playing state. After successful replacement, subsequent opening marks
the new current episode and never leaks the old episode's progress.

## Local desktop and same-source recovery — PLAY-RECOVERY-001

Native desktop ordinary Play stays on-device: original input → qualified local
demux/remux/decode or native torrent acquisition. Do not create a gateway/output
lease or upload audio for desktop playback, captions or synchronization. Backend
account/catalog/discovery access does not change that playback constraint.
If no local path works show **Can't play this source on this device.** with
**Try again** / **Choose source**. Casting starts only from the separate explicit
cast/Watch on TV action and follows [cast-to-tv.md](cast-to-tv.md); a local
failure must never initiate casting or silently become server playback.

On Roku, **Audio & subtitles** always includes **Fix missing sound**, even if no
audio tracks were reported. The player error surface also offers it when audio
decoding is the diagnosed failure. Do not claim that silence alone detects a
codec failure. Selecting it initiates a bounded same-source recovery:

1. Keep title/release/source identity, absolute position, pause intent, subtitle
   choice and saved audio preference. Inspect actual selected audio/decode
   evidence and try a compatible same-language track if available; report the
   changed selected track. Never change the profile's preferred language.
2. If the route supports it, try audio-only conversion of that same source with
   video preserved. Only if that path demonstrably fails may recovery try
   same-source **H.264 + AAC** conversion. Record the failed audio-only attempt;
   do not preemptively transcode video. A proven video failure may also follow
   the normal capability ladder.
3. At most one attempt per applicable rung; de-duplicate activation and apply
   the existing [long-wait timeout](long-wait.md) across the recovery attempt.
   During recovery the row reads **Fixing sound…**, with **Cancel**. Preserve the
   old playable picture where possible; if a reopen is required, use the normal
   buffering ring over the last frame, never the initial opening screen.
4. Once a compatible audio path has opened, show **Switched to compatible audio**
   for 4 s. Do not claim the viewer heard sound. Return focus to Fix missing
   sound when the panel remains open. If it is still silent the viewer can
   retry explicitly; do not loop or silently select another provider.
5. On failure show **Couldn't restore sound. Try again or choose a source.**
   with **Try again** / **Choose source**. Restore the prior playable route and
   position if possible; otherwise keep the saved position in the error surface.
   Cancel/Back fences late results, rolls back if needed, and restores the
   originating control. Choose source opens the picker with exact-source context;
   no replacement source plays without the viewer's existing selection intent.

The recovery row uses normal panel row metrics and 44/48/72 minimum targets on
phone/desktop/TV equivalents. Tap/click/Enter/OK activates once; hold/repeat does
nothing. Tab or D-pad can reach Cancel/Retry/Choose source; Back closes the
innermost recovery state before leaving the player. Other hosts expose equivalent
same-source recovery only when their route supports it, with no local desktop
server conversion. [Playback capabilities](../../docs/playback/PLAYBACK_CAPABILITIES.md)
owns the route ladder; this section owns its visible intent and recovery flow.

## Acceptance

- **SUB-SETTINGS-01:** three groups are distinct at 390, 1280, 1440 and TV
  widths; sample responds to every appearance choice, including Position. Test
  short landscape/large text, unread values, failed saves and return to playback.
- **SUB-SETTINGS-02:** qualification controls automatic default/availability;
  toggling Off fences a pending correction, leaves manual delay, and never
  restarts playback. Another device's stored On cannot qualify this route.
- **PLAY-EPISODES-01:** long series/title, absent thumbnail, current, partial,
  watched, unknown-progress and upcoming rows fit all listed frames. No Details
  synopsis appears; large text, lazy scrolling and final row remain accessible.
- **PLAY-EPISODES-02:** Playing closes without restart; another episode shows
  pending and uses its own explicit source intent. Failed/cancelled switches
  retain old playback and correct focus; a late callback cannot change episodes.
  Test metadata empty/failure/retry, season changes and close/reopen.
- **PLAY-RECOVERY-01:** native desktop direct/local failure never creates server
  playback or automatic casting. A separate explicit cast action remains usable.
- **PLAY-RECOVERY-02:** Roku silent/incompatible audio offers Fix missing sound
  with zero tracks. Verify compatible-track and audio-only rungs preserve video,
  then a demonstrated audio-only failure permits same-source H.264 + AAC.
  Preserve language intent, source, seek position and paused state after reopen.
  Verify **Switched to compatible audio** appears for 4 s only after the player
  confirms the switch.
- **PLAY-RECOVERY-03:** failure, timeout, cancellation and late success do
  not loop, change provider or lose position/focus; Choose source is explicit.
  A recoverable reopened stream shows only the post-first-frame buffering ring.

Reference re-export, measured layouts and per-device playback evidence remain
pending; adoption must record each scenario against the actual platform revision.
