# PLAY-SUBTITLE-SYNC-001 — Subtitle and audio timing

Status: **proposed**. Source: [playback design request](https://github.com/viptv-org/design/issues/440).
Qualification methodology: [workspace research](https://github.com/viptv-org/workspace/blob/main/docs/research/subtitle-sync.md).
No platform is qualified by this specification or a successful synthetic probe.

## Entry and layout

**Audio & subtitles** always exposes **Subtitle sync** and **Audio sync**, even
with no tracks. A disabled row explains **Select subtitles first**, **Subtitle
timing unavailable for this track**, or **Audio timing unavailable here**.
Provider discovery remains available without embedded tracks where supported.

**Subtitle sync** replaces the track panel with one compact overlay; no fourth
column or nested full settings page. Picture, playback position and pause intent
stay intact. The title, applied signed value, status, **Earlier** / **Later** and
**Auto** / **Reset** / **Undo** stay visible. The hint reads **100 ms per press ·
Hold to adjust faster**. Reopening restores the same track's state.

| Platform | Overlay geometry (logical pixels; TV scale = width / 1920) |
| --- | --- |
| Phone, 390 × 844 / 844 × 390 | Bottom sheet, width min(360, viewport − 32), 16 inset; 16 padding, 44 minimum targets, 12 gaps. Earlier/Later share a row; Auto/Reset/Undo share the next. Height fits content; short windows scroll its body with actions pinned. |
| Desktop/web, 1280 × 800 / 1440 × 900 | 360 wide, 20 padding, 48 targets, 12 gaps, bottom-end 24 inset above transport; clamp inside the player with 16 clearance. |
| Android TV, TV-web/Roku, 1920 × 1080 | 640 × scale wide, 32 × scale padding, 64 × scale targets, 16 × scale gaps, bottom-end safe inset 96 × 54 × scale above transport. Body scrolls at enlarged text; actions stay visible. |

Use surface-1, existing type roles, tabular signed seconds with one decimal
(**+1.4 s**, **−0.3 s**, **0.0 s**) and the standard off-white TV focus.
Move captions above the overlay when necessary, within the player-safe bounds
of [PLAY-TRACKS-001](player-audio-subtitles-panel.md#position).

## Applied timing and status

Positive correction displays subtitles later; negative displays them earlier.
Canonical cue times are immutable. At subtitle time `s`, alignment is
`automatic_offset + (scale − 1) × (s − anchor) + manual_delay`; the cue displays
at `s + alignment`, then undergoes the route's separate timeline rebasing.
The displayed signed value is this effective correction at the
current playhead, acknowledged by the renderer, including accepted automatic
mapping and manual delay. It excludes transport/timeline origin rebasing.
Resolve the playhead to subtitle time through the inverse accepted mapping
before evaluating alignment; never substitute a rebased player clock for `s`.
For example accepted +0.4 s and manual −0.1 s display +0.3 s. Round display only
to the nearest 0.1 s; never round the applied mapping or show negative zero. Drift-capable
routes update the value as it changes; fixed-offset routes keep scale 1.
Playback speed never multiplies a content-time correction.

| Status copy | Meaning and transition |
| --- | --- |
| **Original timing** | Renderer confirms zero correction; no accepted mapping. |
| **Checking sync…** | Enabled analysis is observing; retain acknowledged timing. |
| **Applying timing…** | Requested mapping awaits renderer acknowledgement; retain the previous applied value. Coalesce adjustments to the latest request. |
| **Synced [signed value] s** | Matching-generation nonzero automatic mapping is acknowledged, for example **Synced +1.4 s**. |
| **Already in sync** | Reliable evidence confirms zero correction; unanalysed zero never claims this. |
| **Couldn’t find a reliable match** | Evidence is ambiguous, sparse or mismatched; do not apply a guess. |
| **Automatic timing unavailable** | Acquisition/renderer is unavailable or the worker failed; retain current/manual timing and show the route-specific reason below. |
| **Manual [signed value] s** | A manual gesture freezes automatic updates, including late pending results; for example **Manual −0.3 s**. The value includes retained automatic correction; the helper reads **Auto paused**. |
| **Couldn't apply timing. Try again.** | Rejection/timeout restores the last acknowledged mapping; the same action retries. |

Status never claims a requested value is applied. Analysis updates never move
focus. Accessible announcements report a settled value/status once per gesture
or automatic application, not every repeat tick.
Applying/error status takes precedence while a request is pending/failed;
the automatic/manual policy remains stored independently of that status.
Show the applied value once. **Synced** and **Manual** include it in the
status. For every other status, show **Applied: [signed value] s** below it,
keeping the last acknowledged value during pending or failed requests.

Under **Automatic timing unavailable**, show the actual reason:

- Audio acquisition unsupported: **Can’t check timing with this audio. Adjust it manually.**
- Subtitle track or renderer unsupported: **Auto-sync isn’t available for these subtitles.**
- Analysis failed: **Couldn’t check timing. Try again.**

Never imply that a server can enable an unsupported local route.

## Inputs, Auto, Reset and Undo

Opening focuses Earlier; a reopen restores the last enabled action in this
scope. On TV Up from Earlier/Later reaches Close, and Down from Close returns
to Earlier. Back is always available, including when an action is disabled.

- Tap/click or Enter/Space/OK on Earlier/Later applies −100/+100 ms immediately.
  Hold begins repeating after 400 ms: 100 ms steps every 100 ms until 1.5 s held,
  then 500 ms steps every 100 ms. Release, pointer cancel, focus loss, Back or
  exit stops repeat with no extra release step. One hold is one undoable gesture.
- While Earlier/Later has focus, Left/Right adjusts one earlier/later step with
  the same hold schedule; no seek occurs. Up/Down moves between the action rows
  on TV, retaining the nearest column; Left/Right on Auto/Reset/Undo traverses
  that row. Tab/Shift-Tab walks Earlier, Later, Auto,
  Reset, Undo, Close. OK/Enter activates once; Auto/Reset/Undo/Close do not repeat.
- A manual press adds to the accepted automatic mapping and freezes analysis
  before dispatch. Manual intent wins over any in-flight result. Controls remain
  responsive and do not restart, reload or rebuffer the video.
  Repeat ticks accumulate in the latest requested manual value even while an
  acknowledgement is pending; only the Applied value waits for acknowledgement.
- **Auto** explicitly clears manual delay and the accepted mapping, creates a
  fresh observation generation, and requests original timing while checking.
  It resumes automatic timing even after a manual adjustment. Where acquisition
  and live correction work but quality gates are incomplete, Auto remains an
  explicit session opt-in with **Auto-sync is experimental.** beside
  it and throughout analysis/applied states. It is disabled only when acquisition
  or the renderer cannot support automatic correction, with the route reason.
  This scoped session action does not change the saved global preference.
- **Reset** clears manual and accepted automatic correction, requests 0.0 s,
  and resumes observation only if the saved automatic preference is enabled and
  the route is qualified, or experimental Auto was explicitly enabled in this
  session. It also removes this scope's saved manual override.
- **Undo** restores the mapping, manual value and automatic/manual policy before
  the last gesture (Earlier, Later, Auto or Reset), in a fresh generation. It is
  disabled before a gesture, after use, or after a scope change. Undoing a pending
  request fences its later acknowledgement. A failed gesture creates no new undo.
- Close/×, Escape, Back on key-up or scrim dismisses to Audio & subtitles with
  focus on Subtitle sync. Back there returns to the transport trigger. No close
  discards an acknowledged correction; it cancels held input. Background analysis
  may continue; callbacks cannot reopen an overlay.

Manual correction and its paused-auto policy belong to the profile, exact media
release, selected audio identity and subtitle content/track identity. Restore on
that exact scope only, including reopen/seek; never carry it to another episode,
release, dub, subtitle or profile. With unproven identity keep it session-only.
Changing the global preference affects future automatic observation, never
erases a scoped manual override. Auto/Reset are the explicit ways to resume it.

## Automatic qualification and lifecycle

**Automatic subtitle timing** defaults On for qualified routes only. Routes with
working acquisition and live correction but incomplete accuracy/resource evidence
retain explicit experimental Auto, off until chosen for that session. A failed
quality gate cannot silently turn on observation. Technically unsupported routes
report unavailable and preserve manual capability where supported.
Qualification is per acquisition/renderer/device route,
including resource class; a gateway pass does not qualify a native host.
The held-out matching-release dialogue corpus must show reliable correction
within 60 seconds of observed playback for ≥90% of eligible fixtures, accepted
correction p95 absolute error ≤250 ms, total incremental memory <64 MiB and
average CPU <10% of one core including acquisition/decoding. Paired playback
must show no additional startup delay, rebuffers or restarts. Record corpus,
coverage/abstention, sample sizes, confidence intervals, route versions and
continuity measurements. The research's looser startup prototype target alone
does not meet this product gate. Drift requires separately qualified evidence
windows at least 10 minutes apart; fixed offset does not imply drift support.

Use bounded speech-activity/timing observations, never speech recognition,
transcription, raw-audio retention or language-model inference. Native desktop
and mobile acquire/analyse locally; never open a server route to enable sync.
Browser/TV-web may use their existing authenticated gateway playback route;
analysis cannot create another upstream reader, change source or block playback.

Source/audio/subtitle/profile replacement, Off, lease expiry and exit fence old
generations and revisions. Seek/discontinuity resets observations; retain an
exact-identity accepted correction only while valid. Compute every retiming from
canonical cues. Accept only current identities and monotonic correction and
renderer acknowledgements. Cache bounded metadata only for proven exact media,
audio, subtitle and algorithm/timeline identity; otherwise session-only. Expired
leases or another profile cannot read/write this correction. Overload or failure
abstains and leaves playback and current timing intact.

## Separate audio sync

**Audio sync** opens the same geometry titled **Audio sync**, with its own
  **Manual [signed value] s**, Earlier/Later, Reset and Undo. Positive delays
audio relative to video. The same 100 ms/hold rules, acknowledgement, error,
focus and exact profile/release/audio scoping apply. There is no Auto action or
automatic audio estimator or Auto paused helper. Audio correction never writes subtitle correction;
changing it invalidates/rechecks subtitle analysis against the audible timeline
without moving acknowledged subtitle cues until an accepted result arrives.
Closing restores Audio sync, rather than Subtitle sync, in the originating panel.

## Acceptance

- **SYNC-01:** on phone portrait/landscape, 1280/1440 desktop and both TV hosts,
  all actions/value/status fit, remain legible at enlarged text and leave the
  picture playing; close/back restores the correct row and transport focus.
- **SYNC-02:** +0.4 automatic and −0.1 manual show **Manual +0.3 s** only after
  acknowledgement; Earlier moves a known cue 100 ms earlier, Later reverses it.
  Verify drift at two playheads, rebased streams and 0.5×/2× playback without
  doubled origin or multiplied correction. A delayed/rejected acknowledgement
  keeps **Applied: +0.4 s** visible while pending or after failure. Retry applies
  once. **Synced** and **Manual** each show the value once, without an Applied row.
- **SYNC-03:** a 1.8 s hold follows the repeat schedule, stops on cancel/focus
  loss and undoes in one action. Test keyboard and D-pad with no seek.
- **SYNC-04:** manual input during checking/application wins; Auto, Reset and
  Undo restore their specified values/policy, including pending requests.
  Reopen/seek retain exact-scope intent; track/dub/release/profile/episode changes
  reject late results and never inherit another scope's manual value.
- **SYNC-05:** original, observing, applied, ambiguous, unsupported, overloaded
  and expired states expose truthful copy. Silence/music, wrong release, dub and
  sparse/forced tracks abstain. Off and worker failure do not disturb playback.
  Under **Automatic timing unavailable**, verify unsupported audio shows
  **Can’t check timing with this audio. Adjust it manually.**, unsupported subtitles
  show **Auto-sync isn’t available for these subtitles.** and analysis failure
  shows **Couldn’t check timing. Try again.**
- **SYNC-06:** default On is enabled only with recorded held-out accuracy,
  resource and continuity gates per route; compile/synthetic/gateway-only success
  cannot enable a default on an unqualified native route. A working but
  quality-unqualified route keeps labelled experimental Auto off until explicit
  session opt-in; missing acquisition/renderer disables Auto with its reason.
  Verify browsers separately and
  record sustained native battery/thermal evidence where applicable.
- **SYNC-07:** Audio sync changes audio alone; subtitle rechecking, Reset and
  Undo preserve separate values. Unsupported audio timing explains availability.

Implementation, visual measurements and physical-device qualification remain
unverified until recorded against each adopting immutable design pin.
