# PLAY-LONG-WAIT-001 — A long wait for the picture

Status: **proposed** ([app#2206](https://github.com/viptv-org/app/issues/2206),
[app#2228](https://github.com/viptv-org/app/issues/2228),
[app#2302](https://github.com/viptv-org/app/issues/2302),
[app#2315](https://github.com/viptv-org/app/issues/2315),
[app#2391](https://github.com/viptv-org/app/issues/2391)).
Source revision: app `2de66e2e9` on `edge`: `state/ControllerPlayback.kt`,
`state/ControllerBestMatch.kt`, `features/player/PlayerFailurePage.kt`.

## Intent

After a start in the middle or a skip, the device first decodes from the
previous keyframe up to the wanted place, and the position stands still. A slow
or busy device needs longer for that than a source gets to answer. The player
keeps waiting while the wait gets anywhere, says so, and blames the source only
when the source is the reason.

## Rule

A wait begins when the player reports that it is opening or buffering. It ends
when it plays, when the position moves, or when the viewer goes to another
place, which begins a new wait.

- **Still getting somewhere:** frames come out of the decoder, or media arrives
  while the player doesn't hold enough to play on. Media that arrives on top of
  enough doesn't count.
- **The player doesn't answer:** for 5 s it hasn't reacted to anything, because
  the device's decoder holds it up. That is the device's time. Nothing it
  reported before says anything about the source. An answer counts as getting
  somewhere.
- **Given up after 30 s** in which none of this happened.
- **Given up after 2 minutes** in any case. Two keyframes are rarely more than
  250 frames apart. A device that needs longer than 2 minutes for those decodes
  about 2 frames a second and can't play the film. A torrent gets the same time
  to start.
- Back, **Close playback** and **Streams** work during the whole wait.
- Live has its own rule, see [Live](#live).
- A torrent keeps its own start budget.
- A player that can't tell what it is doing is given up after 30 s.

An automatic start gives a source 20 s for its first picture. That time doesn't
end the start when the source has delivered enough or the player doesn't answer.
The wait then ends by the rules above.

The player can also give up by itself: it can't let go of the picture, or it
says it plays and the position doesn't move. That is the device too, before and
after the first picture.

## The decoder or the sound output fails

A decoder or a sound output that fails after the picture has moved was playing
this film until then, so that is the device too. An example is sound that moves to
another output which can't take it. A decoder that the system takes away for
another app is always the device, also before the first picture.

- The player starts again once at the same place, without a message. The last
  picture stays until it plays on.
- While the film is paused or the app is in the background, it starts again when
  the viewer presses **Play**, goes to another place or comes back to the app.
  This doesn't count as the restart at that place.
- A second failure within 10 s of that place shows the device page. A failure at
  another place gets its own restart.
- A film or an episode that plays through the server goes on in a new session at
  that place, as after a skip. The limits above stay the same.
- A download that is damaged at that place goes on as a download that can't be
  played.
- [Live](#live) reconnects instead.

When the server can't open that new session, for a restart or for a skip, the
failure page shows with the server's reason. The place stays the one the viewer
wanted: **Try again** and another source start there, also when **Try again** is
refused again. No other source starts by itself, also after an automatic start.

A decoder or a sound output that fails before the picture has moved is a matter of
the source, as in [SRC-BEST-MATCH-001](source-best-match.md#fallback).

## Live

A live channel has no place to lose, and enough media without a picture is often
a broken feed (no keyframes, a wrong video). That is what backup sources are
for. After 30 s without a picture:

- **The player doesn't answer, gives up by itself, or
  [its decoder or sound output fails](#the-decoder-or-the-sound-output-fails):** the
  device. The channel reconnects to the same source and never moves to a backup
  source.
- **Enough media and no picture:** it reconnects to the same source once. Still
  no picture: it goes on to the next backup source, like after any other failure.

A live start straight from the source goes on through the server after 10 s
without a picture. At the first start this is the one reconnect. After a picture
was up, it is a part of it.

Reconnecting has the limit that every live failure has: five tries for one
source, after 3, 5, 8, 15 and 30 s. A picture starts the count again. When the
tries are used up and no backup source may follow, the failure page shows.

The native desktop app never moves to a backup source by itself, see
[PLAY-RECOVERY-001](player-playback-controls.md#local-desktop-and-same-source-recovery--play-recovery-001).

## What the viewer sees

After 10 s of waiting, the player notice pill appears and stays until the wait
ends:

| Reason | Text |
|---|---|
| Media still arrives, not enough yet | **Still loading, slower than usual.** |
| Enough media and no picture yet, or the player doesn't answer | **This device needs a little longer.** |

It is a polite live region, takes no focus and hides while paused. Another
player notice covers it.

When the player gives up, the
[failure page](../../viptv-design-system/components.md#10-player-controls) names
the reason:

| Reason | Headline | Text | First action |
|---|---|---|---|
| Too little media | **This source stopped working** | unchanged | unchanged |
| Enough media and no picture, the player didn't answer or gave up by itself, or [its decoder or sound output failed](#the-decoder-or-the-sound-output-fails) twice at one place | **This device couldn't show the video** | **This device had trouble playing the video. Try again, or choose a source in lower quality.** | **Try again** |
| The server [can't open the film again](#the-decoder-or-the-sound-output-fails) after a restart or a skip | **This source stopped working** | The server's reason, then **Try again, or choose another source.** A reason that already says to try again is followed by **Or choose another source.** | **Try again** |
| A download that can't be played | **This download stopped working** | **The file on this device didn't play. Try again, or choose another source.** | **Try again** |

With a position above 0 the text ends **to continue from [time].** **Choose
another source** and **Back** follow.

**Try again** starts the same source or file again at the place the viewer
wanted.

A slow device never moves the viewer to another source by itself: the next one
would likely end the same way, and a download is already on the device. This
holds for an automatic start and a download with a connection. [Live](#live)
goes to a backup source only when enough media brings no picture twice. A format
the device can't decode from the start is a matter of the source and still moves
on as in [SRC-BEST-MATCH-001](source-best-match.md#fallback).

The first reason stays. Nothing the player reports after the page is up changes
it, starts another source or turns a download into a stream. **Try again** begins
a new attempt with its own reason.

A film or an episode isn't opened again behind any failure page, also when its
session on the server has ended meanwhile. **Try again**, another source and the
next source then start a new session at the kept place, however long the page was
up. A pause the viewer made before the failure stays. An automatic start still
goes on to the next source.

A download that can't be played moves on to a stream when there is a connection,
with the notice **This download could not play. Trying the next best source…**

## Diagnostics

The failure report says which case it was: no media, media too slow, media but
no decoded frame, decoded frames without the position moving, a player that
didn't answer, one that gave up by itself, or a decoder or sound output that
failed. It adds the number of decoded frames, and no title or address.

## Acceptance

1. A skip on a slow device whose picture comes after 40 s: the pill shows from
   10 s, the picture follows, no failure page.
2. A decoder that does nothing for 30 s with enough media: the device page, with
   **Try again** focused.
3. Decoding that never reaches the place: the device page after 2 minutes.
4. A source that sends nothing for 30 s: **This source stopped working**.
5. A download on a slow device: the device page, no switch to a stream.
6. **Try again** continues at the wanted place, with and without a connection.
7. Phone portrait and landscape, tablet, TV, desktop and web show the pill clear
   of the title, the transport and the timeline.
8. An automatic start whose source has delivered enough and whose decoder shows
   nothing: still waiting at 20 s, the device page at 30 s, no other source.
9. A decoder that holds up the player before anything is loaded: **This device
   needs a little longer.** from 10 s, the device page after 30 s, no other
   source.
10. The player reports a failure of its own while the device page is up: the page
    stays, **Try again** works.
11. The app goes to the background while the decoder hangs: the device page on
    return, no other source, no switch from a download to a stream.
12. A live channel with backup sources whose player doesn't answer or gives up:
    it reconnects to the same source each time. After five tries without a
    picture the device page shows. No backup source starts.
13. A live channel with backup sources that delivers enough and shows no picture:
    it reconnects to the same source once, through the server if the direct way
    shows nothing. Still no picture: the next backup source starts.
14. A decoder that fails once in the middle of a stream or a whole download: it
    plays on from the same place, with no page, no message and no other source.
15. The same decoder fails again at that place: the device page with **Try again**
    focused, on **Best match** and with a download and a connection too. A failure
    10 minutes later restarts once more.
16. A paused film whose decoder is taken away in the background: on return it
    shows its picture and is still paused, and **Play** goes on at the same place.
    The same again three times: no page.
17. A decoder that fails before the picture has moved: **This device can't decode
    this stream**, as before.
18. A sound output that fails once in the middle of a film: it plays on from the
    same place, as in 14. Again at that place: the device page, as in 15.
19. The server session of a film ends while a failure page is up: ten minutes
    later the page is still there and nothing was opened. **Try again**, another
    source and the next source start at the kept place. Paused before the
    failure: still paused after it.
20. The server is full when a film starts again after a decoder failure, and when
    the viewer skips, on **Best match** too: the failure page with the server's
    reason and **Try again** focused, no other source. **Try again** while it is
    still full: the same page. Once there is room, **Try again** and another
    source play on at the place the viewer wanted.
