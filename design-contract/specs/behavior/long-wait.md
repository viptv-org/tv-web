# PLAY-LONG-WAIT-001 — A long wait for the picture

Status: **proposed** ([app#2206](https://github.com/viptv-org/app/issues/2206)).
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
- **Given up after 30 s** in which neither happened.
- **Given up after 2 minutes** in any case. Two keyframes are rarely more than
  250 frames apart. A device that needs longer than 2 minutes for those decodes
  about 2 frames a second and can't play the film. A torrent gets the same time
  to start.
- Back, **Close playback** and **Streams** work during the whole wait.
- Live keeps its own rule: 30 s, then it reconnects.
- A torrent keeps its own start budget.
- A player that can't tell what it is doing is given up after 30 s.

An automatic start gives a source 20 s for its first picture. That time doesn't
end the start while the device is decoding a source that has delivered enough.

## What the viewer sees

After 10 s of waiting, the player notice pill appears and stays until the wait
ends:

| Reason | Text |
|---|---|
| Media still arrives, not enough yet | **Still loading, slower than usual.** |
| Enough media, no picture yet | **This device needs a little longer.** |

It is a polite live region, takes no focus and hides while paused. Another
player notice covers it.

When the player gives up, the
[failure page](../../viptv-design-system/components.md#10-player-controls) names
the reason:

| Reason | Headline | Text | First action |
|---|---|---|---|
| Too little media | **This source stopped working** | unchanged | unchanged |
| Enough media, no picture | **This device couldn't show the video** | **The picture took too long on this device. Try again, or choose a source in lower quality.** | **Try again** |
| A download that can't be played | **This download stopped working** | **The file on this device didn't play. Try again, or choose another source.** | **Try again** |

With a position above 0 the text ends **to continue from [time].** **Choose
another source** and **Back** follow.

**Try again** starts the same source or file again at the place the viewer
wanted.

A slow device never moves the viewer to another source by itself: the next one
would likely end the same way, and a download is already on the device. A
download that can't be played moves on to a stream when there is a connection,
with the notice **This download could not play. Trying the next best source…**

## Diagnostics

The failure report says which case it was: no media, media too slow, media but
no decoded frame, or decoded frames without the position moving. It adds the
number of decoded frames, and no title or address.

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
