# SRC-BEST-MATCH-001 — Best match source autoplay, ranking and fallback

Status: **partly implemented**. Shipped in app `62e0c949`, backend `e1ec02d`
and core `985a23f`: the ranking order and hard filters below without the
decode-class and series-memory keys, the Best matches and All sources groups
with their headers and the Best match marker, progressive ranking, and the
immediate start of the best match
([app#336](https://github.com/viptv-org/app/issues/336)), which the owner's
grace window and start cap below supersede. Also shipped: the
[fallback](#fallback) with its notices in app `805b7c0f`
([app#411](https://github.com/viptv-org/app/issues/411)), the [remembered
source](#remembered-source) in app `5e4ebbc7`
([app#419](https://github.com/viptv-org/app/issues/419)) and the [controlled next
episode](next-episode-autoplay.md#how-the-next-episode-starts) with its
last-three-minutes preparation in app `f19e0dc6` and `9e236f52`
([app#417](https://github.com/viptv-org/app/issues/417),
[app#420](https://github.com/viptv-org/app/issues/420)). Shipped in app
`e8483653` ([app#1350](https://github.com/viptv-org/app/issues/1350)): the
[grace window](#start) and start cap, the early instant start now at 1.5 s
after the first eligible row, and Play seeded from the [Details
preview](#details-preview-seed). Shipped in core `b580b43`, backend `679368c`
([backend#562](https://github.com/viptv-org/backend/issues/562)) and app
`7ade6d8f`
([app#1790](https://github.com/viptv-org/app/issues/1790)): the [original
language](#original-language) in ranking on the server and on the device.
Shipped in core `e9f9d3e`, backend `d3940db` and app `676ffdf46`
([core#32](https://github.com/viptv-org/core/issues/32)): decode-class ranking,
series memory and [device capability](#device-capability) reporting. Shipped in
core `104971b`, backend `8efc8c7` and app `0c8a5c251`
([design#142](https://github.com/viptv-org/design/issues/142)): [provider
affinity](#provider-affinity). Shipped in core `b81839d`
([app#1755](https://github.com/viptv-org/app/issues/1755)): the [can be
followed](#can-be-followed) key. tv-web reports its device capability since
tv-web `dda8f17`, but sends no series memory, provider affinity or original
language. Proposed, not implemented: keeping [series memory](#series-memory) on
the device ([app#1816](https://github.com/viptv-org/app/issues/1816)), and
[racing starts](#racing-starts-proposed-not-authorised), from the same owner
decision of 2026-11-06. The player's opening screen and its progress art are
[components.md §9](../../viptv-design-system/components.md#9-feedback). No
device evidence is recorded for the shipped parts.

Source revisions: design `05c6078`; app `62e0c949`, `805b7c0f`, `f19e0dc6`,
`9e236f52`, `5e4ebbc7`, `676ffdf46`, `0c8a5c251`, `e8483653` and `7ade6d8f`;
backend `e1ec02d`, `d3940db`, `8efc8c7` and `679368c`; core `985a23f`,
`e9f9d3e`, `104971b`, `577d20d`, `023313a`, `b81839d` and `b580b43`.
Prior art and citations: [workspace research
note](https://github.com/viptv-org/workspace/blob/main/docs/research/source-autoplay.md).

Owner decisions: the best match starts as soon as it meets every preference and
at the end of discovery otherwise
([app#336](https://github.com/viptv-org/app/issues/336)), **superseded** by a
1.5 s grace window for a better row and a 5 s start cap
([design#142](https://github.com/viptv-org/design/issues/142)), shipped in app
`e8483653` ([app#1350](https://github.com/viptv-org/app/issues/1350)); one audio
preference for every title type (no anime override); automatic fallback to the
next source, at most three attempts; WEB and BluRay releases preferred;
HDR/Dolby Vision preference exists but is off by default; the profile remembers
the provider of its last presented start and that provider breaks ties; racing
two starts ships only after measurement; the source list sorts by the
preference ranking into a named batch (see [Source
groups](#source-groups-best-matches-and-all-sources)).

## Intent

A profile whose **Default source** is **Best match** presses Play and gets the
source it would most likely have chosen itself: playable on this device, in the
audio it asked for, from a good release, without waiting for the slowest
provider. On **Always ask** ordinary Play opens the picker and nothing starts,
except for a title with a [remembered source](#remembered-source) or a
downloaded copy (rule 6 under [Start](#start)) and for the
[controlled next episode](next-episode-autoplay.md#how-the-next-episode-starts).
In both modes ranking orders the list, groups it under **Best matches** and
**All sources**, and marks the first Best matches row **Best match** (see
[Source groups](#source-groups-best-matches-and-all-sources)).

## Entry and exit

Entry: Play/Resume-with-new-source, an episode activation, or a next-episode
activation. The Sources picker opens and discovery streams rows into it. A
title with a remembered source, and the controlled next episode, reach that
discovery themselves (see below and
[PLAY-NEXT-AUTOPLAY-001](next-episode-autoplay.md#how-the-next-episode-starts)).

Exits: playback of the row that started, activated by the viewer or
automatically; cancellation, which leaves the viewer on the populated picker
with focus where the cancelling action put it; Back, which behaves exactly as
Back on the picker does; or an exhausted fallback, which leaves the viewer on
the picker with the failed rows annotated.

Exact-source Resume (same source as last time) keeps its own narrowly defined
path and never starts automatically. Two starts do: the [remembered
source](#remembered-source) and the [controlled next
episode](next-episode-autoplay.md#how-the-next-episode-starts).

## Start

1. On **Best match**, and on the remembered-source start, discovery streams
   rows into the picker and every ranking request ranks the rows received so
   far (see [Progressive ranking](#progressive-ranking)). Rows failing a hard
   filter never become the target.
2. The target is the first Best matches row, the same row that carries the Best
   match marker (`best_match_id`). Every rule below starts that row.
3. **Grace window** (implemented, [app#1350](https://github.com/viptv-org/app/issues/1350)).
   When a ranking first reports a target that fully meets every preference
   (below), the picker waits **1.5 s** for a better row, then starts the best
   row so far that fully meets every preference, or starts it as soon as
   discovery ends if earlier. Only a row that also
   fully meets every preference and ranks above the target takes the start, and
   the window is fixed: a later arrival neither restarts nor extends it, so a
   row that ranks higher without meeting every preference never starts this way.
   The picker closes and playback opens on that source, exactly as if the viewer
   had activated the row. A row that arrives later neither replaces it nor
   interrupts playback.
4. **Start cap** (implemented, [app#1350](https://github.com/viptv-org/app/issues/1350)).
   When no ranking has reported a full match, the best eligible
   row starts **5 s** after the first eligible row arrived, or when discovery
   ends, whichever comes first, and the picker closes exactly as above. A row
   arriving after either leaves playback alone. Discovery is never waited out
   for its slowest provider.
5. **Early instant start** (implemented, [app#1260](https://github.com/viptv-org/app/issues/1260)
   and [app#1350](https://github.com/viptv-org/app/issues/1350)).
   When no ranking has reported a full match **1.5 s** after the first eligible
   row arrived, the highest-quality Best matches row that is instant and not
   above the profile's **Preferred quality** starts, even while a provider is
   still answering; rows of equal height keep the ranking order.
   Instant means direct HTTP(S), or a debrid row its provider marks cached
   (`⚡` or `+`, shown as `⚡ Instant`). With **Auto** any height counts, and
   a row of unknown height counts only on **Auto**. Without such a row
   the start waits for the 5 s start cap or the end of discovery. The
   remembered-source start keeps its own rule.
   The owner asked for it on the Fire TV, 2026-12-05: "I feel like it takes a
   long time to still checking sources and it doesn't actually auto play".
6. **Downloaded copy** (proposed, [app#1492](https://github.com/viptv-org/app/issues/1492)).
   A completed download of the title is an instant best match on both
   **Default source** values: the picker shows it pinned and it starts after
   the 1.5 s grace, ahead of any streamed row and of a remembered source.
   Rules and Back are [SRC-DRAWER Back from the player](source-drawer.md#back-from-the-player).
7. When the provider ceiling ends discovery, the picker keeps the rows that
   arrived and nothing starts.
8. With no row passing the hard filters there is no target and nothing starts.
9. On **Always ask** nothing starts on its own, except a title with a
   [remembered source](#remembered-source) or a downloaded copy. The [next
   episode](next-episode-autoplay.md#how-the-next-episode-starts) opens the
   picker there too.

A discovery starts at most one source. Group membership is computed before the
provider and quality filters, so a filter never changes the target. The two
timers are the owner's 2026-11-06 decision
([design#142](https://github.com/viptv-org/design/issues/142)); they supersede
the earlier "as soon as" and "when discovery ends" starts and are implemented
in app `e8483653` ([app#1350](https://github.com/viptv-org/app/issues/1350)).

### Details preview seed

Shipped in app `e8483653` ([app#1350](https://github.com/viptv-org/app/issues/1350)).
Every Details layout — phone, tablet, desktop, web and TV — previews sources
for the resume target (the hero episode, else the title) while the viewer
reads Details. The preview uses the same progressive ranking and Best-match
clock as Play for the same profile and target. Play from Details, when no
source is remembered and the title is not being downloaded, seeds from that
preview:

- the picker shows the preview's rows in the same call; a settled preview is
  treated as a finished discovery, so playback starts at once without waiting
  for a start timer or a second discovery;
- a settled preview whose ranking failed is ranked again on Play from its own
  rows, and searched again only when its search broke off;
- the grace window and start cap carry over from the preview's first full
  match and first eligible row, so a preview past either deadline starts
  playback at once;
- while the preview is still searching, Play follows that search and shows its
  new rows as they arrive; only when Play has to run a fresh search are the new
  rows added beside the preview's;
- a remembered-source start ignores the seed, and on **Always ask** the picker
  opens with the preview's rows and nothing starts on its own.

### Fully meets every preference

The ranking reports `best_match_fully_matches` for the target when all four
hold:

| Preference | Met when |
|---|---|
| Quality | At the cap: the lower of the profile's **Preferred quality** and the device's display height, or whichever of the two is set. With no cap, any known height. |
| Audio | The row reports no audio languages, or one of them is the target language: the profile's **Preferred audio**, or the title's original language when none is preferred. With no target language, every row meets it. |
| HDR and Dolby Vision | **No preference**: always. **Prefer**: the row reports HDR or Dolby Vision. **Avoid**: it reports neither. |
| Delivery | Not a torrent: direct HTTP(S), including debrid, and a row whose transport is unknown. |

A lower release type or a resolution below the cap orders the row under another;
it does not withhold the start. When the title's [original
language](#original-language) is unknown, every row meets the audio preference
under **Original language**.

### What stops an automatic start

Any of these stops it, and nothing starts for the rest of that discovery:

- Choosing a source, closing the picker or leaving the screen; discovery is
  cancelled with it.
- A drag on the list, by touch or pointer.

These do not stop it: rows arriving and re-ranking, initial focus placement,
moving focus with the D-pad or arrow keys, wheel scrolling, pointer hover,
window focus changes, and changing the provider or quality filter.

### Racing starts (proposed, not authorised)

For a start whose target is a torrent, or whose provider's recent startup
failure rate on this device is high, the app may open the next ranked row in
parallel — muted and unseen — and keep whichever reaches a first frame first,
cancelling and releasing the other. Only the winner's provider reaches
[provider affinity](#provider-affinity), and the loser is never
announced.

It ships only behind the measurement in
[app#955](https://github.com/viptv-org/app/issues/955): time to first frame and
failure rate for single and raced starts, per provider and delivery type, with
the extra bandwidth and connections recorded. Until that measurement recommends
it, a discovery starts exactly one source.

## Remembered source

Shipped in app `5e4ebbc7` ([app#419](https://github.com/viptv-org/app/issues/419))
on both **Default source** values. It stores a choice; it does not rank. The
ranking order never reads it, and the [series memory](#series-memory) stays
separate from it.

**Stored:** the add-on's `provider_id` and the source's audio languages, never
the source id or URL, because both expire and are resolved again from a fresh
discovery. One entry per profile and title, in the device's own store, at most
200 titles and 8 languages per title; it survives restarts and never leaves the
device. An episode is stored as its series, so every later episode inherits it;
a movie is stored as itself. tv-web stores and matches more than this; see
[tv-web remembered source](#tv-web-remembered-source-proposed).

**Written** only by a source the viewer picked by hand that reached a presented
frame. A failed start, an undecodable start and an abandoned pick clear the
pending choice before any frame, so they never replace the last successful one.
An automatic start never writes it.

**Read** by Play of that title, including a resume from Continue Watching, and
by the successor start: Next, the TV Next pill, the end panel's primary action,
the countdown and the [next-episode preparation](next-episode-autoplay.md#preparation).
Discovery ranks the fresh rows as for any start and the viewer picks nothing.
The start is the first of:

1. a row from the remembered add-on carrying one of the remembered audio
   languages;
2. any row carrying one of those languages;
3. with no remembered language, a row from the remembered add-on;
4. nothing: the picker opens with the rows and nothing plays. A row in another
   audio language is never a substitute.

The remembered start is a Best match start, so its failures fall back over the
ranked rows and end on the picker with the `Didn’t start` labels.
**Choose source** always opens the picker, and so does any title without an
entry. Another profile never inherits one.

## Provider affinity

Owner decision 2026-11-06 ([design#142](https://github.com/viptv-org/design/issues/142)).
Shipped in core `104971b`, backend `8efc8c7` and app `0c8a5c251`, for add-ons:
the entry holds the add-on's `provider_id`, never the debrid service.

**Stored:** the provider of the last start on this profile that reached a
presented frame — the add-on's `provider_id` or, for a debrid source, the debrid
service that served it (for example `TB+`). One entry per profile, in the
device's own store, beside the [remembered source](#remembered-source) and
under the same boundaries: written on this device only, survives restarts,
never leaves the device, never shared with another profile.

**Written** by every start that reaches a presented frame, manual or automatic,
and only by one. A start that failed, never decoded or was cancelled before the
first frame leaves the stored provider in place, so the entry follows the source
that actually played. (The [remembered source](#remembered-source) differs: only
a manual pick writes it.)

**Read** by ranking as the tie-breaker of key 9: rows from that provider win
ties within their tier. It cannot lift a row over a better language tier,
quality cap class, resolution, HDR answer or delivery, cannot subvert a hard
filter and never decides the target on its own. For an episode the series-memory
key still outranks it. The [remembered source](#remembered-source) start ignores
it, because it starts the remembered add-on's row.

The shared ranking applies it; clients render the order it returns and never
recompute the tie-break. A row whose provider is unknown neither wins nor loses
a tie.

## Series memory

The ranking key is shipped in app `676ffdf46`, which keeps the memory until the
app closes. Keeping it on the device is proposed
([app#1816](https://github.com/viptv-org/app/issues/1816)).

**Stored:** the add-on's `provider_id` and binge group of the last episode that
started. One entry per profile and series, in the device's own store, at most
100 series and 8,000 characters; the series started longest ago goes first. It
survives restarts. Every ranking request for an episode carries its series'
entry, and the server never keeps it.

**Written** by every start of an episode that reaches a presented frame, manual
or automatic, so a manual pick of another source replaces it. A start from a
source without a binge group clears the entry: the older one no longer describes
what the viewer watches. A failed or cancelled start leaves it alone, and so
does a download that only passes its [language
check](downloads.md#language-check).

**Cleared** entirely when the viewer signs out (offline too), signs out all
devices or deletes the account; for one profile when it is removed; and for one
series when a download from the remembered source turns out to have neither audio
nor subtitles the profile [understands](#can-be-followed). An expired session or
a lost connection clears nothing.

**Read** by ranking as key 5, for episodes only.

## tv-web remembered source (proposed)

The shared TV client ([tv-web](../../docs/platforms/TV_IMPLEMENTATION.md))
keeps the [remembered source](#remembered-source) rules above with these
additions. The KMP app, Android TV included, does not follow them.

The entry also stores an optional structured supplier name. It is stored only
on that device, without account synchronization. The server-authoritative TV
wrapper sends bounded supplier/language observations with a ranking request;
the service uses them for that request and does not persist the device history.

The TV wrapper observes the server-selected delivery audio language when it is
known. Otherwise it retains the source's reported languages. A bilingual source
played in English therefore remembers English, rather than treating a later
Hindi-only source as the same language. Normalization and matching remain Rust
policy; the client does not infer a language from release labels.

An add-on that multiplexes suppliers may report a structured `provider_name`
(such as CineStream). Reuse prefers that supplier within the remembered add-on
first, then the add-on, then the ranked same-language alternatives. The client
does not parse release labels or choose rows itself; the server returns eligible
reuse IDs, preserving hard filters. Discovery for that start follows
[PROVIDER-FIRST-001](provider-first-discovery.md).

### Cross-title reuse (tv-web, owner clarification 2026-11-08)

Proposed, opt-in; off by default; tv-web only. tv-web's Settings › Playback
adds **Use source choice across shows**, described as **Try this profile’s
manually chosen source for other titles on this device.** The KMP app's
Settings › Playback has no such row ([ACCT-SPLIT-001](account-and-profile-settings.md)
draws a row only where the platform implements it). It is scoped to the device
and profile. tv-web's remembered-source reuse switch controls all reuse.

A title-specific memory takes precedence. Otherwise the enabled cross-title
choice is matched by the same server-owned supplier/add-on/language rules. A
successful manual pick while enabled updates that cross-title choice; an
automatic start or fallback never updates it. The first enable may adopt the
last successful manual choice. Disabling/re-enabling preserves an existing
cross-title choice; manual exceptions while disabled update only their titles.
No suitable same-language candidate opens the picker. Explicit Choose source
and long-hold actions always ask. Expiring source IDs/URLs are never persisted.

## Verified TV delivery — TV-PLAY-DELIVERY-001

**Proposed** for the shared TV client on browser TV, Vizio, Samsung Tizen,
LG webOS and Roku. The existing panel and setting are recorded at
[tv-web `9dd97c6`](https://github.com/viptv-org/tv-web/tree/9dd97c6ae5c64c0fc795748b5b3567bd2f72464f).

A short OK press on a source starts the selected row on release. Best Match,
Resume (including a remembered source), Next and an episode switch use the
same verified delivery decision for the selected source. Check the actual
container and video codec, profile and level, and the selected audio codec
and channel count against the receiver and its active audio route. A release
label, a direct delivery marker or a list of possible audio codecs alone
does not establish compatibility. When evidence is missing or inconclusive,
use the existing server inspection path before opening the stream.

Keep the verified compatible original where possible, or remux when only
the container needs to change. Prefer a verified compatible audio track that
honours the viewer's track or language choice. If audio is unverified or
unsupported, use compatible audio conversion and keep the video if it is
compatible. Use video conversion only when a compatible path requires it.
The saved **Prefer direct play** value, including a value saved by an older
build, only sets the initially focused row on supported devices.

On a TV with the existing **Play source** panel, a **700 ms** hold of OK on a
focused source opens that panel once. Moving focus to another row, leaving
the picker or losing input focus before the hold completes cancels it.
Releasing OK after a hold starts nothing. The remote Menu key or keyboard
Context Menu key opens the same panel where supported. The rows remain
**Direct play**, **Play with gateway**, **Cancel**. On supported non-Roku TVs,
**Prefer direct play** On focuses **Direct play** on open, and Off focuses
**Play with gateway**. Roku keeps its initial focus on the first row.
Up/Down and their repeats move one row at a time, stopping at the first and
last rows. Left/Right leave focus in place. OK or Enter activates the focused
action once on release. Ignore repeats of OK, Enter and Back.
Back, Escape or **Cancel** closes the panel and restores focus to the same
source row without starting playback.

**Direct play** requests the original for this explicit start and exact
source. Browser TV and Vizio can make this explicit original request directly.
Tizen, webOS and Roku try the original only through inspected delivery and can
require server correction for it to play. **Play with gateway** explicitly
uses server delivery, which can copy or remux compatible media. Roku uses
inspection for either choice and retains
[Fix missing sound](player-playback-controls.md#local-desktop-and-same-source-recovery--play-recovery-001).
If delivery fails, use the existing playback failure and recovery controls.
The explicit original request is scoped to the chosen source and current
playback attempt. Source memory retains only its existing source and language
intent. A new start through Resume, Next, Best Match or another episode or
source selection runs the verified decision again.

Use the existing Settings toggle and [source panel geometry](../../viptv-design-system/components.md#8-overlays).
The [panel](../../viptv-design-system/copy.md#dialogs) and
[setting](../../viptv-design-system/copy.md#settings) have their own copy.

## Ranking

Rows are normalized once at ingestion (next section); ranking reads only the
structured fields, never display labels.

### Hard filters (autoplay and grouping)

These rows are never an autoplay or fallback target and never join the
**Best matches** group. In the list they remain visible and sort after every
other row:

- Camera, telesync, telecine, screener and R5 releases.
- 3D releases.
- Debrid rows their provider marks as not cached: they open a "being prepared"
  clip or nothing, not the title. A row without a cache mark is not filtered.
- Torrents reporting fewer than 5 seeders. Torrents with an unknown seeder
  count are not filtered.
- Torrents, and 10-bit H.264, when the account has no playback gateway: the
  server then has nothing to fetch the one or convert the other. Only the
  server's ranking applies this; the app's own, for local mode and device-only
  accounts, does not.
- Decode class *unsupported* (device reports it cannot decode the video codec,
  profile or resolution). Shipped for the codec; a resolution above the
  device's maximum ranks as *risky*, and the profile is not reported.

### Order (each key breaks ties of the previous one)

This is the shipped order.

1. **Can be followed** (below): a release known to have neither audio nor
   subtitles the profile understands ranks after every other one that passes the
   hard filters.
2. **Decode class:** supported, unknown, risky. *Risky* is a Dolby Vision
   release without an HDR10/SDR base layer on a device without a Dolby Vision
   decoder, 10-bit H.264 (Hi10P), or a codec the device decodes only in software
   at this resolution. A codec with no hardware decoder at all is risky at every
   known resolution (proposed,
   [app#1815](https://github.com/viptv-org/app/issues/1815)).
3. **Language tier** (below).
4. **Quality cap class:** within cap, unknown height, over cap. With no profile
   cap the device's maximum decodable height is the cap.
5. **Series memory:** for an episode, a row from the same add-on binge group as
   the last successfully started episode of this series on this profile ranks
   first within its tier (see [Series memory](#series-memory)).
6. **Resolution:** highest first within the cap; over the cap, the closest to it
   first.
7. **HDR/Dolby Vision preference:** applies only if the profile changed it from
   **No preference**. *Prefer* ranks HDR10, HDR10+, HLG and decodable Dolby
   Vision first; *Avoid* ranks SDR first.
8. **Delivery:** a row over the bitrate the device reports it can take ranks
   after the others (only tv-web reports one). Then, for a device that reports
   its codecs, the way the row is expected to reach the player: direct, proxied,
   remuxed, audio transcode, then video transcode or torrent. Then direct
   HTTP(S) (including debrid) before torrents.
9. **Provider affinity:** rows from the provider, add-on or debrid service, of
   the last start on this profile that reached a presented frame rank first
   within their tier (see [Provider affinity](#provider-affinity)).
10. **Release type:** WEB-DL and BluRay encodes; WEBRip; unknown; BluRay remux;
    HDTV, DVD and other rips. Remux sits below because its size makes starts
    slow; it is not filtered.
11. **Seeders:** among torrents, more first; an unknown count last.
12. Provider order, then arrival order (stable).

Delivery sits above affinity and release type because it decides whether and how
fast a row starts: a row the device plays directly needs no peers and no
conversion, and a familiar add-on or a better release type is not worth a slower
or failed start. It sits below language, quality, series memory, resolution and
HDR, so it only decides between rows that already give the viewer the same
picture and sound (core `577d20d` and `023313a`).

Owner decision 2026-11-06 ([design#142](https://github.com/viptv-org/design/issues/142))
puts affinity after the quality, audio and HDR keys and before release type.

### Language tiers

The profile has one **Preferred audio** setting for every title type:
**Original language** or a specific language *L*. When the title's [original
language](#original-language) is unknown, **Original language** behaves as no
language preference.

For requested language *L* (or the original language *O*):

| Tier | Release evidence |
|---|---|
| 1 | Audio languages explicitly include it. |
| 2 | Dual or multi audio whose listed languages do not include it, or list none (one track is usually the original). For a language other than *O*, also a **Dubbed** flag with no listed language. |
| 3 | No language evidence at all. When the requested language is *O* (chosen as **Original language** or named explicitly) this ties with tier 1, because most unmarked releases carry original audio. |
| 4 | Explicit languages without dual/multi audio that exclude it; for a requested *O*, also a **Dubbed** flag without dual/multi audio. Dual/multi audio always takes precedence over **Dubbed**, because PTT (and therefore Torrentio) marks every dual-audio release dubbed. |

Absence of a marker is never read as a specific language on its own; it is
original-language evidence only through the tier 3 rule. Some add-ons hide
English when it is the only language, and Torrentio removes Japanese from
anime language lines, which is why dual/multi audio never falls to tier 4.
Subtitle languages are never audio evidence.

### Original language

The title's original language comes from its own metadata. The first of these
that gives a language decides, and an episode uses its series' language:

1. An explicit original-language field, such as TMDB `original_language`.
2. The spoken languages, when the metadata lists exactly one.
3. The country, when one language dominates its film and television and any
   spoken languages listed include that language. Several countries count only
   when they all lead to the same language.

| Country | Language |
|---|---|
| Japan | Japanese |
| South Korea | Korean |
| China | Chinese |
| United States, United Kingdom, Australia | English |
| Mexico, Argentina | Spanish |
| Brazil | Portuguese |
| Russia | Russian |
| Turkey | Turkish |
| Poland | Polish |
| Thailand | Thai |

Otherwise it is unknown: a co-production between countries with different
languages, and any country not listed. The title's script, its catalog id and
the add-on's name are never evidence.

### Can be followed

A release fails this key only when both parts are known:

- **Subtitles:** its name or source lists every subtitle language it has, and
  none is understood.
- **Audio:** its listed languages are not understood, or it lists none and the
  original language is not understood. With no known original, unlisted audio
  counts as not understood, as in tier 3. Dual audio, multi audio and a dub
  without a language are unknown, so the release passes.

*Understood* is the **Subtitle language**, or the **Audio language** when that is
unset, or English when both are. The **Audio language** is understood too, except
with **Subtitles** set to `Always`, where the viewer reads along with it. With
`Never` the key does nothing.

An unnamed subtitle language is unknown, never missing: a plain release stays
above one marked with Chinese subtitles only. The key sits above series memory
and the remembered source skips failing rows, so a release picked once cannot
keep winning. A failing row stays in the list under **All sources** and can be
picked by hand. It joins **Best matches** only when no other row passes the hard
filters, starts by itself only after every other row, and never counts as meeting
the preferences.

After the source opens, the player selects the audio track in the preferred
language when the file has one (existing behaviour). If the file's actual
tracks contain no track in the requested language, show the notice
`This source has no [language] audio.` with **Next source** during a Best match
session, or with no action otherwise; playback continues
([app#411](https://github.com/viptv-org/app/issues/411)).

## Source groups: Best matches and All sources

Applies to every source-selection mode (Best match and Always ask) and every
surface (TV, phone, tablet, desktop, web).

Rationale: the ranking above already decides which sources the viewer would
most likely pick. Showing its top rows as a named group lets a viewer on
**Always ask**, or one who stopped an automatic start, choose from a short
trusted set without reading the whole list. Ranking while rows arrive, rather
than reshuffling everything when the last provider answers, keeps the list from
jumping under the viewer at the moment they are likely to act. Owner request
2026-10-26 ([design#20](https://github.com/viptv-org/design/issues/20)).

### Membership

Group membership is computed over every row of this discovery, before the
provider and quality filters. The shared ranking (backend and its `core` copy)
supplies it with the ranked rows: the Best match recommendation
(`best_match_id`) and the ids of the Best matches rows. Clients render what it
supplies and never infer membership or the marker from visible position
(consistent with [SRC-TORRENT-NATIVE-001](torrent-native-android.md) and the
[Roku KMP remote notes](../../docs/platforms/ROKU_KMP_REMOTE.md#source-best-match-presentation)).
The wire shape belongs to the implementation.

1. **Best matches:** the top-ranked rows that pass every
   [hard filter](#hard-filters-autoplay-and-grouping), at most **5**, in
   ranking order. Its first row carries the existing **Best match** marker
   (accent eyebrow).
2. **All sources:** every other row, in ranking order. Rows that pass the hard
   filters but rank below the fifth come first; hard-filtered rows come last,
   as the ranking already places them.

The provider and quality filters then hide rows in both groups without
changing membership. A row's group and the Best match marker therefore do not
depend on the filter: with a filter that hides the first Best matches row, no
visible row carries the marker. Fewer than five rows passing the hard filters
gives a shorter Best matches group; none gives an empty one.

After an exhausted Best match fallback, rows marked `Didn’t start`
keep their ranked positions and groups so the viewer sees what was tried; the
marker does not move.

### Headers

- A header labels each group: `Best matches` above the first group, `All
  sources` above the second (copy in `viptv-design-system/copy.md`).
- A header shows only while its group has at least one visible row. When
  Best matches has no visible row (empty, or every member filtered out) both
  headers hide and the list looks like a single ranked list. When All sources
  has no visible row only the Best matches header shows.
- Headers are part of the scrolling list, not sticky. They are uppercase group
  labels like the desktop settings Section nav, in the list's text column. Type
  size, colour, height and spacing come from the implementation; the canvas does
  not pin them (open items). Headers never change source row height
  (SRC-OVERFLOW-001).
- Headers are not focusable on TV or by keyboard and are not activatable by
  touch or pointer. Up/Down moves directly from the last visible Best matches
  row to the first visible All sources row and back. When focus moves to the
  first visible row of a group, the list scrolls so that group's header is
  visible too; at the top of the list the Best matches header is visible.
  Held Up/Down repeats exactly as in the list today, one row per repeat,
  skipping headers; a re-rank during a held press keeps focus on the same
  source (Progressive ranking, step 4) and the next repeat moves from there.
- Accessibility: each header is exposed as a heading (Android semantics
  `heading()`, web heading role), so screen reader heading navigation lands on
  it. Header changes are not announced on their
  own; the existing polite discovery status announcements are unchanged.

### Progressive ranking

1. Rows are ranked and grouped as they arrive. Every provider response is
   merged into the ranked list at the rows' ranked positions in one update; the
   list is never shown in arrival order and never reshuffled as a whole when
   discovery finishes.
2. An arrival can move rows between groups: a better row entering Best matches
   pushes its fifth row to the top of All sources. Rows can also move within a
   group.
3. **Initial placement:** until the viewer navigates in the list (any D-pad or
   arrow press, touch/wheel/keyboard scroll, or a filter change), focus on TV
   and keyboard surfaces stays on the first visible row, and phone, tablet and
   pointer lists stay scrolled to the top. A better row arriving there takes
   the first position, the marker and the initial focus. This is initial focus
   placement, so it does not stop the automatic start. If the picker opened with
   a selected row (the source currently playing or last chosen), initial focus
   goes to that row instead, as today, and stays on it while better rows
   arrive.
4. **After the viewer navigates (TV, desktop/web keyboard):** focus stays on
   the same source, identified by its stable row identity, never by index,
   while rows are inserted or moved around it and even when it changes group.
   tv-web instead retains the shown row order for that discovery and appends
   new identities below existing rows, updating facts in place. An explicit
   quality filter may replace its result set; later arrivals append again. An
   open filter menu retains its option identities and order until closed,
   including while providers finish discovery. tv-web resolves the focused
   identity in the currently filtered visible list. The list scrolls so the focused row keeps its on-screen position where the
   list length allows; otherwise the minimal scroll keeps it fully visible.
5. **After the viewer scrolls (phone, tablet, pointer):** the scroll anchor is
   kept: the first fully visible row (the anchor) keeps its on-screen position
   while rows are inserted or moved above or below it, including when the
   anchor itself moves in rank. A touch in progress (drag or fling) is never
   interrupted.
6. **Selected row:** a row with Source details open and the selected row from
   step 3 keep their identity across re-ranking.
   Activating a row (OK, tap, click, Enter) always acts on the source under the
   press at that moment.
7. Row moves may use the platform's standard list item placement animation;
   with reduced motion they are instant. Moves never change row height.
8. The provider ceiling, filters, discovery status and empty states are
   unchanged. When the ranking request itself fails, rows stay in the order
   already shown, without headers or marker, late arrivals append in arrival
   order, and nothing starts automatically for this discovery (the picker
   behaves as on Always ask).

## Normalized source facts

The shared engine (backend and its `core` copy) derives these fields from the
add-on's declared fields first and the release name second (`filename`, then
title lines), using PTT-equivalent rules (research note, section 3), with
fixture tests drawn from real add-on responses:

| Field | Values |
|---|---|
| `release_type` | `web_dl`, `webrip`, `bluray`, `remux`, `hdtv`, `dvd`, `other_rip`, `cam`, `unknown` |
| `three_d` | boolean |
| `dynamic_range` | list of `dv`, `hdr10_plus`, `hdr10`, `hdr`, `hlg`; empty means unknown, not SDR |
| `dv_base_layer` | `hdr10`, `sdr`, `none`, `unknown` |
| `audio_languages` | BCP-47 tags (existing field), audio evidence only |
| `audio_flags` | any of `dual`, `multi`, `dubbed` |
| `subtitle_languages` | BCP-47 tags when the release names every subtitle language it has; empty means unknown |
| `seeders` | integer or absent |
| `delivery` | `direct` or `torrent` (from the stream's transport, not text) |
| `binge_group` | the add-on's `behaviorHints.bingeGroup`, add-on scoped |

Rules: `Dual Audio`, `Dual`, `Multi`, `Multi Audio`, `Tri Audio`, `Dubbed`,
`Dub`, `Dubs`, `Dublado` and Torrentio's `Dubbed`/`Dual Audio`/`Multi Audio`
markers set flags; `Multi Subs`, `VOSTFR`, `Subbed` and hardsub markers are
subtitle evidence only. `简`, `繁`, `中字`, `CHS`, `CHT`, `BIG5`, bracketed `GB`
and `Baha` name Chinese subtitles, `VOSTFR` and `SUBFRENCH` French, and a language
beside a subtitle word (`KORSUB`, `ESubs`, `SUB ITA`) that language. `Multi Subs`,
a bare `双语`, a flag line and a name that also mentions another spoken language
leave `subtitle_languages` empty. Flag emoji map to languages as today. Seeders come from
a declared field or Torrentio's `👤 N` marker.

Source rows show the add-on's own text and the fixed tag set
(SRC-ROW-TEXT-001): the quality badge, the provider, the add-on's lines as
returned and a chip per confident tag — `Dubbed`, `Multi audio`, `HDR`,
`Dolby Vision`, `Remux`, `3D`, `CAM` — plus the add-on's own size. Release
type, codec, tracker, release group, language and season-pack labels are not
displayed, because they were read from the same text the row already shows.
The two-line description window (SRC-OVERFLOW-001) is unchanged. Ranking
still reads the normalized facts above, including the languages the row no
longer prints.

## Device capability

Shipped in the app ([core#32](https://github.com/viptv-org/core/issues/32)) on
Android, desktop, iOS and web: the client sends its capabilities with every
ranking request and the server never guesses them. Android derives them from
`MediaCodecList` and Media3 decoder queries plus the display's HDR types: per
codec (AVC, HEVC Main/Main10, AV1, VP9) maximum hardware-decodable height, or
that it only has a software decoder (proposed,
[app#1815](https://github.com/viptv-org/app/issues/1815)),
Dolby Vision decoder presence, display HDR types, and audio decode/passthrough
for AC-3, E-AC-3, TrueHD and DTS. Each answer is *supported*, *unsupported* or
*unknown*. Platforms without a reliable query report *unknown*. Emulators report
what their decoders report; emulator results are not device evidence.

## Fallback

Shipped in app `805b7c0f` ([app#411](https://github.com/viptv-org/app/issues/411)).
Only after an automatic start — a Best match start, the remembered source, the
prepared handoff or the successor start — never after a manual row activation;
every start failure shows the existing failure screen.

1. A start failure is: a player error before the first frame, the
   undecodable state (clock advances with no frame), a
   [stand-in clip](stand-in-clip.md) served instead of the title, or no first
   frame within the startup deadline (20 s for direct sources; for torrents, the
   native torrent runtime's own startup errors and deadlines). A slow or busy
   device is not a start failure: its own page shows and nothing else starts
   (proposed, [PLAY-LONG-WAIT-001](long-wait.md)).
2. On a start failure the player shows
   `[reason]. Trying the next best source…` with the next target's facts and a
   **Stop** button, for 2 s, then opens the next ranked row that survives hard
   filters and has not failed in this session. **Stop** shows the existing
   failure screen.
3. At most three attempts per session, counting the first. After the third
   failure, return to the picker with the banner
   `3 sources couldn’t start on this device. Choose a source.` and the label
   `Didn’t start` on each failed row. Focus goes to the first row that has not
   failed.
4. A Dolby Vision decode failure demotes every other risky Dolby Vision row for
   the rest of the session.
5. Mid-playback stalls never switch sources; the existing buffering and failure
   behaviour applies.

The existing failure screen keeps its **Try [next source]**, **Choose another
source** and **Back** actions for manual sessions and after **Stop**. Fallback
walks the ranked rows that survive hard filters, so it continues past the fifth
Best matches row into All sources.

## Settings

Playback preferences (profile scoped):

- **Default source:** Best match / Always ask. A manual pick also stores a
  [remembered source](#remembered-source) for that title on this device.
- **Preferred audio:** `Original language` or a language. Applies to every title
  type.
- **HDR and Dolby Vision:** No preference (default) / Prefer / Avoid.
- **Preferred quality:** Auto / 4K / 1080p / 720p. **Auto** means the device's
  own resolution: the client reports its display height snapped to
  2160/1440/1080/720/480 with every ranking request, and the cap is the lower of
  the profile choice and the device. The row shows `Auto (this device: 1080p)`
  when the height is known. A source closest to the device therefore ranks first
  and higher resolutions sort into the over-cap class.

No release-type setting: the order above is fixed.

## Timing summary

| Timer | Value |
|---|---|
| Grace window | 1.5 s after the first ranking reports a target that fully meets every preference, or when discovery ends if earlier; then the best full match so far starts (implemented) |
| Start cap | 5 s after the first eligible row arrives, or when discovery ends, whichever comes first; the best eligible row starts (implemented) |
| Early instant start | 1.5 s after the first eligible row arrives, when no full match has been reported; the highest instant Best matches row not above the Preferred quality starts (implemented) |
| Details preview seed | Play from Details reuses the preview's rows and start clocks; a settled preview starts at once without a second discovery (implemented) |
| Provider ceiling | 60 s; discovery ends there, the picker keeps the rows that arrived and nothing starts |
| Direct-source startup deadline | 20 s to first frame |
| Fallback notice | 2 s |
| Attempts | 3 per session |

The Best matches group size (at most 5 rows) is fixed the same way. Changing a
value needs a behaviour review. The first four timers govern the automatic
start; the last three belong to [fallback](#fallback); the last-three-minutes
preparation has its own timers in
[PLAY-NEXT-AUTOPLAY-001](next-episode-autoplay.md#preparation).

## Acceptance scenarios

1. Best match, **Preferred quality** 1080p: a direct provider returns a 4K
   WEB-DL and a 1080p WEB-DL. The 1080p row is the best match and carries the
   marker; it starts at the end of its 1.5 s grace window, and the 4K row is
   listed under `All sources`.
2. A second provider is still running when the first answer already ranks a
   1080p direct WEB-DL first, with **No preference** for HDR and no audio
   languages reported: that row becomes the target and starts at the end of its
   1.5 s grace window unless a better full match arrives in it, and the picker
   never waits for the second provider.
3. The best match is a 1080p torrent with 40 seeders: it meets the quality and
   audio preferences but not delivery, so nothing starts while discovery runs;
   it starts 5 s after the first eligible row arrived, or when the last provider
   answers, whichever comes first.
4. **HDR and Dolby Vision** set to **Prefer**: the best match is a 1080p direct
   WEB-DL with no HDR, so nothing starts while discovery runs. When a 1080p
   HDR10 direct row ranks first, that row becomes the target and starts at the
   end of its 1.5 s grace window.
5. The viewer drags the list while discovery runs: nothing starts, neither when
   a fully matching row arrives nor when discovery ends. The picker stays with
   the rows, the headers and the marker.
6. Changing the provider or quality filter does not stop an automatic start.
7. Back during discovery closes the picker and nothing starts.
8. No ranking reports a best match that fully meets the preferences: the best
   match starts 5 s after the first eligible row arrived, or when the last
   provider answers, whichever comes first. With only camera releases there is
   no best match and nothing starts.
9. Original-language preference on an anime episode with original language
   Japanese: an unmarked release ranks first, then Torrentio's
   `Dual Audio / 🇬🇧`, then a `Dubbed` release that lists only English. With
   English preference: `Dual Audio / 🇬🇧` and the English `Dubbed` release
   (tier 1) rank above an unlisted `Dual Audio` (tier 2), which ranks above the
   unmarked release (tier 3).
10. A Torrentio release with no language line on an English-original movie with
    English preference ties tier 1; the same release on a Japanese-original
    anime with English preference is tier 3.
11. The first target fails to decode: the fallback notice appears,
    the second target starts. Three failures return to the picker with the
    banner and `Didn’t start` labels; focus is on the first unfailed row.
12. A manually activated row that fails shows the existing failure screen and
    never auto-advances.
13. Next episode of a series started from binge group G: a G row
    ranks first within its language tier and decode class, unless it is known
    to have neither audio nor subtitles the profile understands: with English
    audio and subtitles, a remembered `简日双语` release ranks below an unmarked
    one.
14. Always ask, no remembered source, and no successor: nothing starts on its
    own; the list is grouped exactly as in Best match mode and the first Best
    matches row carries the Best match marker.
15. A file whose actual audio has no track in the preferred language
    shows the no-audio notice; playback continues.
16. Groups, either mode: discovery returns seven rows passing the hard filters
    and two camera releases. The list shows the `Best matches` header, the top
    five in ranking order with the marker on the first, then the `All sources`
    header, the sixth and seventh rows, then the two camera rows.
17. Three rows pass the hard filters and nothing else arrives: only the
    `Best matches` header shows, above all three rows.
18. Only camera releases arrive: no header shows and the rows are listed in
    ranking order without a marker; in Best match mode nothing plays
    (scenario 8).
19. A provider filter hides all five Best matches rows: both headers hide and
    the filter's rows show as one ranked list without a marker. Clearing the
    filter restores both headers and the marker on the same row as before.
20. Progressive ranking, TV, viewer has not navigated, on Always ask or with no
    best match meeting every preference yet: provider A returns three rows at
    1 s and they appear ranked under `Best matches` with focus on the first.
    Provider B returns a better row at 2 s: it appears first and takes the
    marker and the focus. At no point are rows shown in arrival order, and
    nothing reorders when the last provider finishes. On Best match the same
    rows start playback at the end of the target's grace window (scenario 2),
    so the list is only seen until then.
21. Progressive ranking, TV, viewer navigated: focus is on the fifth Best
    matches row when two better rows arrive. Focus stays on that same source,
    now the second All sources row, at the same on-screen position; Down moves
    to the row ranked below it; Up moves to the first All sources row, and Up
    again crosses the `All sources` header to the last Best matches row
    without stopping on the header.
22. Progressive ranking, phone: the viewer has scrolled so a mid-list row is
    the first fully visible row when rows arrive above it. That row stays at
    the same screen offset; the new rows are only seen by scrolling up. A
    viewer who has not scrolled sees the new best row at the top.
23. Screen reader on any surface: heading navigation lands on `Best matches`
    and `All sources`, each announced as a heading; on TV the D-pad never
    focuses a header.
24. Desktop/web pointer: Source details is open for a row when a re-rank moves
    it to All sources; the open details stay on that source, and closing them
    returns focus to the same row in its new position.
25. A manual pick of the English row from add-on A on episode 1 presents a
    frame, so the series is remembered as `addon:A` in English. Episode 2 plays
    with a fresh discovery that returns `addon:A` in English and `addon:B` in
    Japanese: `addon:A` starts with no picker. A later discovery returns
    only Japanese rows: the picker opens and nothing plays.
26. Remembered source on **Always ask**: Play from Home, Details, Continue
    Watching or the Calendar starts the remembered row with no picker. Next on
    the successor start does the same. **Choose source** still opens the picker.
27. Three failures of the remembered row walk the fresh rows and end on the
    picker with the `Didn’t start` labels; the stored choice is unchanged, and
    so it is after a single failed start.
28. Another profile, and an unrelated title, find no entry: the picker opens
    and nothing starts on its own.
29. Grace window, better row inside it: a 1080p direct WEB-DL fully meets every
    preference at 1 s and the picker waits. At 2 s a 1080p HDR10 direct WEB-DL
    arrives that also fully meets every preference and ranks above it under
    **Prefer**; that row starts at 2.5 s. Without it the first row starts at
    2.5 s.
30. Grace window, better row after it closes: playback is already on the row
    that started when a better full match arrives at 3 s. Playback is not
    interrupted and the late row only re-ranks the list.
31. Start cap: rows pass the hard filters but none fully meets every
    preference. The first eligible row arrives at 1 s and the last provider
    answers at 40 s; the best eligible row starts at 6 s and the picker never
    waits for that provider.
32. Provider affinity: two 1080p direct WEB-DLs tie on every key above it, one
    from the add-on of the last start that reached a presented frame and one from
    a second add-on. The affinity row comes first and carries the marker. A
    1080p BluRay remux from that provider, delivered the same way, also ranks
    above the second add-on's WEB-DL, because affinity outranks release type. A 1080p torrent from that provider
    ranks below the second add-on's direct WEB-DL, because delivery outranks
    affinity, and for an episode a row from the series-memory add-on still ranks
    above all of them.
33. Provider affinity is written by an automatic start that presents a frame
    and not by one that fails, is cancelled or never decodes: after the failure
    the stored provider is the one that last played.
34. Early instant start: a 1080p profile on **Best match**. At 0.5 s an instant
    1080p row arrives that does not fully meet every preference, and one
    provider is still answering at 40 s. The instant row starts 1.5 s later, at
    2 s. On a 4K profile the same row starts at 2 s too, ahead of an instant
    480p row. On a 720p profile it is above the Preferred quality: nothing
    starts early and the best match starts at the 5 s start cap or when
    discovery ends, whichever comes first.
35. Opening screen on TV (app TV layout and tv-web): from Play until the first
    frame, **Press Back to cancel** shows under the stage's status line. One
    Back press closes the player and nothing starts. At the first frame the
    line leaves with the
    opening screen and never returns through later buffering.
36. Opening screen on phone, desktop and web: the visible back control sits at
    the top start and no **Press Back to cancel** line shows at any stage.
37. Details preview seed: while Details is open, the preview ranks rows and the
    first eligible row starts the 5 s clock. Pressing Play before the cap lets
    discovery continue, and the best eligible row starts at the cap counted
    from the preview's first eligible row. Once the preview has settled, Play
    starts the best row at once without a second discovery. On **Always ask**
    the picker opens with the preview's rows and nothing starts.
38. Hard filters: a debrid row marked as not cached, and on an account without a
    playback gateway every torrent, are listed under `All sources` after every
    other row and never start by themselves. When nothing else arrives, no header
    shows and nothing starts (scenario 18).
39. Series memory across restarts: episode 1 plays from binge group G and the app
    is closed and opened again. For episode 2 a G row ranks first within its
    language tier and quality cap class. Episode 2 then plays from a source
    without a binge group: for episode 3 no row gets this advantage. After
    signing out and in again, or on another profile, there is no entry either.

### Verified TV delivery acceptance

- **TV-PLAY-DELIVERY-01:** With **Prefer direct play** Off, On, and a pre-upgrade
  saved On value, try a short source press, Best Match, exact and remembered
  Resume, Next and an episode switch with incomplete selected-track evidence.
  Each inspects delivery before opening. A direct marker alone never opens the
  original.
- **TV-PLAY-DELIVERY-02:** With either preference value, keep the original
  where the delivery path can verify compatibility. A container mismatch
  alone allows a remux. Unsafe
  or unknown selected audio uses compatible audio conversion while preserving
  compatible video.
- **TV-PLAY-DELIVERY-03:** Hold OK for 700 ms on a non-first source. The panel
  opens once and release starts nothing. On supported non-Roku TVs it opens on
  **Direct play** when On and **Play with gateway** when Off. Roku opens on the
  first row for either value. Back and **Cancel** each return to the originating
  row without any playback request. Reopening reapplies the initial focus.
- **TV-PLAY-DELIVERY-04:** Explicit **Direct play** requests the exact source
  once. Browser TV and Vizio can request the original. Tizen, webOS and Roku
  still inspect it and can use server correction. **Play with gateway** uses
  server delivery even with the preference On. After an explicit choice, try
  a different source or episode and return via Resume. Each new start inspects
  independently. A failed explicit start keeps the existing recovery actions,
  including Roku's **Fix missing sound** when applicable.

## Open items

- Boards for the fallback notice and the failed-row label on every surface. The
  app ships them; the canvas does not pin them, like the group headers, the
  tag chips (SRC-ROW-TEXT-001) and the Best match marker.
- Racing starts await the measurement in
  [app#955](https://github.com/viptv-org/app/issues/955).
- A prepared successor can hand off a source outside the remembered audio while
  the same next episode taken without a preparation opens the picker
  ([app#475](https://github.com/viptv-org/app/issues/475)).
- Whether the playback gateway can remux/convert an undecodable source instead
  of ranking it down (not investigated).
