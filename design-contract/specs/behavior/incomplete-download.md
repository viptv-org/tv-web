# DL-INCOMPLETE-001 — A download that is cut off or damaged

Status: **proposed** ([app#2195](https://github.com/viptv-org/app/issues/2195)).
Source revision: app `2de66e2e9` on `edge`: `player/AndroidPlaybackSession.kt`,
`state/ControllerDownloads.kt`, `downloads/DownloadEngine.kt`.

## Intent

A file on the device can end too early or have damaged parts. Everything that is
there plays. The viewer learns that the rest is missing, keeps their place, and
can get the whole film without looking for it again.

## What plays

- Everything before the damage plays, also right after a start or a skip.
- After a damaged part, playback goes on at the next picture that can be read.
  The position moves with it. No message.
- When nothing readable follows, the file ends there.

## What counts as a cut

Only the file itself decides. The runtime from the catalogue never does: it is
often minutes off, and a whole file would then be called incomplete.

- **The file declares its length** in the container header: ending 1 minute or
  more before that length is a cut. Ending later than that is a normal end.
- **The file declares no length:** a cut needs another sign from the file, which
  is a segment or box that runs past the end of the file, or a read error.
  Without one it ends as a finished title.
- **The file can't be opened or read at all any more**, for example because the
  storage failed: that is not a cut. Nothing is marked as incomplete, and
  playback goes on as for any download that can't be played: from a stream with
  a connection, else with the page **This download stopped working**.
- **The header overstates the length** of a whole file: when the container also
  declares its size, the file has all of it and nothing failed to read, it ends
  as a finished title. When the container declares no size, this can't be told
  apart from a cut and is treated as one.

## At the cut

Reaching the cut isn't the end of the title:

- the saved place is the cut, and the title isn't marked as watched unless it
  already counts as watched there (90 %);
- **Up next** doesn't show and no next episode starts.

With a connection, playback goes on from a stream at the same place, with the
notice **This download is incomplete. Continuing from a stream…** This applies on
**Always ask** too, because going on with a film that is already playing isn't a
new start. If the stream doesn't play, its own failure page follows.

Without a connection, the
[failure page](../../viptv-design-system/components.md#10-player-controls) reads:

> **This download is incomplete**
> The file on this device ends at [1:48:00]. Download it again when you're
> connected.

With a connection but no stream to go on with, the same page reads:

> **This download is incomplete**
> The file on this device ends at [1:48:00]. Download it again, or choose another
> source.

The actions of both are **Choose another source** and **Back**.

A start or skip to a place behind the cut does the same at once. **Watch from the
beginning** plays the file up to its cut.

## On the Downloads page

Once a cut is known, the row's state line reads **Incomplete · ends at
[1:48:00]**, before the source line, and its control shows the alert icon of a
failed download. The row still opens and plays. The
[details sheet](downloads.md#download-details-sheet) shows the same line.

The control's menu, the details sheet and the title's own download menu offer
**Download again** first:

- It fetches the same source again. The file on the device is deleted only when
  the new one is complete, the same as with **Change source**.
- Position, **Keep** and the title's place in the list stay.
- Offline it is disabled with **Needs a connection**.
- When it fails, the old file stays, with **Couldn't download again: [reason]**
  on the row.
- Without a saved source it looks for one, as an automatic download does.
- **Change source** stays beside it, for a source that is itself cut off. Its list
  shows the incomplete download's own source with **Incomplete · ends at
  [1:48:00]** in place of `On this device · [2.0] GB`. Picking that row does the
  same as **Download again**.

A new file has no known cut until playback finds one.

## Acceptance

1. A film of 2 hours cut at 1:48:00, offline, played from 1:40:00: it plays to
   1:48:00, then the page above. Continue Watching shows 1:48:00.
2. The same with a connection: a stream continues at 1:48:00 with the notice,
   with **Default source** on **Best match** and on **Always ask**. When no stream
   is found, the page above follows with its text for a connection.
3. The same film, a skip from 1:00:00 to 1:47:50: the last seconds play first.
4. A file with a damaged part at 60 s: a start at 20 s plays to the damage and
   goes on behind it.
5. The row reads **Incomplete · ends at 1:48:00**. **Download again** fetches the
   same source, and the line goes when the new file is complete.
6. An episode cut in the middle: no **Up next**, and it isn't marked as watched.
7. A file that ends 20 s before the length in its header ends as a finished title.
8. A whole 42-minute file of a title listed at 45 minutes ends normally.
9. A file without a declared length that ends without another sign ends as a
   finished title. With a segment that runs past the end of the file, it is a cut.
10. A whole file whose header says 5 minutes too much ends as a finished title
    when its container declares its size.
11. **Change source** on an incomplete download, picking the source it came from:
    the same source is fetched again, and the old file stays until the new one is
    complete. On a whole download that row stays disabled.
12. **Download again** on a download without a saved source fetches one that can be
    downloaded.
13. A file that can no longer be read while it plays, offline: **This download
    stopped working**, and the row doesn't read **Incomplete**.
14. Phone portrait and landscape, tablet, TV, desktop and web show the page, the
    notice and the row at every text size without a cut text.
