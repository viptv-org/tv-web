# OFFLINE-001 — Offline and server-unreachable state

Status: **proposed**, implemented by app branch `fix/1332-false-offline-cold-start`
([app#1332](https://github.com/viptv-org/app/issues/1332),
[design#265](https://github.com/viptv-org/design/issues/265)).
Source: `state/ControllerConnectivity.kt`, `state/ControllerSession.kt`
(`restoreOrGoOffline`, `startOffline`, `reconnectOnce`),
`state/ControllerDownloads.kt` (`serverOffline`), `components/Offline.kt` and
`App.kt`. The reference board is `reference/screens/html/phone/M3Offline.html`.

## Scope

Every layout shows the same server-down banner with the same copy and
**Retry**, and with **Change server** when the server can't be reached; it has no
Dismiss. Only layouts that have Downloads (Android phone
and tablet) also start offline, show the page state and add
"Downloads still play." to the message. TV, desktop and the browser have no
Downloads: their banner reads the cause alone (**Can't reach your server.**)
with **Retry** and **Change server**, except in the browser, which has no
**Change server** ([CHANGE-SERVER-001](change-server.md)). Android TV does not run
the download engine.

## When the app is offline

- **Causes.** The state has exactly one cause at a time:
  - **No network:** the device reports no network.
  - **Server unreachable:** the device has a network but a request to the
    viewer's server failed (a transport error, a gateway status or a failed
    health check). A request that connected but timed out waiting for its
    answer is a slow server, not an unreachable one: it shows its own
    "took too long" message with a retry and leaves this state alone.
- **Cold start with downloads.** This is for the last open profile's downloads
  on the server whose session is saved
  ([DOWNLOADS-001](downloads.md#one-server-one-profile)). The app reads both
  from the device first; when either is missing it starts as it does without
  downloads. With no network the app then opens Downloads without asking the
  server. With a network it restores the saved session; if the restore has not
  answered within the start limit (4 s), the app asks the server's health
  endpoint. A server that answers keeps the app on the startup screen until the
  restore finishes, so a slow start never flashes the offline state. A failed
  restore or a failed health check opens Downloads offline.
- **During a session.** A failed request or a lost network marks the app
  offline; the next answer from the server clears it.
- **Expired session.** A rejected saved session is never offline: it goes to
  sign-in with **"Session expired. Sign in again."**

## What the viewer sees

| Where | No network | Server unreachable |
|---|---|---|
| Banner above the page | **You're offline. Downloads still play.** | **Can't reach your server. Downloads still play.** |
| Banner on a layout without Downloads (TV, desktop, browser) | **You're offline.** | **Can't reach your server.** |
| Downloads page line | the same line | the same line |
| Notice for a played title without a download | **Needs a connection** | **Needs a connection** |
| Page state for a page that needs the server | **You're offline** | **Can't reach your server** |

- **Banner:** under the header on every page except Downloads, Player and the
  entry/profile screens. A 36 round icon (wifi-off for no network, cloud-off for
  the server), the message, and under it **Retry**, **Change server** (server
  unreachable only) and, where the layout has Downloads, **Downloads** pills. Pills
  that don't fit one row wrap onto the next. Max width 520, radius 20, surface colour. It
  stays until the server answers; there is no Dismiss.
- **Banner at larger text sizes (proposed,
  [DOCK-TEXT-001](../../viptv-design-system/components.md#9-feedback)):** the
  pills sit beside the icon, under the message. When they don't fit there they
  take their own rows across the banner, below the icon and the message, and their
  labels stop growing at the size where **Retry** and **Downloads** still fit one
  row. The room is
  worked out with **Checking…**, the longer label, so nothing moves when **Retry**
  is pressed. The banner grows with its text and the page starts below it. In a
  window less than 600 tall the message stays on one row and stops growing when
  it fills it, which leaves room for the page and the cast mini player.
- **TV banner (proposed, TV-BANNER-ROOM-001):** the same message, **Retry** and
  **Change server** in one row above the page and its header. The banner takes
  its own room: every page starts below it and nothing is drawn under it. Only
  the player, the source sheet and the pages without a banner keep the full
  screen.
  - The card is centred, 32 × scale from the top edge and at least 96 × scale
    from the sides, radius 28 × scale, surface colour: a 56 × scale round cause
    icon, the message bold 32 × scale / 40 × scale, then the actions as
    72 × scale `TvAction`s. At larger text sizes the message takes a second
    line, then stops growing.
  - It never takes focus by itself. Up from the page goes to the header, and Up
    from the header, or from the topmost control of a page without one, reaches
    **Retry**. Right moves to **Change server**. Down returns to the header's
    selected tab, or to the page when it has no header.
  - When it comes or goes, the focus stays on the same item and that item stays
    fully visible. When it leaves while focused, focus goes back to the page.
- **Notices and the banner:** a notice and the banner never overlap, on any
  layout, at any text size and whatever the notice says. The notice is placed
  from the banner's edges: on TV it keeps its place in the page, which starts below
  the banner. On the other
  layouts it keeps its place at the bottom while there is room; in a short
  window it follows
  [NOTICE-DOCK-001](../../viptv-design-system/components.md#9-feedback). The
  cast toast, which sits at the top, moves to 8 below the banner. When the
  banner leaves, a notice goes back to its own place.
- **No repeated line:** a notice never repeats the offline message, because the
  banner, the Downloads line or the page state already shows it. Playing a title
  without a download opens nothing, so the press answers in the same frame with
  the notice **Needs a connection**. A press that opens a page shows no notice
  for being offline.
- **Downloads line:** the icon and message at body colour, with **Retry** and
  **Change server** at the end of the line, or under the message when the line is
  narrower than 560. Network-only actions on rows stay disabled with **Needs a
  connection**.
- **Page state (started offline only).** Until the server answers, every page
  except Downloads and Settings (which keeps **Sign out** reachable) draws the shared page state instead of its content: the
  cause icon, the cause title, **This page needs your server. Your downloads
  still play.**, then **Retry** (primary), **Downloads** and **Change server**. It replaces the
  banner on that page. No request is sent for the page and no request error is
  shown.

## Retry

- **Retry** asks the server once, now. In the frame of the tap its label reads
  **Checking…** and further taps do nothing; it returns to **Retry** when the
  check settles.
- When the server answers, the app restores the saved session without a
  sign-in and the offline state clears.

## Returning online

- A viewer who never left the Downloads landing goes to Home (or the page the
  app would have reopened) when the server answers.
- A viewer who chose a page while offline stays on it, and the page loads.
- A viewer playing a download keeps playing; the restore waits for the player
  to close and leaves them where it returns.

## Acceptance

1. **OFFLINE-01:** with a working server that answers slower than the start
   limit, a cold start never shows Downloads or an offline message and lands on
   Home.
2. **OFFLINE-02:** with the network up and the server down, a cold start opens
   Downloads with **Can't reach your server. Downloads still play.**; with no
   network it reads **You're offline. Downloads still play.**
3. **OFFLINE-03:** started offline, Home, Discover, Search, Calendar, Live,
   My List, Continue Watching, History and Details each show the page state
   with the cause title, the explanation, **Retry** and **Downloads**, and no
   request error. Settings stays reachable so the viewer can sign out.
4. **OFFLINE-04:** **Retry** reads **Checking…** in the frame of the tap; when
   the server answers, the session restores without a sign-in.
5. **OFFLINE-05:** when the server answers, a viewer still on the Downloads
   landing goes Home; a viewer on another page stays there and it loads.
6. **OFFLINE-06:** on TV, desktop and the browser a server outage shows the
   banner **Can't reach your server.** with **Retry** and no Dismiss, and on TV
   and desktop with **Change server**; Play
   reports the server failure, never a Downloads message.
7. **OFFLINE-07:** on TV the banner never takes focus; Up from the header, or
   from the top of a page without one, reaches **Retry**, Right **Change server**,
   Down returns to the page, and when the server answers the banner leaves and
   focus returns to the page. On every TV page, at text sizes 1 and 2, no focused
   item and no title lies under the banner, and the focused item stays the same
   and fully visible when the banner comes and goes.
8. **OFFLINE-08:** with the banner up, a one-line and a two-line notice, with and
   without **Undo**, stay clear of the banner and the bottom bar on phone, tablet,
   desktop, browser and TV, on Home and on Details, at every text size. When the
   banner leaves, the notice returns to its own place.
9. **OFFLINE-09:** offline, playing a title without a download shows **Needs a
   connection** in the frame of the press, and opening Details from a finished
   Continue Watching card shows no offline notice.
10. **OFFLINE-10:** at text sizes 1.0, 1.3, 1.5 and 2.0 on a 390 × 844,
    360 × 640 and 640 × 360 phone, the banner shows its whole message and whole
    **Retry**, **Checking…**, **Change server** and **Downloads** labels, and keeps its size when
    **Retry** is pressed.
