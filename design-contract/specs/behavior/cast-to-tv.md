# PLAY-CAST-001 — Cast to a TV

Status: **proposed** for [design#259](https://github.com/viptv-org/design/issues/259).
Source revisions: app `edge` `f01fdf7f`, backend `edge` `ffe7b33`,
playback-gateway `main` `7ffd30d`.

The owner, 2026-12-06: "ok so our live tv can we support casting with it", then
"well what about other TV's that do support it im not talking about my tv".

Send what the phone is about to play, or is playing, to a TV the platform
already knows how to cast to, and turn the phone into its controller. Live TV
ships first, then movies and episodes.

| Track | Sender | Receivers | Order |
|---|---|---|---|
| **Google Cast** | Android phone and tablet; the web app in Chrome (desktop and Android) | Chromecast, Chromecast with Google TV, Google TV Streamer, Android/Google TV sets (Sony, TCL, Hisense, Philips), TVs with Chromecast built-in (Vizio SmartCast, some LG/Toshiba) | 1 |
| **AirPlay** | iPhone and iPad | Apple TV, AirPlay 2 TVs (Samsung, LG, Vizio, Sony, Roku) | 2 |
| **VIPTV app to VIPTV app** | Any VIPTV client | A TV signed in to VIPTV (Fire TV, Android TV) | 3, [below](#viptv-to-viptv-later) |

The Android TV, Fire TV and desktop apps are never Cast or AirPlay senders.
**Watch on TV** (the Vizio local remote, [components §11](../../viptv-design-system/components.md#11-tv-remote-phone-watch-on-tv--android-phone-and-tablet))
is a different feature and is unchanged: it presses keys on a Vizio TV; casting
moves playback.

## Terms

- **Cast session:** a connection between the sender and one receiver, from
  **Connect** until **Stop casting**, a disconnect or the receiver closing.
- **Remote playback:** what the receiver plays inside a Cast session. The
  phone does not decode it.
- **Cast lease:** the existing playback lease
  ([connection/RemotePlayback.kt](https://github.com/viptv-org/app/blob/f01fdf7f/composeApp/src/commonMain/kotlin/org/viptv/app/connection/RemotePlayback.kt)),
  admitted for the receiver's facts. It counts against the account's playback
  limits like any lease.

## Google Cast

### Receiver: a VIPTV web receiver

VIPTV registers its own **Custom Web Receiver** (CAF, Cast Application
Framework v3), served by the backend at `/cast/receiver/` on the public HTTPS
origin. The Default Media Receiver is not used:

| Need | Default Media Receiver | VIPTV receiver |
|---|---|---|
| Media that needs request headers (some providers, debrid hosts) | Cannot send headers | Never needed: it plays only gateway URLs ([Delivery](#delivery)) |
| Keep the lease alive when the phone sleeps or leaves | Cannot | Renews it with a cast token |
| Report its real decoders before admission | Cannot | `canDisplayType` probe, sent to the sender on connect |
| Channel up/down, the channel line, **Cast from [device]** | Title and image only | Own UI and a custom message namespace |
| Subtitles | WebVTT sidecar only | WebVTT renditions in HLS and sidecars, styled from the profile |
| Artwork through the image proxy | Needs public URLs | Uses signed image URLs |

The receiver is a small static page (HTML, the CAF SDK, our player UI in plain
web code), versioned with the backend. Google requires the receiver's App ID
from the Cast SDK Developer Console; until the receiver is published only
registered test devices can load it. Registration and publishing are owner
steps (see [Open questions](#open-questions)).

### What a receiver can play

The receiver does not trust a table. On load it probes
`CastReceiverContext.canDisplayType(mime, codecs, width, height, framerate)` and
sends the result to the sender as its client facts; admission plans from those
facts like any other client. The planning envelope it is expected to report:

| Fact | Chromecast (2nd/3rd gen) | Chromecast Ultra, Google TV, 4K TVs | Notes |
|---|---|---|---|
| Delivery | HLS (MPEG-TS or fMP4), MP4, DASH | same | MKV, AVI and raw TS URLs are not supported delivery |
| Video | H.264 up to 1080p60 | H.264; HEVC Main/Main10 up to 2160p60; VP9; AV1 on newer models | HDR10 / Dolby Vision only where the probe says so |
| Audio | AAC (LC, HE), MP3, Opus, FLAC | same, plus AC-3/E-AC-3 when the HDMI sink accepts it | DTS, DTS-HD and TrueHD are never assumed |
| Text | WebVTT, TTML, CEA-608/708 | same | SRT, ASS/SSA and image subtitles (PGS, VobSub) are not native |

### Delivery

Every cast admission is `force_gateway: true` with the receiver's facts in
`client`. The receiver never receives an add-on, debrid, IPTV provider or
torrent URL, and never a header: it gets the gateway's viewer-scoped HLS or MP4
URL (`https://<gateway>/media/<viewer>/<id>/<file>`), which carries its
authority in the path and needs no cookie.

What the gateway does, decided from the probe:

| Source | Gateway output for the receiver |
|---|---|
| MP4/HLS with H.264 (or HEVC the receiver reports) and AAC | Copy, HLS fMP4 (MP4 progressive for an MP4 source with `moov` first) |
| MKV, AVI, raw TS with supported codecs | **Remux** to HLS fMP4, no encoding |
| Supported video, DTS / TrueHD / unsupported AC-3 | Copy video, **transcode audio** to AAC stereo (AC-3 5.1 kept when the probe accepts it) |
| HEVC, 10-bit, VP9 or AV1 the receiver does not report | **Transcode video** to H.264 at the receiver's maximum height; the start takes longer and uses an encoder slot |
| Live IPTV (HLS or MPEG-TS from the provider) | The shared live ingest's rolling HLS replay (already copies H.264/HEVC/MPEG-2 and AAC/MP2/MP3/AC-3/E-AC-3); MPEG-2 video and MP2 audio are transcoded |
| Torrent | Gateway torrent runtime, never the phone's native torrent engine |

The gateway must answer the receiver origin's CORS preflight on `/media/` (the
receiver fetches playlists and segments with XHR from the backend origin).
Native direct play on the phone is unaffected.

### Subtitles

- Text tracks (embedded SubRip/mov_text/WebVTT, external SRT) become WebVTT
  renditions in the HLS output, as for browsers.
- ASS/SSA becomes WebVTT text: dialogue and line breaks are kept, positioning,
  fonts, karaoke and drawings are dropped.
- Image subtitles (PGS, VobSub) are not offered while casting; the track panel
  shows them disabled with **Not available while casting**. Burning them in is
  not part of this spec.
- The receiver draws cues with the profile's subtitle size, colours, edge style
  and position, the same values the phone uses.

### Cast tokens and leases

The admission response for a cast client adds `cast_token`: opaque, bound to
that one playback id, its profile and title, valid while the lease lives. The
sender passes it to the receiver in the `LOAD` `customData`, never in a URL.
With it the receiver renews the lease (`POST /api/playback/:id/heartbeat`),
acknowledges the first frame, reports progress for a movie or episode, and
releases the lease when it stops. It can do nothing else. The phone can sleep,
lock or close the app and playback continues on the TV.

### No App ID: the Default Media Receiver

Until the VIPTV receiver's App ID is registered (bootstrap `cast.app_id` is
null), Android and the web app cast to Google's **Default Media Receiver**
(`CC1AD845`), which needs no registration. The Cast button, the picker, the mini
and expanded controllers, channel up/down, **Play here** and the ending and
failure states are the same. What differs:

- The receiver can't report its decoders, so the phone admits with fixed facts:
  H.264 up to 1080p, AAC, HLS fMP4 or MP4, WebVTT.
- The `LOAD` is a plain media item: the gateway URL, title, the programme or
  subtitle line, the signed cast artwork and the live stream type. No
  `customData`, no cast token on the TV.
- The phone keeps the lease: it renews it, acknowledges the first frame, writes
  a movie's or episode's progress from the receiver's position every 15 s and
  releases it when the session ends. Android keeps this running behind the
  Cast media notification; the web app while its tab is open. If the phone
  goes away the lease lapses and the TV stops.
- The TV shows Google's own player UI: no **Ready to cast from [device]**, no
  **Cast from [device]** toast and no channel line. **[Device] is playing for
  [profile]** never appears; another sender taking the TV still shows
  **[Device] is playing from another device**.
- The gateway allows the receiver's origin, `https://www.gstatic.com`, on
  `/media/`.

Registering an App ID switches every sender back to the VIPTV receiver without
an app update.

## Sender UI (Android phone and tablet, web)

### Cast button

The standard Google Cast button (Android `MediaRouteButton`, web
`google-cast-launcher`) in its three states: available, connecting (animated),
connected (filled). It shows only while at least one receiver is discovered on
the network, and never takes space while none is.

| Where | Place |
|---|---|
| Home, Live, My List headers (phone, tablet) | First of the header's round buttons, before the Watch on TV remote button and the avatar; same 44 round surface-1 disc, 20 glyph |
| Details hero (phone, tablet, web) | Header top end |
| Player (phone, tablet) | Top bar end, before the overflow |
| Web player | Right group, before picture in picture; below 1000 wide in the first row, also before picture in picture |
| Web app title bar | The existing cast slot, left of the avatar |

Its accessible name is **Cast**, **Connecting to [device]** and **Casting to
[device]**.

### Device picker

Tapping the button opens the platform's Cast dialog (Android MediaRouter's
chooser, Chrome's device list). VIPTV does not redraw it: the list, the
grouping and the device names are Google's. The phone layout shows it as the
standard bottom sheet: **Cast to** over the device list (icon, name, its status
such as **YouTube** or **Idle**), and a footer link **Stop casting** only while
connected. Choosing a device:

1. The button turns connecting in the same frame.
2. The receiver loads and reports its facts.
3. If something is playing or the viewer pressed play on a channel or title,
   the phone admits a cast lease for it ([Start](#start-on-the-tv)).
4. Otherwise the session idles; the receiver shows the VIPTV mark with **Ready
   to cast from [device]**, and the next Play goes to the TV.

### Start on the TV

- From the **player**: local playback pauses in the frame of the pick and keeps
  its frame under **Casting to [device]**. The cast lease is admitted with the
  same source, the same profile and the shown position (live: the live edge).
  When the receiver reports its first frame, the local lease is released and
  the phone's player becomes the [expanded controller](#expanded-controller).
- From a **channel, title or Continue Watching card** while connected: Watch,
  Play, Resume and a tapped channel row go to the TV and open the expanded
  controller. The source rules are the profile's (best match, Always ask,
  remembered source), resolved on the phone exactly as for local playback.
- **Preparing on TV** shows on the controller while the receiver opens, with
  the title art filling as in the player opening screen; the TV shows the
  same opening screen.

### Mini controller

While a cast session plays, every screen of the phone shows a bar, at least 64 tall,
above the bottom nav (tablet: bottom of the content column; web: the bottom
bar): 48×48 art (channel logo or poster, radius 8), two lines — the title
(15/600) and **Casting to [device]** (13, text.secondary) — and one 44 control:
play/pause for VOD, **Stop** (square) for live. A 2 accent progress line runs
along its top edge for VOD. Tapping the bar opens the expanded controller.
It is hidden inside the expanded controller and the player. While a channel
plays on the TV, its Live row carries **On TV** (12/700, accent) after the
channel name. No notice covers the bar
([NOTICE-DOCK-001](../../viptv-design-system/components.md#9-feedback)).

At text size 1.0 each line is one row, with an ellipsis when it is too long.
At a larger text size (proposed, DOCK-TEXT-001) a line that doesn't fit takes a
second row and the bar grows. If two rows don't hold it, or the window has no
height for them, both lines shrink together until they are whole, to no less than
their size at text size 1.0. A title that is too long even then ends in an
ellipsis and shows at least as much as at text size 1.0. A line that is whole at text size 1.0 is therefore whole at
every size. The page's last row still scrolls clear of the taller bar.

The bar is one solid colour down to the bottom nav: the nav's fade never covers it.
The two move as one: when the nav slides away or comes back, no page shows between
them and neither covers the other.

### Expanded controller

A full-screen page (phone portrait shown; landscape and tablet keep the same
order in two columns) over a blurred, 0.4-dimmed copy of the art:

1. Top bar: down chevron (back to where it was opened), **Casting to [device]**
   centred, the Cast button.
2. Art: the channel logo on a surface-2 tile (live) or the backdrop at 16:9.
3. Title block: live — **[number] · [channel]**, the programme on now and its
   **[start]–[end]** line with the guide's progress bar; VOD — title,
   **S1 · E4 · [episode]**.
4. Live: **Channel down** · **Stop** · **Channel up** (the outer two 64 round
   surface-3, Stop the 72 accent disc). VOD: −10 · play/pause (72 accent disc)
   · +10, then the timeline with the player's labels.
5. Volume: a slider driving the receiver's volume (and the phone's hardware
   volume keys while the app is foregrounded), and mute.
6. Tools row: **Audio & subtitles** (the receiver's tracks), **Channels**
   (live: opens the current Live list as a sheet; a pick casts it), **Streams**
   (choose another source on the TV: the source picker opens over the
   controller, which stays expanded, and a pick always casts; see
   [SRC-DRAWER-001](source-drawer.md#cast-controller-play-cast-001)),
   **Play here**.

Live channel switching:

- **Channel up** and **Channel down** step through the list the cast started
  from (the Live page with its source, group, favourites or search, in its
  order), wrapping at the ends. A channel that needs a source pick on
  **Always ask** opens the picker on the phone.
- A press updates the title block in the same frame, the old lease is released
  once the new one is admitted, and the TV shows the channel line while the
  new channel opens. Presses within 600 ms coalesce into one admission for the
  last channel.
- A failed channel keeps the controller on that channel with
  **[Channel] didn't start on [device].** and **Try again** · **Next channel**.

### Ending

| Event | Phone | TV |
|---|---|---|
| **Stop** (live) or **Stop casting** | Controller closes to the screen it opened from; the lease is released | Receiver app closes; the TV returns to its home |
| **Play here** | Releases the cast lease, opens the local player at the receiver's last position (live: the live edge) and keeps the session connected | Receiver shows **Ready to cast from [device]** |
| Receiver disconnects (network, TV off, another app took over) | Mini controller and controller turn to **Disconnected from [device]** with **Play here** · **Reconnect**; after 30 s without a choice the bar disappears | — |
| Another sender takes the receiver | Same as disconnect; the toast **[Device] is playing from another device** | Plays the other sender's media |
| Profile mismatch on reconnect (the receiver plays another profile's lease) | Controller shows the other profile's title read-only under **[Device] is playing for [profile]** with **Take over** (casts this profile's last media) and **Leave** | Unchanged until Take over |
| Lease refused (playback limit, parental lock) | The existing playback error, on the controller instead of the player | Receiver stays on **Ready to cast** |
| Media the receiver cannot play even after transcoding | **This source can't play on [device].** with **Choose another source** (the picker over the controller; a pick casts) · **Play here** | Ready to cast |

Progress: during VOD casting the receiver reports progress with the cast
token at the same cadence as the phone player; Continue Watching resumes from
the TV's position on any device.

Notifications: Android's Cast media notification and lock-screen controls
show the same art, title and controls as the mini controller (live: Stop and
channel up/down).

### Web player AirPlay

Status: **proposed** for [app#1686](https://github.com/viptv-org/app/issues/1686).
Only where the browser exposes WebKit's playback target picker and its
availability event; Chrome's Cast sender and WebKit's picker never share a
browser, so the web player keeps one button in the existing cast slot and it
does whichever is available.

- **Button:** Apple's AirPlay glyph in the web player's cast slot, in the right
  group before picture in picture. Below 1000 wide it stands in the first row,
  also before picture in picture, so **Streams** keeps its width.
  Its accessible name is **AirPlay**. It is hidden while no target is
  available and while Google Cast is available. It opens the system picker;
  the picker is the system's own.
- **Active state:** while a TV plays through AirPlay the glyph carries the
  accent on an accent 0.16 disc, as picture in picture does, and the button
  reads as selected. The button stays to change or stop the route. Picking another output
  or **Turn Off AirPlay** in the system picker, the TV dropping off, a failed
  native start, or leaving the player ends AirPlay.
- **Picture:** while the TV plays, the page shows `color.bg` and
  **Playing on TV** as [Direct AirPlay](#direct-airplay) does; WebKit gives no
  device name. The line comes once the TV plays, not while it starts, and
  leaves when playback returns to the page. The title's second line has it
  where the window has no room above the controls.
- **Keeping the picture:** while a TV plays the page keeps one video element.
  A seek, the next episode, another source or **Try again** loads into that
  element, so AirPlay continues; only when AirPlay is off or the player closes
  does a new element replace it. A seek inside the native seekable range is a
  native seek; beyond it the lease reopens into the same element. Playback
  speed, volume, mute and the chosen audio track carry over. Nothing is saved
  until the TV has reached the carried position.
- **Return:** ending AirPlay normally brings playback back to the page at the
  TV's last position, paused or playing as the TV was. A failed native start
  or a target that drops before the TV plays takes playback back at the kept
  position and shows the existing player notice
  **Couldn't play on the TV. Playing here.** for 4 s. Live returns to the live
  edge.
- **Subtitles:** when the chosen subtitle is a rendition in the gateway
  playlist, the TV shows it and the page hides its own copy, restoring it on
  the way back. The page draws provider subtitles itself: neither the TV nor
  the page shows them while the TV plays, the line adds **These subtitles can’t
  show on the TV**, and their rows in the track panel are disabled as for
  Direct AirPlay. There is no conversion.
- **Paused past the lease:** the page doesn't renew the lease while it is hidden
  and paused, so it ends. Resuming then opens a new one at the kept position in
  the same element.
- **iPhone:** where the browser plays through ManagedMediaSource, WebKit
  reports no target, so the button stays hidden. The iPhone app has AirPlay.

## TV (receiver) UI

Drawn at 1920×1080 by the VIPTV receiver, in the TV design system.

- **Ready to cast from [device]:** the VIPTV mark centred on the background
  with the line under it.
- **Opening:** the player opening screen (title art filling left to right with
  real progress, the stage line under it).
- **Cast from [device]:** for 4 s after a cast starts, and after a channel
  change, a toast at the TV toast place, top-centre (surface-3, radius 20, 24 × scale padding): the
  profile's avatar, **[Profile] · Cast from [device]**, then the channel line or
  title. [device] is the sender's name as Cast reports it ("Pixel 9").
- **Playing:** live shows the player's live status pill top-right once the toast is gone; a channel
  change shows the channel line (logo, **[number] · [channel]**, the programme)
  bottom-left for 4 s. Controls are the phone's; the TV remote's play/pause works
  through CAF's media session.
- **Idle:** after 5 minutes on Ready to cast with no load, the receiver closes
  itself.

## AirPlay (iPhone and iPad)

- The system **AirPlay** route button (`AVRoutePickerView`) in the player's
  top bar and the expanded controller's top bar; the system picker lists the
  receivers.
- In the player the button shows once iOS finds a receiver, and stays while a TV
  plays so the picture can come back. iOS is asked only while the controls are
  on screen and the app is in the foreground. The controls don't hide while the
  system picker is open. The source drawer covers the button.
- Picking a receiver re-admits playback for the AirPlay facts (HLS fMP4 or
  MPEG-TS, H.264, HEVC where the receiver is a 4K Apple TV or an AirPlay 2 TV
  that reports it, AAC and AC-3, WebVTT renditions) through the gateway, and
  hands the URL to `AVPlayer` with external playback. Remux and transcode rules
  are the Cast table's. No custom receiver exists: the phone keeps renewing the
  lease, so playback stops if the app is killed.
- The phone shows the same expanded controller with **Playing on [device]**
  and the AirPlay route button in place of the Cast button. Live channel
  up/down works the same way (a new admission and a new `AVPlayerItem`).
- Ships after Google Cast live and VOD.

### Direct AirPlay

The picture is on the TV or in the
[picture in picture window](ios-picture-in-picture.md), never both.

Until playback is re-admitted for the receiver, iOS can already move the
player's video to a TV, from Control Center or the system picker. The TV then
plays the phone's own source, and the phone keeps its player:

- **Picture:** the phone draws `color.bg` instead of the video, with the label
  **Playing on [device]** above the play button. It reads **Playing on TV**
  when iOS gives no AirPlay name. Geometry is in
  [components §10](../../viptv-design-system/components.md#10-player-controls).
  The controls, their hiding and every gesture stay the same.
- **Subtitles inside the file:** the TV draws them; the profile's
  subtitle styles don't reach it. The phone draws none. The panel's styles still
  save, and apply once the picture is back.
- **Provider subtitles:** the app draws these itself and can't hand them to the
  TV. While one is selected the label adds **These subtitles can’t show on the
  TV**. In the track panel their rows are disabled with **Not available on the
  TV**; the selected one keeps its check, and **Off** and the file's own
  subtitles stay available.
- **Back on the phone:** the picture and the selected subtitles return, with the
  cue of that moment and the profile's styles.
- **Next, Previous and autoplay** keep the picture on the TV. The opening screen
  of the next title replaces the label while it shows.
- **Background and lock:** the TV keeps playing. If the picture comes back while
  the app is in the background, the sound continues as it does without AirPlay.
- Every change shows in the frame iOS reports it. Nothing polls.

## VIPTV to VIPTV (later)

For a TV that runs VIPTV but has no Cast receiver, such as the owner's Fire TV
(session "VIPTV · AFTLAS01").

- **Presence:** a TV app keeps one push channel open
  (`GET /api/remote/events`, SSE) while it runs, and announces itself as a
  receiver on it. A TV is listed when its channel is open, or when it was open
  within 90 s.
- **Picker:** the same Cast button opens VIPTV's own sheet when VIPTV TVs are
  online: **Cast to** with a **VIPTV apps** group (the session's device name,
  "VIPTV · AFTLAS01", and its profile) above the Google Cast devices, which the
  sheet hands to the system dialog.
- **Start:** `POST /api/remote/devices/:session/commands` with the same
  intent the phone would play; the server pushes it to the TV within 1 s, the
  TV opens it with the same source rules for the same profile and shows **Cast
  from [device]** for 4 s. A TV signed in to another profile switches to the
  sender's profile only when that profile is on the device's allowed list
  (`auth_device_profiles`), otherwise the phone shows
  **[TV] can't use [profile]**.
- **Background:** Android TV 10 and newer needs **Display over other apps** to
  bring the app forward from the background (the permission the updater already
  asks for). Without it the TV shows the system notification **[Profile] wants
  to play [title] · Open**. A TV whose process is gone is not online.
- **Controller:** the same mini and expanded controller, sending
  `play`, `pause`, `seek`, `channel_up`, `channel_down`, `volume`, `stop`
  commands and reading the TV's state events.

## Acceptance

1. **PLAY-CAST-1:** on a Wi‑Fi with a Chromecast, the Cast button appears on
   Home, Live, Details and the player within 5 s of opening the app; on a
   network with none it never draws and nothing shifts.
2. **PLAY-CAST-2:** playing a live channel on the phone, picking the
   Chromecast pauses the phone at once; the TV shows **Cast from Pixel 9**
   and the channel within 8 s; the phone shows the expanded controller and has
   released its own lease.
3. **PLAY-CAST-3:** **Channel up** from 101 shows 102 on the phone in the
   same frame and on the TV once it opens; three presses within 600 ms open
   only 104.
4. **PLAY-CAST-4:** an MKV HEVC 10-bit episode with DTS cast to a 2nd-gen
   Chromecast plays as transcoded H.264 with AAC; to a Chromecast with Google
   TV 4K it plays as remuxed HEVC with AAC; Playback info on the controller
   names the decision.
5. **PLAY-CAST-5:** an episode with an ASS track casts with WebVTT subtitles
   in the profile's size; a PGS track is listed disabled.
6. **PLAY-CAST-6:** locking the phone for 10 minutes while casting keeps the
   TV playing; a movie's Continue Watching position on the phone matches the
   TV's within 30 s.
7. **PLAY-CAST-7:** **Play here** at 41:10 opens the phone player at 41:10
   and the TV returns to **Ready to cast from Pixel 9**.
8. **PLAY-CAST-8:** turning the TV off shows **Disconnected from Living Room
   TV** with **Play here** · **Reconnect**; Play here resumes locally.
9. **PLAY-CAST-9:** the receiver never receives a URL other than the
   gateway's `/media/` path, and no request it makes carries a provider
   header (network log of the receiver).
10. **PLAY-CAST-10:** from Chrome on desktop, the web app's title bar Cast
    button casts a live channel with the same controller in its bottom bar.
11. **PLAY-CAST-11 (direct AirPlay):** an episode playing its own English
    subtitles moves to **Living Room**: the TV shows them, the phone shows
    **Playing on Living Room** and no subtitles. Back on the phone, the current
    line shows again at the size chosen meanwhile.
12. **PLAY-CAST-12 (direct AirPlay):** with a provider subtitle selected, the
    frame that shows **Playing on Living Room** also shows **These subtitles
    can’t show on the TV**, and the panel lists that subtitle disabled with its
    check. Choosing a subtitle inside the file removes the note.
13. **PLAY-CAST-13 (direct AirPlay):** **Next**, **Previous** and the countdown
    to the next episode keep the TV and its subtitles; locking the phone keeps
    the TV playing.
14. **PLAY-CAST-14:** at text sizes 1.3, 1.5 and 2.0 on a 390 × 844,
    360 × 640 and 640 × 360 phone, the mini controller shows **Casting to
    Living Room TV** and **Disconnected from Living Room TV** whole, and the
    page's last row scrolls clear of the bar.

15. **PLAY-CAST-15 (web AirPlay):** in Safari with an AirPlay target on the
    network, the player shows the AirPlay button in the cast slot; with no
    target it draws nowhere. In Chrome the Cast button is unchanged and no
    AirPlay button appears.
16. **PLAY-CAST-16 (web AirPlay):** starting AirPlay carries the position,
    pause state, volume, mute and speed to the TV; seeking, the next episode
    and another source keep the same video element and AirPlay, and no saved
    position passes through 0 during the change.
17. **PLAY-CAST-17 (web AirPlay):** ending AirPlay normally returns the
    picture to the page at the TV's last position, paused or playing as it
    was. A failed native start or an early drop returns it at the kept
    position with **Couldn't play on the TV. Playing here.**
18. **PLAY-CAST-18 (web AirPlay):** while the TV plays the page shows
    **Playing on TV** on `color.bg`, and not before or after. With a provider
    subtitle selected it adds **These subtitles can’t show on the TV**; with a
    gateway playlist subtitle selected the TV shows it and there is no note.
    After AirPlay the selected subtitle returns.

## Open questions

- Registering the Cast App ID and publishing the receiver need the owner's
  Google account and the $5 developer fee; which origin hosts the receiver.
  Until then casting uses the Default Media Receiver (above).
- Whether a cast lease should count against the account's concurrent stream
  limit when the phone holds none (proposed: yes, as one stream).
- Encoder capacity for video transcodes to older Chromecasts; the gateway may
  need to refuse with **This source can't play on [device].** under load.
