# TV deep links

`src/tv-solid/remote/deep-link.ts` is the shared launch-parameter contract for
every TV host. Browser, webOS, Tizen and Vizio read `location.search`; Roku
passes launch parameters and live `roInput` parameters through
`roku/src/roku/deep-link-input.ts` to the same parser. `deep-link-route.ts`
opens Details for a resolved title, resets history to Home first so Back returns
to Home, and never starts playback unless Roku's mediaType requires it.

## Parameters

| Parameter | Meaning |
| --- | --- |
| `contentId` (case-insensitive, also `contentid`) | Roku content identifier, up to 255 URL-encoded ASCII characters |
| `mediaType` (case-insensitive, also `mediatype`) | `movie`, `episode`, `series` or `season` |
| `title` | Optional card title before metadata loads |
| `query` or `q` | Search text when no content link is present |

`contentId` may be a plain identity ID (`tt1234567`, `simkl:tv:10`,
`iptv:10:series:77`), a pipe-separated value (`myAwesomeShow|Season=1|Episode=1`
or `series=myAwesomeShow|Season=1|Episode=1`), or an episode identity with its
trailing `:season:episode` (`tt1234567:1:2`). Pipe keys are case-insensitive;
`Season` and `Episode` must be integers (`season >= 0`, `episode >= 1`).

## Behaviour

- `movie` opens the movie's Details and starts playback after it loads.
- `episode` and `series` open the matching series Details (selecting the
  requested season and episode when present) and start playback after it loads.
- `season` opens the series Details on that season and never auto-plays.
- A `query`/`q` link opens Search with that query.
- Missing or invalid parameters, unknown media types and malformed content IDs
  go to Home. A well-formed ID that the server does not resolve stays on Home
  with its error notice.
- A deep link received before sign-in or profile selection waits until the
  active profile is ready.

Roku's manifest sets `supports_input_launch: 1`, so `roInput` deep links are
accepted while the channel is running without an app relaunch.

## Roku Search feed and content metadata

Publishing VIPTV titles in Roku Search needs a separate partner track: the owner
must submit the channel's content feed and deep-link samples in the Roku
Developer Dashboard. The feed maps each title's PlayID to the `contentId` above
and carries the title, descriptions, poster/thumbnail art and `mediaType`,
including episode season/episode metadata. Roku Search itself only recognises
episode content IDs for episodic content. This needs a Roku partner account,
metadata submission and review; it is not implemented by the launch-parameter
or `roInput` code.
