# ACCT-SPLIT-001 — Account, profile and device settings

Status: **implemented**, not device-verified. The grouped shell, the Profile
page and every This device and Account row below exist on phone, tablet,
desktop, web and TV at the source revision cited next. Implemented is not
verified: no device evidence exists for these layouts (see [Unknowns](#unknowns)).

**Proposed** ([design#291](https://github.com/viptv-org/design/issues/291)): the
group order in [The five groups](#the-five-groups), with Account above This
device and About and Help in their own last group. The app at `62e0c949`
still draws Profile, Playback, This device (with About and Help), Account;
app#1456 and tv-web#206 implement the new order.

Proposed, not built: [Account & security](#account--security-acct-sec-001)
(`ACCT-SEC-001`) replaces the read-only identity page and the separate
**Password** row. Its backend routes are viptv-org/backend#464, #465 and #466,
its app work viptv-org/app#1450, #1451 and #1452.

Not built: the **Notifications** row has no page (app#243); the phone
**Watch on TV** page has no **Open the remote** action and no **Remote button**,
**Vibrate on press**, **Keep screen on**, **Change TV** or **Forget this TV**
rows yet, and the error and permission lifecycle plus the browser dialog are
app#489 and later, still proposed (`components.md` §11). A TV signs in from
another device's **Account › Add a device**, not the phone remote.

Source revisions: the KMP app's Settings at app `62e0c949`
(`features/settings/`, `state/ControllerAccountDevices.kt`,
`state/ControllerAccountDeletion.kt`, `state/ControllerAccountPassword.kt`,
`state/SettingsPage.kt`, `state/SettingsRoute.kt`). **Source integrations**
below specifies the unified IPTV/Xtream, M3U and VIPTV Sources page (superseding
the earlier standalone Xtream connections baseline); **VOD matches** and
**Playback gateways** describe **baseline** app behavior and cite their own
revisions.
Backend routes are cited from `server/src/routes.rs`,
`server/src/auth/middleware.rs`, `server/src/auth/actions.rs` and
`server/src/kids/` in viptv-org/backend. A paired device session carries its
account's role and has the same permissions as a password sign-in
(viptv-org/backend#388).

[Roles](#roles) is **proposed**
([design#287](https://github.com/viptv-org/design/issues/287)): backend#459 and
app#1440 implement it. Until they land, the baseline is backend `04bcbfc`, where
the Household PIN, device sign-outs and gateway writes answer
`403 owner_required` to a member account session.

Reference boards exist for the parts, not for the split: `M3Settings`,
`T3Settings`, `D3SetGeneral`, `W3Account`, `W3Recovery`, `M3Recovery`,
`D3Recovery`, `W3Parental`, `M3Parental`, `M3ProfileEdit`, `Tv3ProfileEdit`,
`Tv3SetAbout`, `Tv3SetParental`, `Tv3SignOut`, `SkSettings` and `SkSettingsOff`
in `viptv-design-system/reference/screens/`. Where a board and this contract
disagree, this contract wins for the group order and the row lists; the boards
win for geometry and type.

## Intent

Settings is one door with four rooms and a way out. A viewer changes the thing
they are looking at: the person watching (Profile), how it plays (Playback), the
household they signed in to (Account), or the machine in their hand (This
device). **About & Help** closes the list: it changes nothing, so it never sits
between the rows that do.

The groups keep four kinds of row apart. A flat list makes "Account" read as
"my profile", and a sidebar headed **Account** makes a per-profile preference
look account-wide. The labels answer "whose setting is this?" before a row
is opened.

## Who owns what

Every row below is one setting or one action, with its real owner. "Account",
"Profile" and "Server owner" are the terms in [CONTEXT.md](../../CONTEXT.md).
[Roles](#roles) states who may write each one.

| Setting or action | Owner | Routes |
|---|---|---|
| Display name, `@username`, role | Account | `GET /auth/me`; proposed `PATCH /auth/account` (backend#464) |
| Password | Account | `POST /auth/password` (current and new password) |
| Recovery code | Account | one code, issued at register and recover; `POST /auth/recovery-codes` replaces it; no UI yet |
| Two-factor authentication (authenticator app) | Account | proposed `/auth/totp*`, `/auth/login/totp` (backend#465) |
| Passkeys and passkey-only sign-in | Account | proposed `/auth/passkeys*`, `/auth/password-login` (backend#466) |
| Household PIN | Account | `GET /parent/status`, `POST /parent/unlock`, `PUT /parent/pin` |
| Add-ons (inventory) | Account | `GET /addons`; `POST /addons`, `PATCH/DELETE /addons/:id` |
| Add-on on/off for a profile | Profile | `GET/PUT /profiles/:id/addon-activation`, `GET/PUT /profiles/:id/integrations` |
| Source integrations (IPTV/Xtream accounts, M3U playlists and VIPTV Sources) | Account | `GET/POST/PATCH/DELETE /iptv/connections` (credentials, status/check, refresh, adult/XXX filter, live-default and Live TV category/lineup routes), `GET/PUT /profiles/:id/source-integrations`, `DELETE /profiles/:id/source-integrations/:connection` |
| VOD match overrides | Account | `GET/PUT /iptv/matches` |
| Playback gateways and their grants | The account that registered the gateway | `GET/POST /gateways`, `PATCH/PUT/DELETE /gateways/:id`, `GET/PUT /gateways/:id/grants`, `POST /gateways/:id/check` |
| Share a gateway with all server accounts | Server owner, on a gateway it registered | `share_with_all_accounts` on `POST /gateways`, `PATCH/PUT /gateways/:id` |
| Allow new accounts | Server owner | proposed `GET /auth/admin/settings`; `PATCH /auth/admin/settings {registration_enabled}` (backend#501) |
| Devices and sessions | Account | `GET /account/devices`, `GET /auth/sessions`; `DELETE /account/devices`, `DELETE /account/devices/:id`, `DELETE /auth/sessions`, `POST /auth/device/revoke`, `DELETE /devices/:id`; proposed: `PATCH /account/devices/:id` (rename) and signing out every session but the current one (backend#463) |
| Server administration: account directory, any account's devices, audit log | Server owner | `GET /auth/accounts`, `GET /admin/devices`, `DELETE /admin/devices/:id`, `GET /auth/events` |
| Add a device (pairing code approval) | Account | `POST /auth/device/lookup|approve|deny` for any session |
| Delete account | Account | `DELETE /auth/account` (username, password, household PIN) |
| Profile name and avatar | Profile | `PATCH /profiles/:id`, `DELETE /profiles/:id` |
| Kids flag and age limit | Profile | `GET/PUT /profiles/:id/kids` |
| Approved and blocked titles | Profile | `GET/POST /profiles/:id/approvals`, `GET /parent/search` |
| Profile lock (local builds) | Device + profile | local store only |
| Language: default audio and subtitles | Profile | `GET/PUT /profiles/:id/preferences` |
| Source selection, quality, HDR, subtitle mode, size, colour, edge, background and position | Profile | `GET/PUT /profiles/:id/preferences` |
| Linked services (Simkl — watch tracking/sync and "More like this" enrichment) | Profile | `GET/DELETE /profiles/:id/simkl`, `POST /profiles/:id/simkl/authorize` |
| Import from Stremio | Profile | `POST /profiles/:id/imports/stremio/preview|…/review|…/apply` |
| Autoplay next episode | Device | app-local; `PLAY-NEXT-AUTOPLAY-001` |
| Display (accent on every platform; text size, reduce motion, screen saver and fit on TV) | Device | device-local display store |
| App updates, diagnostics, licences | Device | app updates: the signed-in server's `/updates/android/update.json` and the APK it names |

### Roles

Proposed ([design#287](https://github.com/viptv-org/design/issues/287)).

- **Every account manages itself.** An account session, `owner` or `member`,
  password or paired, writes every row owned by **Account** above for its own
  `account_id`: the Household PIN, its own devices and sessions (one, or all of
  them), add-ons, source integrations, VOD matches, and the gateways it
  registers with their grants. No own-account write answers `owner_required`.
- **The server owner administers the server.** `role == "owner"` adds only the
  **Server owner** rows: the account directory, listing and revoking any
  account's devices, the audit log, the last-owner guard on
  `DELETE /auth/account` (`409 last_owner`, "Other accounts still need an
  owner. Have them delete their accounts first."), sharing its own gateway
  with all server accounts, and turning **Allow new accounts** on or off. A
  member calling one answers `403 owner_required`.
  The app has no page for the directory, cross-account devices or the audit
  log.
- **Only kids profiles are restricted.** Every non-kids profile watches,
  favourites, saves to My List and plays without limits. While the active
  profile is a kids profile and the household PIN has not unlocked the
  session, every own-account write above answers `403 parent_required`, and
  the matching capability below reads false. Reads stay open, and **Sign out**
  of this device is never gated.
- **Other accounts are invisible.** An identifier that belongs to another
  account (a device, session, add-on, connection or gateway the caller cannot
  use) answers `404` with that resource's not-found code, exactly as an
  identifier that does not exist. A write never reaches another account's
  rows.

`GET /auth/me` and `/bootstrap` report three booleans under `capabilities`:

| Capability | True when | Gates |
|---|---|---|
| `manage_account` | `role == "owner"` | Server administration, **Allow new accounts** and **Share with all server accounts** |
| `manage_own_account` | an `owner` or `member` account session whose active profile passes the parent check | Household PIN, device rename and sign-outs, **Register gateway** |
| `manage_integrations` | the same condition as `manage_own_account` | Add-ons, source integrations, VOD matches ([ACCOUNT-INTEGRATIONS-01](integration-permissions.md)) |

A server that omits `manage_own_account` or `manage_integrations` is older
than this rule: the client keeps that capability's writes for
`role == "owner" && manage_account` and shows a member the legacy read-only
note. It never infers member permission from a missing field, and an explicit
false wins over that fallback. Per-gateway writes also need the gateway's own
`can_manage`.

A settings page whose writes are gated (Household PIN, Devices & sessions,
Add-ons, Source integrations, VOD matches, Playback gateways) shows one message
at a time: a failed request shows its error alone, otherwise a session whose
capability is false reads the page's read-only note. Never both, and never the
same sentence twice. The note for a restricted kids profile is **"Unlock
parental controls or switch to an adult profile to change this."**; the legacy
note on an older server is the page's own owner line in
[copy.md](../../viptv-design-system/copy.md#settings).

There is **no sign-in email** anywhere: an account is a `username`, a display
`name`, a password or passkeys, and nothing sends mail. Account & security
shows the display name and `@username`, never an email row, and offers no
email or SMS code.

Simkl is profile-scoped and lives under **Profile › Linked services** for watch
tracking/sync and Simkl enrichment ("More like this"). Simkl is not a metadata
or catalog browsing provider. No account-wide link exists, so the Account group
has no **Linked services** row until one does.

## The five groups

The same five groups, in this order, on every platform: phone, tablet, desktop,
web, Android TV and tv-web. A row appears only where the platform implements
it, and a group with no rows on a platform is left out together with its label.

| # | Group | Rows |
|---|---|---|
| 1 | **Profile** | Profile · Switch profile (TV only) · Linked services · Parental controls · Import from Stremio |
| 2 | **Playback** | Playback · Subtitles & audio |
| 3 | **Account** | Account & security · Household PIN · Devices & sessions · Add a device · Add-ons · Source integrations · VOD matches · Playback gateways · Change server (not in the browser) · Sign out · Delete account |
| 4 | **This device** | Display · Downloads (where the platform has downloads) · Watch on TV (Android phone and tablet) · Notifications (only where implemented) |
| 5 | **About & Help** | About · Help |

- **About & Help** is always the last group, and **About** and **Help** are the
  last rows of Settings on every platform. Nothing is drawn below **Help**: no
  pinned row, no footer action.
- **Sign out** and **Delete account** are the last two rows of the Account group,
  in that order, on every platform where they exist, so they sit above This
  device and About & Help. They are never pinned to the bottom of a rail or
  list, and never moved below About & Help. On TV, where Delete account is
  absent, Sign out is the Account group's last row. **Change server** is the row
  above Sign out on every client except the browser app.
- Every platform shows **This device** with at least **Display**, so Settings
  always has five groups. No **This device** label is drawn over an empty group.

- **Profile** opens the page in [Profile](#profile): the current profile's name,
  avatar, kids flag, maturity limit, approved titles, lock, language, linked
  services and delete. The shell's profile card above the groups carries the
  switcher, so only TV needs a separate **Switch profile** entry (in its Settings list).
- **Parental controls** is the existing per-profile limits page (every profile's
  kids flag, age limit, approved and blocked titles). The household PIN that
  gates it is an account value and sits under Account. app#255 makes every one
  of those controls adjustable in the app.
- **Playback** and **Subtitles & audio** stay one page each, per profile, as
  `PLAY-NEXT-AUTOPLAY-001` and `PLAY-SUBTITLE-MODE-001` define them.
  [SUB-SETTINGS-001](player-playback-controls.md#subtitles--audio-settings--sub-settings-001)
  separates Language, Appearance with a live sample, and Synchronization on
  Subtitles & audio; timing preference storage follows that contract. **Autoplay
  next episode** keeps its note **"Plays the next episode after a 10-second
  countdown. Applies to this device."**
- The shared TV client's existing device toggle **Prefer direct play** sits on
  **Playback**. Its saved value sets initial hold-menu focus where supported.
  The [verified TV delivery contract](source-best-match.md#verified-tv-delivery--tv-play-delivery-001)
  defines automatic delivery and Roku's focus.
- **This device** holds what changes this machine only. **Display** exists on every
  platform (see [Display](#display)); off TV it holds only **Accent colour**;
  **Downloads** where the platform downloads (`DOWNLOADS-001`).
  **Notifications** appears only once it has a real page (app#243); until then no
  layout shows the row, because a row that opens "not available on this
  connection yet" is not a setting. The phone and tablet **Watch on TV** row
  (AND-038) ships at app `09fef5c7`
  ([app#512](https://github.com/viptv-org/app/pull/512)): it reads **Off** until
  a TV is paired, then the TV name, with **Use this phone as a Vizio TV remote**
  as its note, and it opens the **Watch on TV** page — the setup flow, or a
  status card once a TV is paired. `watchOnTvAvailable()` gates it to
  non-television Android UI modes, so Android TV, iOS, desktop and web show no
  row. The setup flow and remote surface ship per `components.md` §11.
- **Account** holds the household's own state, and it is visible to everyone
  signed in: signing out stays reachable from every device, a member's TV and
  phone included. See [Account](#account) for the rows a device session cannot
  use. **Add a device** is the only place a TV signs in, and only an account
  session can approve it: the TV shows a code, and a phone, computer or the web
  dashboard approves it.
- **About & Help** holds **About** (About VIPTV: version, updates, credits and
  [open-source licences](#open-source-licences)) and **Help**. About opens with the title **VIPTV** and the build's
  version line under it, `Version {version}` or `Development build` when the
  build has none ([AND-APP-UPDATE-001](app-updates.md#settings--about-viptv));
  both pages exist without a server and need no account.

Local mode (no server) keeps the same shell and order and lists only the pages
that do something on this device. A page that needs a server is absent rather
than disabled: on phone, tablet, desktop and web **Account & security**,
**Household PIN**, **Devices & sessions**, **Add a device**, **VOD matches**,
**Playback gateways**, **Delete account** and **Import from Stremio**; on TV
**VOD matches** and **Playback gateways**. Profile, Parental controls, Playback,
Subtitles & audio, Add-ons (device add-ons), Source integrations (device
playlists), **Sign out** (which reads **Change connection**), This device and
About & Help keep their rows. A group whose pages are all absent is left out
with its heading, and a link into an absent page is not drawn. A card or control
that cannot work is not drawn either: on TV the Add-ons page shows no pairing
card, so the list takes the width.

### Open-source licences

Proposed ([design#251](https://github.com/viptv-org/design/issues/251)). About has
one entry for every licence and notice, **Open-source licences**, on every
platform. It replaces the app's separate font, licence and third-party lists.

- **Contents:** one row per bundled work, reading `[name] — [licence]` with its
  source address under it. VIPTV itself is first, then the fonts and photography,
  then the native libraries in alphabetical order. A build lists what it bundles
  and nothing else:

| Build | Rows |
|---|---|
| Every build | VIPTV application (GNU GPL v2) · Onest and Bricolage Grotesque (SIL Open Font License 1.1) · Live sport photography (CC0) |
| Android and Android TV | Expat · FFmpeg audio decoders with the Media3 extension (GNU LGPL v2.1 or later, Apache License 2.0) · Fontconfig · FreeType · FriBidi · HarfBuzz · libass · libass-android · libunibreak |
| Desktop | mpv and FFmpeg with their version, and each library packaged beside them (libass, HarfBuzz, libplacebo, dav1d and the rest of that build's manifest) |

- **Full text:** activating a row opens the whole licence text, on TV too. The
  text ships inside the app, so it opens without a network or a server.
- **Phone, tablet, desktop, web:** the entry opens a list; a row opens a dialog
  titled with the work's name, with the text selectable and scrolling and
  **Close**.
- **TV:** the row opens a panel with the list, first row focused. OK opens the
  text in the same panel; Up and Down scroll it by most of a screen, held keys
  repeat. Back returns to the list with focus on the row that opened it, and Back
  again returns to **Open-source licences** in Settings.
- **Failure:** a text that cannot be read shows **The packaged notice could not be
  opened.** in its place; the other rows still open.

Acceptance: on each platform **Open-source licences** is the only licence entry
in About; every row opens its full text offline; a desktop build lists mpv; on TV
the last line of the GNU GPL can be reached with the D-pad and Back restores focus
to the row.

### Skip-time sources

About names the community databases that supply intro, recap and outro times,
where it already shows its other source credits. The credit is two lines of
tertiary body text, under the last About row on every platform:

- **Phone, tablet, desktop, web:** **"Skip times from AniSkip, Anime Skip and
  TheIntroDB."** Each project name opens its site: AniSkip
  (`https://aniskip.com`), Anime Skip (`https://anime-skip.com`) and
  TheIntroDB (`https://theintrodb.org`). Under it, **"AniSkip data is available
  under the ODbL 1.0."**, with **ODbL 1.0** opening
  `https://opendatacommons.org/licenses/odbl/1-0/`. Linked names stay on the
  line's baseline and are underlined in **text-secondary**.
- **TV:** both lines are plain tertiary text at the TV meta size, scaling with
  the TV text size; no name opens anything. The last About row keeps focus, and
  the lines stay reachable with D-pad scrolling.
- Both lines wrap without ellipsis, clipping or overlap at every layout and
  text size. A platform that cannot open a browser leaves the lines as they are.

Acceptance: on phone, tablet, desktop, web and TV, Settings › About shows both
lines in full at default and large text; each project name and **ODbL 1.0**
opens its address where links are available; TV has no clickable link; nothing
is cut off or overlapped.

## Settings shell per platform

### Phone (390 × 844)

`M3Settings` geometry, unchanged: header 102 high over a 0.78 ground with a 48
row inside it (44 back button, 17/700 centred title), content padding 110 / 16 /
120, groups 18 apart, group card radius 14 on a 0.06 white fill with rows
8 / 16 padded and a hairline between them, row label 15/600, note 13/500 in
`text-secondary`, value 14/400 in `text-secondary`, chevron in `text-tertiary`,
44 minimum target.

- The profile card stays at the top, above the first group: 56 avatar, name
  18/700, **Switch profile** 14/500, chevron.
- **Group label:** 11/700, +0.08em, uppercase, `text.tertiary`, 8 above its card
  and 2 below the previous card. No board draws group labels on phone; the type
  role is the eyebrow from `tokens.json` and the spacing follows the 18 group
  gap it sits inside.
- Sub-pages replace the list (pushed page with a 48 back row), never a dialog,
  except the dialogs named in [Inputs](#inputs).
- **Sign out** and **Delete account** close the Account card in danger text;
  Sign out opens the existing confirmation. The This device and About & Help
  cards follow below them.

### Tablet (1194 × 834)

`T3Settings` two-pane: 360 rail with 40 / 16 padding, rows 10 / 12 padded at
radius 14 with a 44 avatar in the profile card, section rows
8 / 16 at radius 12, 15/600 labels, the current row on a 0.10 white fill; detail
pane from x 360 with 40 padding, page title 26/700, group card radius 16 on a
0.05 white fill with 6 padding and 8 / 16 rows, note 13/500, value 14/400, toggle
45 × 26.

- Rail group labels: 11/700 uppercase, `text.tertiary`, 12/16 padding, 12 above
  the group's first row and 16 below its last.
- The rail keeps the profile card above the groups and the groups scroll under
  it; the detail pane scrolls on its own.

### Desktop app (1440 × 900)

`D3SetGeneral` two-pane: 260 rail with 28 / 16 padding, rows 8 / 12 at radius 8,
14/600 labels, the current row on a 0.10 white fill; content from x 260 with
28 / 48 padding, page title 24/700, group cards radius 12 on a 0.05 white fill
with 4 padding and 8 / 16 rows at radius 12, label 15/600, note 13/500, value
14/400, toggle 45 × 26, inline action 32 high at radius 10 with a 0.14 inset
ring.

- Rail group labels: 12/700, +0.06em, uppercase, `text.tertiary`, 8/12 padding.
- The desktop app is pointer-only (`DESK-PLAYBACK-2026-10-03`): no keyboard
  focus ring, no Tab order, no arrow navigation. Group labels are headings for
  assistive technology and nothing more.

### Web (1280 × 800, 1440 × 900)

`W3Account`: `main` on a 100 / 57 / 40 grid with 48 gap and columns
`240px minmax(0, 760px)`; nav title 26/700 with 0 / 12 / 14 padding; nav rows
min-height 40, 8 / 16 padded at radius 8, 14/600, current row on a 0.10 white
fill; content page title 24/700, lead line 14/400 `text-secondary`, group card on
a 0.05 white fill with 14 / 16 rows, an icon tile 40 at radius 10 on a 0.08
white fill, label 15/600, note 13/500, inline action 32 high at radius 10 with a
0.14 inset ring and 13/700, destructive action 240 × 40 at radius 12 on a
`rgba(229,72,77,0.14)` fill in `#FF8A80`.

- Nav group labels: 12/700 uppercase, `text.tertiary`, 12/16 padding.
- A window narrower than 640 uses the phone layout instead.

### TV (1920 × 1080)

`Tv3SetAbout` / `Tv3SignOut` geometry, unchanged: 560 sidebar on `surface-1`
with the **Settings** title at 96 / 96 (44/700), rows 440 × 72 at x 72 from
y 196, 24 side padding, radius 12, icon 28 and 18 gap, 26/500 label and 26/700
when current; content column at x 640, 1184 wide, page title 40/700, rows
1184 × 96 at radius 14 with 28 side padding, label 26/600, note 20/500, value
24/500, 8 gap between rows; a destructive row is 80 high with `#FF8A80` text.

- The rail gains **Profile** and its **Profiles** entry is renamed **Switch
  profile**, so the page and the switcher are not confusable. **Profile** opens
  the page in [Profile](#profile).
- Rail group labels sit in the expanded 520 labelled menu
  (`components.md` §7): 18/700, +0.08em, uppercase, `text.tertiary`,
  24 × scale above a group's first row and 8 × scale below its last. They are
  not focus stops.
- The rail scrolls as one list in the group order, so Down from the last
  Account row moves to Display and Down from Display to About. **About** and
  **Help** are the rail's last focus stops; Down on the last one does nothing.
- tv-web follows the same five groups in the same order on browser, webOS,
  Tizen and Roku hosts: **Sign out** is the Account group's last rail row in
  place of a row pinned to the rail's bottom, and **About VIPTV** sits in About &
  Help, not under Account.
- `Tv3SetParental` keeps its title **Parental controls** and moves under Profile:
  it lists every profile's limits with the profile pills at the top. The
  household PIN's last row (**PIN to leave [name]'s profile**) opens the PIN
  dialog from there, so TV needs no separate Household PIN page.

## Display

Device-local, stored with the rest of the display record on this device; it
never syncs to the account or the profile.

- **Accent colour**, note **"Progress bars, marks and toggles"**, value the
  current name. Choices in order: **Silver** (default), **Amber**, **Coral**,
  **Mint**, **Periwinkle**, **Purple**, as `accent.options` in `tokens.json`.
- Phone, tablet, desktop and web: Settings › This device › **Display** opens a
  page titled **Display** with one preference group holding the **Accent
  colour** row (current name at its end) and a row of six round swatches, the
  current one ringed white (`components.md` accent swatches). Tap or click a
  swatch to choose it; keyboard focus moves along the swatches with Left and
  Right, and Enter or Space chooses.
- TV: Settings › Display keeps its rows; OK on **Accent colour** cycles to the
  next choice, wrapping from Purple to Silver.
- A choice repaints every accent surface in the same frame (toggles, progress,
  selected chips, marks); nothing waits on storage.
- A device that never chose a colour shows Silver. A stored choice is kept,
  except that a stored Amber reads as the old default and becomes Silver.
- Focus rings stay white on every platform, so the focus contrast is the
  same for every choice. The Live guide selection ring (TV rows and blocks,
  the phone chosen row) is the exception: it draws 2.5 in the accent, and
  every choice keeps at least 8.5:1 on `bg`.

## Profile

One page, the current profile, title **Profile** (phone, tablet, desktop, web)
and the same rows on TV. Every row edits the profile that is selected; the
profile switcher at the top of the shell changes which one.

| Row | Value | Note | Opens |
|---|---|---|---|
| Name | `[name]` | — | Text entry (dialog on TV and desktop, sheet on phone) |
| Avatar | — (thumbnail at left) | — | The avatar picker: worlds as chips, a grid page at a time (15 on phone, 18 on tablet, desktop and TV), Previous / Next, **"[N] avatars. Pick a world, then pick your character."**, N counted from the catalog. Input, fit and default: [SETUP-001](account-setup.md#avatar-picker) |
| Kids profile | On / Off | **"Limits titles, search and Live for this profile."** | A toggle. Turning it on asks for the household PIN when none is set for the session |
| Maturity limit | **All ratings** or the chosen rating | **"Titles above this rating are hidden for this profile"** | Choice list: `G` `PG` `PG-13` `R` `NC-17` for movies and `TV-Y` `TV-Y7` `TV-G` `TV-PG` `TV-14` `TV-MA` for series, as `Tv3SetParental` draws them |
| Approved titles | `[N]` | **"Only these titles show in the kids library"** | The approved-titles page (`/parent/search` plus the profile's approvals). Shown only while Kids profile is on |
| Profile lock | On / Off | **"Ask for a PIN before this profile opens"** | Local builds: set, change or remove a 4–8 digit local PIN. Server accounts: the row opens Parental controls, because the household PIN is what locks a kids profile |
| Language | **"[Audio language] · [Subtitle language]"**, or **"Original language"** when unset | **"Default audio and subtitles for this profile"** | Playback › Subtitles & audio, which owns the one editor for these values |
| Delete profile | — | Danger row | **Delete [name]?** · **"This permanently removes this profile's watch history, favorites and preferences."** · Cancel · Delete profile (danger) |

- **Kids flag, maturity limit and approved titles are the same values** the
  Parental controls page edits. Whichever page saves, both show the new value.
- **Delete profile** is absent when it is the account's only profile, and when
  the server reports the profile as primary (`canDelete` false).
- **Language** is a summary, not a second editor: it opens the page that already
  holds the preferred audio and subtitle languages, so the two can never
  disagree. Menus are English only; no row offers a menu language.
- After a successful save the page stays put and shows the new value. A failed
  save keeps the dialog open with the typed value and says why in it; its own
  button saves again. A failed **Kids profile** switch goes back and says why
  under its row, with **Retry** where it can help
  ([REFUSED-WRITE-001](../../viptv-design-system/components.md#9-feedback)).
  **Retry** repeats the change, it does not load the page again.
- Back from Profile returns to the row that opened it on every layout, and on TV
  the remote returns to the **Profile** rail row.

## Account

Title **Account**. Rows, in order, each its own page or dialog:

1. **Account & security** — the page in
   [Account & security](#account--security-acct-sec-001): display name,
   username, role, password, passkeys, passkey-only sign-in, two-factor
   authentication and the recovery code. Its note is the signed-in identity,
   **"[display name] · @[username]"**. There is no separate **Password** row.
2. **Household PIN** — set, change or remove the household PIN: **"Use a 4–8
   digit PIN to protect leaving kids profiles. Turn off kids mode on all profiles
   before removing the PIN."** Removing it is disabled while any profile has kids
   mode on, with **"Turn off kids restrictions on all profiles before removing
   the PIN."** Any account session with `manage_own_account` sets, changes or
   removes its own account's PIN.
3. **Devices & sessions** — the page in [Devices and sessions](#devices-and-sessions).
   Any account session with `manage_own_account` signs out its own devices.
4. **Add a device** — the page where a TV signs in, opened from a device that
   is signed in, paired or by password.
   **Add a device**, with
   **"Open VIPTV on the other device, choose Sign in, then enter the code it
   shows."** — or **"…then scan the code it shows."** where the platform offers
   scanning — then the 8-character code and **Continue**, **Sign in this
   device?** · **"Only continue if the code matches the one on that device."** ·
   **Sign in this device** / **Deny**, and **Device signed in** ("It can now pick
   its profile.") or **Denied** ("That device will not be signed in."). Both end
   on **Add another device**. Local mode has no server to approve a code, so
   **Add a device** is absent there rather than a page that explains it.
   This page, not a Settings row of its own, is how pairing is reached.
5. **Add-ons** — the existing inventory page. Add-ons belong to the account;
   any account session with `manage_integrations` installs, enables, disables
   or removes one. The switch
   on a row enables one for the current profile and the page says so. An add-on
   declaring `player`/`library` also carries its per-profile watch-activity
   status badge and consent details ([TRACK-CONSENT-001](tracking-addon-consent.md));
   its row body opens add-on details on phone, tablet, desktop and web, and the
   TV hold-OK panel carries the status and tracking action. A source's
   **Configure [add-on]** (`components.md` §6, SRC-ROW-MENU-001) opens this page
   on that add-on: its row is scrolled into view, focused and drawn with the
   row's focus fill plus a 2 dp accent ring, on phone, tablet, desktop, web and
   TV. The ring is the arrival marker and is gone once the page is left; the row
   is otherwise the ordinary inventory row, so the switch turns the add-on off in
   one action. Back leaves Settings for the screen the picker was opened over,
   as Back from any Settings entry does; the picker is not restored. A row whose
   manifest declares `behaviorHints.configurable` also carries **Reconfigure**,
   which changes that add-on's own settings: the server hands out a short-lived
   link (`POST /api/addons/:id/configure-link`, relative to the server origin,
   five minutes), and the app opens it in the browser on phone, tablet, desktop
   and web. The token stays on the server: the client only ever holds the
   ticketed path. **Reconfigure** follows `manage_integrations`, like every
   other add-on write. On TV, where OK on a row toggles the switch, holding OK opens
   the **Manage [Addon]** panel and **Reconfigure** there opens the same link as
   a QR code with its address, "This code expires in 5 minutes." and **New
   code** for a stale one; a request the server refuses shows "Couldn't get the
   configure link." with the server's own line, **Try again** and **Close**.
   A switch or removal that fails goes back and says why under the add-on's
   row, with **Retry** where it can help
   ([REFUSED-WRITE-001](../../viptv-design-system/components.md#9-feedback)).
6. **Source integrations** — the single place to manage the account's
   IPTV/Xtream accounts (multi-account, connection status/expiry/streams info,
   optional adult/XXX content filtering, sync/check, Live TV categories & lineup
   manager), M3U playlists and VIPTV Sources; see
   [Source integrations](#source-integrations). Any account session with
   `manage_integrations` adds, changes or removes its own connections.
7. **VOD matches** — provider titles and their metadata overrides; see
   [VOD matches](#vod-matches-baseline).
8. **Playback gateways** — the account's own gateways, gateways shared with it,
   and their access grants; see
   [Playback gateways](#playback-gateways-baseline).
9. **Change server** — the row above Sign out, not in the browser app. It opens
   the sign-in screen in the frame of the press and keeps this session until
   another server has signed the viewer in, so it asks nothing first
   ([CHANGE-SERVER-001](change-server.md)). It stays while the server can't be
   reached. In local mode the last row covers it.
10. **Sign out** — danger, last but one, with the existing confirmation. Title
    **Sign out of VIPTV on this phone?** on phone, **Sign out of VIPTV on this
    device?** on tablet, desktop and web, **Sign out of this TV?** on TV, with
    **"Your profiles and progress stay on your account."** · Cancel · Sign out
    (danger). In local mode the row reads **Change connection** and asks
    **Change connection?** with **"Your local library and progress stay on this
    device. You'll choose a server or local mode next."** (TV: **"Your local
    library and progress stay on this TV. You'll choose a server or local mode
    next."**) · Cancel · Change connection (danger). From a kids profile the
    sign-in screen then follows
    [KIDS-SIGN-IN-001](change-server.md#kids-profiles).
11. **Delete account** — danger, last, the page in
    [Delete account](#delete-account).

A paired session has the same rows as a password sign-in. The TV does not
implement **Household PIN** or **Delete account**, so those rows are absent
there; its **Account & security** page is read-only
([TV](#tv-account--security)); its **Devices & sessions** page renames and signs out other
devices but has no **Sign out of all devices**.

A member account session has the same Account rows and the same write actions
as the server owner's, except the server owner's **Allow new accounts** switch
on **Account & security**; [Roles](#roles) is the rule. The other owner-only
control on these pages is **Share with all server accounts** on Playback
gateways.

Account-level provider pages sit after **Add-ons** and before **Sign out**:
**Source integrations**, **VOD matches** and **Playback gateways**. There is no
separate **Xtream connections** row or page; Xtream accounts live inside
**Source integrations**. Gateway access grants are managed from the Playback
gateways page by the account that registered the gateway.

### Source integrations

**Account › Source integrations** is the single place to manage all account
source integrations: **IPTV/Xtream accounts**, **M3U playlists** and **VIPTV
Sources** (unifying the previous standalone Xtream connections baseline at
[app `c053998c727b66ef601a81da25a136eccc0b211f`](https://github.com/viptv-org/app/commit/c053998c727b66ef601a81da25a136eccc0b211f)).

- **IPTV/Xtream accounts (multi-account):** lists every Xtream account
  configured on this VIPTV account (up to the server limit of 64 connections).
  Each connection shows its name, **Enabled** or **Disabled**, provider account
  status/expiry and active/max streams info when available, sync state (**Sync
  queued**, **Syncing**, **Up to date**, **Sync failed**, **Sync cancelled** or
  **Not synced yet**), enabled content scopes (**Live TV**, **Movies**,
  **Series**, or **No content enabled**), and its optional adult/XXX content
  filtering state. A failed check or refresh also shows the provider's mapped
  error. **Default live playlist** appears when at least one enabled live
  connection exists, lists the enabled live connections, and marks the selected
  row **Default live**.
- **Adding, editing and checking IPTV/Xtream accounts:** an authorized session
  adds an account with **Connection name**, **Server URL**, **Username**,
  **Password**, **Available content** choices (**Connection enabled**, **Live
  TV**, **Movies**, **Series**) and optional adult/XXX content filtering. The
  primary action is **Add connection** and stays disabled until required values
  are valid. Saved server URL, username and password are never rendered again
  after save; saved credentials are never shown. Editing changes the name,
  content scopes and adult/XXX content filter only, with the note **"The server
  address and username stay as they are. Saved credentials are never shown."**
  **Replace password** asks only for **New password**. Each connection offers
  **Edit**, **Replace password**, **Sync now** / connection check, **Use as
  default live** when eligible, **Live TV categories & lineup** management, and
  **Remove**. Sync shows its returned state and any provider error; the page
  notice reads **"Sync requested. Refresh the list to check progress."** and a
  saved default notice reads **"Default live playlist saved."**
- **Live TV categories & lineup manager:** inside **Source integrations**, each
  enabled live connection lets the owner curate Live TV categories and channel
  lineup visibility/order without leaving Settings or maintaining a second
  configuration screen.
- **M3U playlists:** managed on the same page alongside IPTV/Xtream accounts —
  add, configure, refresh/check and remove M3U playlist connections, and manage
  their Live TV categories and default live eligibility through the same source
  list.
- **VIPTV Sources:** configured, toggled and removed from the same unified page
  rather than a separate screen.
- **List states and removal:** the list offers adding a connection, **Refresh
  list**, and a connection count. An empty IPTV list reads **"No Xtream
  connections yet. Add one to browse its catalogues."** A failed initial load
  reads **"Could not load connections."** with **Retry**; while no request has
  loaded the list it reads **"Connections are not loaded."** Remove opens
  **Remove [connection name]?** with **"This removes the connection and its
  saved credentials. Its catalogues and live channels stop showing. Viewing
  history is kept."** and **Remove** / **Cancel**. A connection whose
  credentials have not been migrated shows **"Operator migration required before
  this connection can be changed."** and disables Edit, Replace password, Sync
  now and Remove.
- **Permissions and errors:** any account session with `manage_integrations`
  changes its own integrations, paired sessions included. A restricted kids
  profile reads **"Unlock parental controls or switch to an adult profile to
  change this."** and has no write actions; a member on a server that omits
  `manage_integrations` reads **"Only the account owner can change
  connections."** A failed request shows its error instead of the read-only
  line, never both. A removal that fails brings the source back and says why on
  it, with **Retry** where it can help
  ([REFUSED-WRITE-001](../../viptv-design-system/components.md#9-feedback)).
  Server/provider errors use mapped copy, including **"The
  provider rejected this login. Check the username, password and
  subscription."**, **"This provider login is already in your account."**,
  **"This account has reached its limit of 64 connections."**, **"This server
  cannot store credentials, so connections cannot be changed here."**, and
  **"The provider could not be reached. Try again."**
- **Navigation and focus:** on TV, the page replaces the list in place. Enter
  opens a connection's action page; Up/Down move through the list and actions,
  Left returns to the rail, and Back returns focus to the **Source
  integrations** rail row. A read-only viewer moves through the same list and
  action page; pressing a write action does nothing (proposed). Forms and remove confirmation keep Cancel available
  and return focus to their opener. Touch layouts use a sheet; pointer layouts
  use a dialog for forms.

### VOD matches (baseline)

Source revision: [app `01a7fa3ae43d016df059bacf39b4bcefb01f6391`](https://github.com/viptv-org/app/commit/01a7fa3ae43d016df059bacf39b4bcefb01f6391).

**VOD matches** lists provider titles without a metadata match. The lead reads
**"Provider titles without a metadata match. Set the metadata ID a title should
resolve to."** Filters are **Provider** (default **All providers**), **Type**
(default **All types**, with **Movies** and **Series**) and **Search titles**.
Rows show the title, provider, type, optional year, **No metadata match** or
**Matched to [metadata ID]**, and **Match title** or **Edit match**. **Load more
titles** appears when another page is available.

Selecting a row opens **Match title** or **Edit match** with its title, type,
provider, the **Metadata ID** field, the hint **"For example tt0111161 or
tmdb:550."**, and **Save match** / **Cancel**. Saving updates that row in place
and leaves the page, row order, filters and scroll position intact. The save
button is disabled for a blank ID and while saving. Empty unfiltered results
read **"No unmatched titles."**; an empty filtered result reads **"No matching
titles. Change the filters or search."** A load failure shows its error and
**Retry**. A profile restriction reads **"VOD matches aren’t available for this
profile. Unlock parental controls or switch to an adult profile."**; an
unsupported server reads **"This server doesn’t support VOD matches. Update the
server and try again."** A missing provider title reads **"That title is no
longer in the provider catalog."**; an invalid metadata ID reads **"This title
cannot be matched to that metadata ID."** An unclassified failure reads
**"Could not load VOD matches. Try again."** or **"Could not save the match.
Try again."**

Any account session with `manage_integrations` saves its own matches. A save
rejected with `parent_required` reads **"Unlock parental controls or switch to
an adult profile to change this."**; on a server that omits
`manage_integrations`, a member's rejected save reads **"Only the account owner
can change matches."** A viewer known to be read-only reads whichever of these two
lines applies once, above the filters, while **Match title** and **Edit match**
are off (proposed). A profile restriction while loading reads **"VOD matches
aren’t available for this profile. Unlock parental controls or switch to an
adult profile."**

On phone, desktop and web, the match form is a dialog. On TV, provider, type and
search chips sit above the D-pad list. The search panel
uses the on-screen keyboard and debounces changes by 300 ms. Enter opens the
match form; its **Metadata ID** is entered with the on-screen keyboard. Escape
closes the form and restores focus to the row; when the list is empty, focus
starts on **Search**. Saving keeps the list and viewport in place. **Load more
titles** keeps focus while it loads, then focus moves to the first new title
(proposed). A read-only viewer moves through the same titles; pressing one does
nothing (proposed).

### Playback gateways (baseline)

Source revision: [app `f9da79f00f08fc78d83bc17191c221a52711cdb7`](https://github.com/viptv-org/app/commit/f9da79f00f08fc78d83bc17191c221a52711cdb7).

The **Playback gateways** page lead reads **"Gateways transcode and deliver
streams this device cannot play directly. Gateways are shared across the
account."** Each row shows the name, its [access line](#sharing-with-all-server-accounts),
endpoint, namespace, priority, **Enabled** or **Disabled**, and any capacity
check result: **Not ready**, **Capacity unknown**, or **Ready · [N] inputs, [N]
outputs, [N] viewers**. **Check capacity** becomes **Check again** after a
result. **Refresh** reloads the page; a load failure shows the error and **Retry**.
An empty list reads **"No gateways are configured for your account."**

Any account session with `manage_own_account` can **Register gateway**; the new
gateway belongs to that account and is private to it. On a gateway whose
`can_manage` is true (the caller registered it), the account can enable or
disable it, **Replace** its configuration, **Delete** it, and open **Access**. Register and Replace use
**Name**, **HTTPS endpoint**, **Namespace**, **Priority (0–10000)**, and a masked
**Integration key**; the key is required and is never prefilled. The action is
**Register** or **Replace**, with **Cancel**. Invalid priority reads **"Use a
priority from 0 to 10000."** A missing server encryption keyring disables
registration and explains **"The server's encryption keyring is not configured,
so no gateway can be registered until the operator configures it."** A failed
save reads **"Could not save the gateway. Try again."** or the mapped gateway
error.

Delete opens **Delete [gateway name]?** with **"Playback that uses this gateway
will stop until another gateway is configured or shared with your account."**
and **Delete** / **Cancel**. **Access to [gateway name]** explains **"Grant
access to another account ID. Revoked accounts lose this gateway at their next
playback."** It lists grantees as **Account [ID]**, or **"No account has access
yet."**; **Account ID** and **Grant** add access. **Revoke** opens **Revoke
access?** with **"Account [ID] will lose access to [gateway name]."** and
**Revoke** / **Cancel**. **Close** dismisses access management.

Only the account that registered a gateway changes its configuration or
grants. Every other account with access sees the row with `can_manage` false
and can check capacity and play through it, but has no enable, Replace, Delete
or Access action, never sees the integration key, and cannot read the grant
list. On TV, the registering account can toggle a gateway and check capacity;
TV does not expose registration, replacement, deletion, grant management or
the sharing switch. The D-pad enters the first gateway, moves to **Check
capacity**, and Left returns to the rail. A playback failure with code
`gateway_required` offers **Open Gateways** and opens this page.

Enabling, checking or deleting a gateway that fails says why on that gateway's
card, with **Retry** where it can help
([REFUSED-WRITE-001](../../viptv-design-system/components.md#9-feedback)); a
deleted gateway comes back to its place.

### Sharing with all server accounts

Proposed ([design#287](https://github.com/viptv-org/design/issues/287)).

A gateway is private to the account that registered it. Two independent things
widen it:

- **Grants:** the registering account, `owner` or `member`, grants named
  account IDs from **Access**, as above.
- **Share with all server accounts:** a boolean `share_with_all_accounts` on the
  gateway, default false. Only the server owner sets it, and only on a gateway
  it registered. While it is true and the registering account's role is
  `owner`, every account on the server, including accounts registered later,
  lists the gateway, checks its capacity and plays through it.

An account can use a gateway when it registered it, holds a grant, or the
gateway is shared with all accounts. Playback picks among usable gateways by
priority, the same way for all three.

API rules for backend#459:

- `GET /gateways` returns `share_with_all_accounts` and `can_manage` on every
  row, to every account that can use the gateway. It never returns the key or
  the grants.
- `POST /gateways`, `PATCH /gateways/:id` and `PUT /gateways/:id` accept
  `share_with_all_accounts`. `true` from a caller whose role is not `owner`
  answers `403 owner_required` and changes nothing; `false` or an omitted field
  is accepted from the registering account. A `PUT` that omits it keeps the
  stored value.
- Writes and `GET /gateways/:id/grants` on a gateway the caller did not
  register answer `404 gateway_not_found`, shared or not.
- Turning sharing off keeps every grant. An account that loses access by it
  loses the gateway at its next playback, as a revoked grant does.
- Grants stay listed and editable while sharing is on.
- Existing gateways start with sharing off.

**Access line** on each row:

| Caller and gateway | Line |
|---|---|
| Registered by the caller, not shared | **Yours** |
| Registered by the caller, shared | **Yours · Shared with all server accounts** |
| Another account's, shared | **Shared with all server accounts** |
| Another account's, reached by a grant only | **Shared with your account** |

**The switch.** When `capabilities.manage_account` and the row's `can_manage`
are both true, the gateway's row and its Register and Replace forms carry a
switch **Share with all server accounts** with the note **"Every account on
this server can play through this gateway. They can't see its key or change
it."** Phone, tablet, desktop and web only; TV shows the access line and no
switch. Every other account sees no switch.

- Turning it on saves at once: the switch moves in the same frame, shows its
  pending state until the server answers, and the access line follows.
- Turning it off asks **Stop sharing [gateway name]?** · **"Accounts without
  their own access lose this gateway at their next playback."** · **Stop
  sharing** / **Cancel**. Cancel leaves the switch on.
- A failed save puts the switch back and shows **"Could not change sharing. Try
  again."** with **Retry**. A refused one shows the reason without **Retry**
  ([REFUSED-WRITE-001](../../viptv-design-system/components.md#9-feedback)):
  **"Could not change sharing. Your server did not allow this."**, or **"Only
  the server owner can share a gateway with all accounts."** for
  `owner_required`.
- When sharing is on, **Access to [gateway name]** adds **"Every account on
  this server can already use this gateway. Accounts granted here keep access
  if you stop sharing."** above the grant list.
- Tap/OK toggles; hold and repeat do nothing. Focus stays on the switch after
  saving and returns to it when the dialog closes.

Gateway errors use mapped copy, including **"The server's encryption keyring is
not configured, so gateways can't be saved. Ask the server operator."**, **"Use
a scoped gateway integration key starting with pgk_."**, **"Use a public HTTPS
gateway endpoint."**, **"The gateway rejected this integration key."**, **"The
key must allow this namespace and all required playback operations."**, **"The
gateway is not ready or could not be reached securely. Try again."**, and
**"Gateway checks are busy. Try again shortly."**

## Account & security (ACCT-SEC-001)

Status: **proposed**. Replaces the read-only identity page and the separate
**Password** row. Backend: viptv-org/backend#464 (name and username),
#465 (two-factor authentication), #466 (passkeys and passkey-only sign-in);
`POST /auth/recovery-codes` and `POST /auth/password` exist today. App:
viptv-org/app#1450, #1451, #1452.

### Intent

One page answers "who am I on this server, and how do I get back in?". Every
way to sign in, every second factor and the one way back in after losing them
sit together, so a viewer can see at a glance whether they could be locked out.
No row on it is a dead end: each one either edits something or says where it
can be edited.

### Terms

- **Sign-in method:** the password, or a passkey. An account always keeps at
  least one usable method and its recovery code.
- **Two-factor authentication (2FA):** a 6-digit RFC 6238 code from an
  authenticator app, asked after a correct password. VIPTV has no email or SMS,
  so no other second factor exists.
- **Passkey:** a WebAuthn discoverable credential bound to the server's
  relying-party ID. A passkey sign-in with user verification counts as both
  factors.
- **Passkey-only sign-in:** password sign-in is off for the account; only a
  passkey or the recovery code gets in.
- **A platform that can use passkeys:** a browser with `PublicKeyCredential`, or
  an Android phone or tablet on Android 9 or later with a password manager that
  holds passkeys (Google Play services, or any credential provider on Android
  14 and later). Everything else, TV included, never shows a passkey action.
- **Recovery code:** the single code the account holds. It resets the password
  without signing in. Generating a new one ends the old one at once.
- **Confirm it's you (step-up):** a fresh proof of a sign-in method, required
  before the sensitive actions listed in [Step-up](#step-up-confirm-its-you).

### Security summary

The page reads one summary from the server: `GET /auth/me` gains
`security`, or a sibling `GET /auth/security` returns it. Fields:

| Field | Meaning |
|---|---|
| `password_login` | `true` while password sign-in is on |
| `totp_enabled` | `true` while 2FA is on |
| `passkeys` | number of registered passkeys |
| `recovery_code_set` | `true` when the account has a recovery code |
| `recovery_generated_at` | when the current code was made; absent for codes made before the field existed |
| `step_up_until` | end of this session's step-up window, or absent |

The page draws from this summary; it never infers state from a failed request.

### Account lockout copy

The shared account lockout covers password sign-in, device sign-in, password
step-up, the sign-in TOTP code step and the step-up TOTP second factor (see
[Step-up](#step-up-confirm-its-you) and [Sign-in with two-factor
authentication](#sign-in-with-two-factor-authentication)). Every `429` from the
shared bucket carries `Retry-After`, and the error line reads the remaining wait
from it with `n = max(1, ceil(Retry-After / 60))`:

- `n = 1` (`Retry-After` up to 60 s): **"Too many attempts. Wait 1 minute and
  try again."**
- `n >= 2`: **"Too many attempts. Wait [n] minutes and try again."**

The same minute-aware line is used on the change-password form.

### Page

Title **Account & security**. Lead line, `text-secondary`: **"Your name,
username and the ways you sign in. Nothing here changes your profiles."**
Four groups on every account, in order, each a settings group card with a
group label (the eyebrow role used for Settings group labels on that layout).
The server owner also gets a fifth group, **Server**, after Recovery:

| Group | Row | Value | Note | Opens |
|---|---|---|---|---|
| **Identity** | Display name | `[display name]` | — | Display name editor |
| | Username | `@[username]` | **"You sign in with this."** | Username editor |
| | Role | **Owner** / **Member** | — | Nothing; read-only, no chevron |
| **Sign-in** | Password | **On** / **Off** | On: none. Off: **"Passkey-only sign-in is on."** | On: [Change password](#change-password). Off: nothing; no chevron |
| | Passkeys | `[N]` or **None** | **"Sign in with your face, fingerprint or screen lock."** | [Passkeys](#passkeys) |
| | Passkey-only sign-in | switch | See [Passkey-only sign-in](#passkey-only-sign-in) | The switch |
| **Two-factor authentication** | Authenticator app | **On** / **Off** | Off: **"Ask for a code from an app after your password."** On: **"Codes from your authenticator app."** | Off: [2FA setup](#two-factor-setup). On: [Turn off 2FA](#turn-off-two-factor-authentication) |
| **Recovery** | Recovery code | **Saved** / **Not set** | **"Made [date]. Resets your password if you can't sign in."**; without a date **"Resets your password if you can't sign in."** | [New recovery code](#recovery-code) |
| **Server** (server owner only) | Allow new accounts | switch | On: **"Anyone who can reach this server can create an account."** Off: **"Nobody can create a new account on this server."** | The switch |

- **Role** has no chevron and no pressed state; on TV it is not a focus stop.
- The **Passkeys** row and the **Passkey-only sign-in** row are absent on a
  server without the passkey routes (404 on `GET /auth/passkeys`); the
  **Authenticator app** group is absent on a server without `/auth/totp`
  (404). A server that predates `PATCH /auth/account` draws Display name and
  Username without chevrons. Absent, never disabled.
- The **Server** group and its **Allow new accounts** row appear only when
  `role == "owner"`; a member never sees them. The switch state and write are
  the [Allow new accounts](#allow-new-accounts) rules.
- Every write on this page is an own-account write under [Roles](#roles),
  gated by `manage_own_account`. A refused `parent_required` opens the
  household PIN step (Settings › Household PIN step) titled for the write
  (**Change your display name**, **Change your username**, **Make a new
  recovery code**) over **"Enter the household PIN to change this account."**,
  and retries.
- A successful change returns to this page, scrolled to the changed row, and
  shows the confirmation as the §9 notice toast.

### Step-up (Confirm it's you)

These actions need a step-up: **change username**, **set up 2FA**, **turn off
2FA**, **add a passkey**, **remove a passkey**, **turn passkey-only sign-in on
or off**, and **generate a new recovery code**. Changing the display name,
renaming a passkey and changing the password (which already asks for the
current password) do not.

- The server answers a write without a valid step-up with
  `403 step_up_required`. The client opens **Confirm it's you**, and on success
  re-sends the same write once. A client may open the dialog first when
  `step_up_until` is absent or past.
- A successful step-up is bound to the session that made it and lasts
  **5 minutes** (`step_up_until`). Signing out, recovery and the session's
  refresh-token rotation do not extend it.
- Dialog **Confirm it's you**, body **"Enter your password to continue."**
  Fields: **Password**; and **Authentication code** when 2FA is on. Actions:
  **Continue** (**Checking…** while it runs), **Cancel**, and **Use a passkey
  instead** where the platform can use passkeys and the account has one.
- Passkey-only accounts: body **"Use one of your passkeys to continue."**, the
  only action besides **Cancel** is **Use a passkey**. On a platform that
  can't use passkeys the dialog is not opened; the action's row note reads **"Confirm
  with a passkey on the web to change this."** and the action is disabled.
- A passkey step-up requires user verification; an assertion without the UV
  flag fails as a wrong method.
- Errors: wrong password **"That password is not correct."** (field cleared);
  wrong code **"That code is not correct. Try again."** (code cleared,
  password kept); rate limited the [shared account lockout
  line](#account-lockout-copy) **"Too many attempts. Wait 1 minute and try
  again."** or **"Too many attempts. Wait [n] minutes and try again."**;
  passkey cancelled: no message, dialog stays; passkey failure **"That
  passkey didn't work. Try again or use another."**; other failure **"Could
  not confirm it's you. Try again."**
- The step-up shares the login brute-force limits for the account: 5 wrong
  passwords or codes in 15 minutes lock step-up for 15 minutes for that
  account, with the wait read from `Retry-After` (`ceil(Retry-After / 60)`
  minutes, minimum 1).
- Cancel, Back and Escape close the dialog and change nothing; the action that
  opened it is not sent.

### Display name

Editor **Display name** (phone sheet; tablet, desktop, web 460 dialog): one
field prefilled with the current name, hint **"Up to 80 characters."**,
**Save** / **Cancel**.

- Rule: trimmed; 1–80 UTF-8 bytes. Errors **"Enter a display name."** (empty
  after trim) and **"Use at most 80 characters."** **Save** is disabled while a
  rule is broken or the trimmed value equals the current name.
- `PATCH /auth/account {name}`. Success: notice **"Display name saved."**; the
  new name shows at once on this page, the Account & security row note, the
  Devices lead and the Delete account body.
- Failure keeps the dialog and the typed value with **"Could not save your
  display name. Try again."**

### Username

Editor **Username**: one field prefilled with the current username, hint
**"Letters, numbers, or . _ - @. Up to 80 characters."**, **Save** /
**Cancel**.

- Rule: trimmed and lowercased as typed (the field shows the lowercased
  value); ASCII `[a-z0-9._-@]`; 1–80 bytes. Errors **"Enter a username."**,
  **"Use letters, numbers, or . _ - @ only."**, **"Use at most 80
  characters."** **Save** is disabled while a rule is broken or the value
  equals the current username.
- **Save** opens **Change your username?** · **"You'll sign in as
  @[new username] from now on. Devices already signed in stay signed in."** ·
  **Cancel** · **Change username**. Then step-up, then
  `PATCH /auth/account {username}`.
- Taken (`409 username_taken`, compared after normalisation): **"That username
  is taken."** on the field; the dialog stays.
- Limit: at most 3 username changes per account per 24 hours;
  `429 username_change_limited` reads **"You've changed your username recently.
  Try again tomorrow."**
- Success: notice **"Username changed to @[username]."** Sessions stay valid;
  the old username is free for anyone to register at once.
- Other failure: **"Could not change your username. Try again."**

### Password

The existing page in [Change password](#change-password), opened from the
**Password** row. Absent while passkey-only sign-in is on; the row then reads
**Off** with no chevron. Password sign-in returns only by turning passkey-only
sign-in off, which sets a new password.

### Recovery code

The **Recovery code** row opens **Make a new recovery code?** · **"Your
current recovery code stops working as soon as the new one is made. The new
code is shown only once."** · **Cancel** · **Make new code**. Then step-up, then
`POST /auth/recovery-codes`.

- The response opens **Save your recovery code** (phone pushed page; tablet,
  desktop, web the detail pane; never a dismissable toast). Body **"This is the
  only time it's shown. With it you can reset your password if you can't sign
  in. Keep it somewhere safe, not only on this device."** The code is drawn
  in monospace, `text-primary`, selectable, in one block that wraps; below it
  **Copy code** (**Copied** for 2 s after a copy) and, where the platform can
  save a file, **Save as file** (`viptv-recovery-code.txt`, the code and the
  server address, nothing else).
- A checkbox **I saved this code** is required; **Done** stays disabled until
  it is ticked. Back, Escape and the back arrow before it is ticked show
  **"Tick “I saved this code” first. It won't be shown again."** and stay on
  the page. After it is ticked they act as **Done**.
- **Done** returns to the page with notice **"New recovery code saved. Your old
  code no longer works."**
- The code never appears in logs, crash reports, analytics, notifications or
  the clipboard history the app controls; the page is excluded from screenshots
  and the recents preview where the platform allows (`FLAG_SECURE` on Android).
- Failure before the code is shown: **"Could not make a new recovery code. Your
  current code still works."** A response that failed to arrive leaves the
  server's state unknown: the same line is shown, and the next attempt replaces
  whichever code is current.

### Two-factor setup

**Authenticator app** while off. Step-up first, then `POST /auth/totp/setup`,
which returns `secret_base32` and `otpauth_uri`.

- Page **Set up an authenticator app** (phone pushed page; tablet, desktop,
  web detail pane). Step **1 Add VIPTV to your app**: **"Scan this code with an
  authenticator app such as Google Authenticator, Microsoft Authenticator,
  1Password or Aegis."** over the QR code of `otpauth_uri` (200 on phone, 180
  on desktop and web, quiet zone 4 modules, black on white). Under it
  **Can't scan it? Enter this key** reveals the key in monospace in groups of
  four (`ABCD EFGH …`) with **Copy key**. On phone and tablet
  **Open in authenticator app** opens `otpauth_uri` and is shown first, above
  the QR code.
- The URI is `otpauth://totp/VIPTV:[username]?secret=[base32]&issuer=VIPTV&algorithm=SHA1&digits=6&period=30`.
- Step **2 Enter the code it shows**: the [code field](#code-field) and
  **Turn on** (**Checking…**). `POST /auth/totp/verify {code}`.
- Wrong code: **"That code is not correct. Check the time on your device and
  try again."**; the field clears, the QR code stays.
- The pending secret lives 10 minutes. After that, or after 5 wrong codes,
  verify answers `410 totp_setup_expired`: **"This setup expired. Start
  again."** with **Start again**, which requests a new secret (a step-up
  window still open is reused).
- `409 totp_already_enabled` (turned on from another device): back to the page
  with notice **"Two-factor authentication is already on."**; the row reads **On**.
- Any other failure of setup or verify: **"Could not set up two-factor
  authentication. Try again."**; the QR code stays while the setup has not expired.
- Success: back to the page with notice **"Two-factor authentication is on."**
  The row reads **On**. No session is signed out.
- **Cancel** and Back leave without turning anything on; the pending secret
  is discarded by the server at expiry.
- The secret and URI are never stored by the client and never logged; the page
  is screenshot-protected as the recovery code page is.

### Turn off two-factor authentication

**Authenticator app** while on opens **Turn off two-factor authentication?** ·
**"Signing in with your password will no longer ask for a code."** ·
**Cancel** · **Turn off** (danger). Then step-up (password plus code, or a
passkey), then `DELETE /auth/totp`. Notice **"Two-factor authentication is
off."** Failure: **"Could not turn off two-factor authentication. Try
again."**

### Passkeys

Page **Passkeys**. Lead **"A passkey signs you in with your face, fingerprint or
screen lock instead of a password. You can add one on each device you use."**

- One row per passkey: a 40 key icon tile, the name 15/600, and the note
  **"Added [date] · Last used [date]"** or **"Added [date] · Never used"**,
  with **· Synced** appended when the server reports `backed_up`. Actions on
  the row: **Rename** and **Remove** (danger text). Rows sort by created date,
  newest first. **Added [date]** uses the Devices page's sign-in date
  (**Dec 14**, with the year when it is not this year); **Last used [date]**
  uses its activity ages (**now**, **[N] min ago**, **[N]h ago**,
  **yesterday**, else the date).
- **Add a passkey** (primary) sits below the list where the platform can use
  passkeys. Elsewhere the page reads **"Add passkeys from VIPTV in a
  browser."** in place of the button. Rows keep **Rename** and **Remove**;
  there, **Remove** uses a password step-up, and on a passkey-only account it
  is disabled with **"Confirm with a passkey on the web to change this."**
- Empty: **"No passkeys yet."** over the add action.
- Limit: 20 passkeys per account. At 20 the add action is disabled with
  **"You have 20 passkeys, the most an account can have. Remove one to add
  another."**
- Loading: two 68-high skeleton rows. Failure: **"Could not load your
  passkeys."** with **Retry**; when `GET /auth/passkeys` answers `404`, the
  failure reads **"This server doesn't support passkeys yet."** with no
  **Retry**.

**Add a passkey.** Step-up, then `POST /auth/passkeys/register/start`, then
`navigator.credentials.create` (Android: Credential Manager, with the server's
options passed on unchanged) with `residentKey: required`,
`userVerification: required`, the account's credentials in
`excludeCredentials`, then `register/finish`.

- On success the name dialog **Name this passkey** opens with **Name**
  prefilled with `[Browser] on [OS]` (e.g. **Chrome on macOS**; unknown parts
  fall back to **Passkey**) or, in the Android app, the device's name, and **Save** / **Skip**; **Skip** keeps the
  prefilled name. Notice **"Passkey added."**
- The prompt cancelled or timed out (`NotAllowedError`, `AbortError`): nothing
  is shown and nothing is saved.
- Android, no password manager turned on: **"Turn on a password manager in
  Android settings to use passkeys."** Step-up says the same.
- Already registered (`InvalidStateError`): **"This device already has a passkey
  for your account."**
- Server rejection or other error: **"Could not add the passkey. Try again."**

**Rename.** Dialog **Rename passkey**, field **Name** (trimmed, 1–64
characters; **"Enter a name."**, **"Use at most 64 characters."**), **Save** /
**Cancel**. No step-up. `PATCH /auth/passkeys/:id`. Failure **"Could not
rename the passkey. Try again."**

**Remove.** Dialog **Remove [name]?** · **"You won't be able to sign in with
this passkey any more. Remove it from your password manager or device too."** ·
**Cancel** · **Remove** (danger). Step-up, then `DELETE /auth/passkeys/:id`.
Notice **"Passkey removed."**

- While passkey-only sign-in is on and this is the last passkey, **Remove** is
  disabled and the row note gains **"Turn off passkey-only sign-in to remove
  your last passkey."** The server enforces the same rule with
  `409 last_passkey_required`, shown as that sentence.
- Removing the passkey used for this session's step-up or sign-in is allowed
  and keeps the session.

### Passkey-only sign-in

A switch row. Note while off: **"Turn off password sign-in. You'll sign in with
a passkey, or your recovery code if you lose them."** While on: **"Only
passkeys and your recovery code can sign in."**

- **Enabling requires both**: at least one passkey, and `recovery_code_set`.
  Without a passkey the switch is disabled with the note **"Add a passkey
  first."**; without a recovery code, **"Make a recovery code first."** The
  server enforces both with `409 passkey_required` and
  `409 recovery_code_required`.
- Turning it on opens **Turn on passkey-only sign-in?** · **"Your password will
  be deleted and password sign-in will stop on every device. If you lose all of
  your passkeys, only your recovery code can get you back in."** · the
  checkbox **I have my recovery code saved** (required for **Turn on**) · the
  link **Make a new recovery code** (opens the recovery flow, then returns
  here) · **Cancel** · **Turn on**. Then a passkey step-up (a password step-up
  is not accepted for this action), then
  `PUT /auth/password-login {enabled:false}`.
- On: the server deletes the password hash, sets `password_login_disabled`,
  and the switch reads on; notice **"Passkey-only sign-in is on."** Sessions
  stay signed in. The **Password** row reads **Off**.
- 2FA keeps its state while passkey-only is on and applies again if password
  sign-in returns; its row stays editable.
- Turning it off opens **Turn password sign-in back on** with **"Choose a new
  password. You'll be able to sign in with it or with a passkey."**, **New
  password** (12–256 characters, hint **"At least 12 characters."**),
  **Confirm new password**, **Cancel** · **Turn on password sign-in**. Then a
  passkey step-up, then `PUT /auth/password-login {enabled:true, password}`.
  The old password is never restored. Notice **"Password sign-in is on."**
- Platforms that can't use passkeys cannot step up a passkey-only account: the switch
  is disabled there with **"Confirm with a passkey on the web to change
  this."**; the same holds for turning it on.

### Allow new accounts

The server owner's switch for `registration_enabled`. The server reads it with
`GET /auth/admin/settings` (default on) and writes it with
`PATCH /auth/admin/settings {registration_enabled}`. It is owner only: a
member does not see the **Server** group or the row, and a member's request
answers `403 owner_required`.

- Label **Allow new accounts**. The note reads **"Anyone who can reach this
  server can create an account."** while on and **"Nobody can create a new
  account on this server."** while off.
- Phone, tablet, desktop and web: the switch is editable in **Account &
  security › Server**. TV shows it as a read-only row in **Account &
  security**.
- When the setting could not be read, the row stays without a switch and reads
  **"Could not load this setting."** with **Try again**, on TV too.
- Flipping the switch moves it in the same frame and sends the write at once;
  no confirmation or step-up stands in between. On success the note follows
  the new state.
- On failure the switch reverts to the previous state and the page shows
  **"Could not change who can create accounts. Try again."** with **Retry**. A
  refusal shows the reason without **Retry**
  ([REFUSED-WRITE-001](../../viptv-design-system/components.md#9-feedback)):
  **"Could not change who can create accounts. Your server did not allow
  this."**, or **"Only the server owner can do this."** for `owner_required`.
  Focus stays on the switch.
- The state drives every sign-in surface's **Create account** entry as in
  [SETUP-001](account-setup.md#where-account-creation-happens): while off,
  **Create account** is hidden.

### Code field

The 6-digit code input used by 2FA setup, step-up and the sign-in challenge.

- One text field (not six boxes), label **Authentication code**, numeric
  keyboard, `inputmode="numeric"`, `autocomplete="one-time-code"` on web, max 6
  digits. Spaces and dashes in pasted text are dropped; any other character is
  refused.
- Six digits submit automatically once, unless a request is already in
  flight; **Verify** (or **Turn on**, **Continue**) stays for manual submit.
  A failed code clears the field and keeps focus in it.
- Monospace digits with 0.2 em tracking; text field geometry from
  `components.md` §4 (P 54, D 48, T 80).

### Sign-in with two-factor authentication

`POST /auth/login` and `POST /auth/device/login` answer a correct password on
a 2FA account with `401 totp_required` and a single-use `challenge_token` (5
minutes). No session, cookie or token is issued before the code is accepted.

- Step **Enter your code** · **"Open your authenticator app and enter the
  6-digit code for VIPTV."** · the code field · **Verify** (**Verifying…**) ·
  **Use recovery code** · **Back to sign in**. It replaces the password panel
  in place on every sign-in surface: browser `ConnectScreen`, phone and tablet
  `MobileSignIn`, desktop and web `DesktopSignIn`, the `/device` approval page
  and the TV password panel. The username stays filled on return.
- `POST /auth/login/totp {challenge_token, code}` completes the original
  request's kind (browser cookie or device token, with its `device_name` and
  `client_device_id`).
- Wrong code: **"That code is not correct. Try again."** After 5 wrong codes
  the challenge ends: back to the password panel with **"Too many incorrect
  codes. Sign in again."** and the password field cleared.
- Expired challenge (`410 challenge_expired`): back to the password panel with
  **"This sign-in timed out. Enter your password again."**
- Rate limited (shared account lockout): **"Too many attempts. Wait 1 minute
  and try again."** or **"Too many attempts. Wait [n] minutes and try
  again."**, with `n = ceil(Retry-After / 60)` (minimum 1).
- Any other failure (network, server error): **"Could not check your code. Try
  again."**; the step and the code stay.
- A code is accepted for its 30-second step ±1 step and only once: a code
  whose step is not after the account's last accepted step is refused as
  wrong.
- **Use recovery code** opens **Recover your account** with the username
  filled. Recovery turns 2FA off (see [Recovery](#recovery-after-lost-methods)).
- **Back to sign in**, Back and Escape discard the challenge.
- TV: the code is typed with the device IME (`AND-KEYBOARD-001`) or the PIN
  keypad; Done submits. **Use recovery code** is absent on TV, which has no
  recovery form; the note reads **"Lost your authenticator? Recover your
  account on your phone or computer."**

### Sign in with a passkey

Shown only on [a platform that can use passkeys](#account--security-acct-sec-001):
web (`ConnectScreen`, the `/device` approval page and `DesktopSignIn` in the
browser build) and the Android app on phones and tablets.

- **Sign in with a passkey** (secondary, full width) under **Sign in** on the
  password panel, separated by a hairline with **or** centred on it. It calls
  `POST /auth/passkeys/login/start` without a username, then
  `navigator.credentials.get` (Android: Credential Manager) with
  `userVerification: required`, then `login/finish`. While it runs the button
  reads **Waiting for passkey…** and **Sign in** keeps its label.
- Android also lists **Sign in with a passkey** on the first sign-in page, above
  **Use a password**, with a fingerprint icon. While it runs the row shows a
  spinner and **Waiting for passkey…**. Without a server address the row asks
  for it first (**Server address**), then goes on.
- Android opens the system sheet only after the viewer presses the button, never
  when the page opens.
- Conditional UI (web): where `PublicKeyCredential.isConditionalMediationAvailable()`
  is true, the page starts a `mediation: "conditional"` request on load and the
  **Username** field has `autocomplete="username webauthn"`, so saved passkeys
  appear in the browser's username autofill. Picking one signs in directly.
  Pressing the button aborts the conditional request first.
- A passkey sign-in never asks for a 2FA code.
- Cancelled or timed out: nothing shown, and the page is as it was. Android, no
  passkey for this server on the device: **"There's no passkey for this server on
  this device."** Android, no password manager turned on: **"Turn on a password
  manager in Android settings to use passkeys."** Unknown passkey (credential not on
  this server): **"This passkey isn't registered on this server."** Disabled
  account or other rejection: **"Could not sign in with that passkey. Try
  again."** Unsupported server (a passkey route answers `404`): **"This server
  doesn't support passkeys yet."**
- iOS and desktop apps have no passkey button; **Continue in browser** and **Use
  another device** reach the browser, where the passkey works.
- The server accepts a passkey made in the Android app only from the package and
  signing certificates it is configured with, which it also lists in
  `/.well-known/assetlinks.json`.

### Saved passwords and codes on Android

Phones and tablets only; a TV keeps its code and QR sign-in and never shows a
system credential or autofill sheet.

- **Username**, **Password** and **New password** fields of a VIPTV account are
  marked for the password manager; filling them never submits. The six-digit
  sign-in code is offered from a message or authenticator, fills the field and
  waits for **Verify**.
- Not offered: recovery codes, PINs, TV pairing codes, search, server addresses,
  and the usernames, passwords and keys of other services (Xtream, Stremio,
  integrations).
- After the server accepts a typed password (sign-in, a new account, a changed
  password, password sign-in turned back on; with 2FA only after the code) the
  system asks whether to save it. The app doesn't wait for the answer. Nothing
  is offered after a refused sign-in, after leaving the page, or for a password
  the password manager just filled in.

### Passkey-only accounts at sign-in

While passkey-only is on, password sign-in answers `403 passkey_only` for any
password, without checking it (the hash is gone). The panel shows:

- Where the platform can use passkeys: **"This account signs in with a
  passkey."** with **Sign in with a passkey** focused.
- Other phone, tablet and desktop apps: **"This account signs in with a passkey. Use
  Continue in browser or Use another device."** with **All sign-in options**.
- TV: **"This account signs in with a passkey. Sign in with your phone
  instead."** with **Use your phone**.

This tells anyone who knows a username that the account is passkey-only. That
is accepted: usernames are already discoverable through registration's
`username_taken`.

### Recovery after lost methods

`POST /auth/recover` (username, recovery code, new password) is the way back
from a lost password, a lost authenticator or every lost passkey. On success
the server, in one transaction:

1. sets the new password and turns password sign-in on
   (`password_login_disabled = 0`);
2. turns 2FA off and discards its secret;
3. removes every passkey;
4. signs out every other session, as today;
5. issues a new recovery code, shown with [Save your recovery code](#recovery-code).

Removing the passkeys is deliberate: a recovery means someone else may hold a
method, so the account restarts from the password and the new code. The
recover form's body gains **"This also turns off two-factor authentication and
removes your passkeys."**

### Delete account under passkey-only

The [Delete account](#delete-account) page asks for the password. On a
passkey-only account the password field is replaced by **Confirm with a
passkey** and the passkey assertion takes its place in
`DELETE /auth/account`; on platforms that can't use passkeys the page reads
**"Delete this account from VIPTV in a browser."** and **Delete account** is
disabled.

### Layout per platform

- **Phone (390):** pushed page with the 48 header row and centred 17/700 title,
  the four group cards of the `M3Settings` geometry with labels; editors are
  bottom sheets; setup, passkeys and recovery-code pages are pushed pages.
- **Tablet (1194) and desktop (1440):** the detail pane with the page title
  (26/700 tablet, 24/700 desktop), lead line and group cards; editors are 460
  dialogs; setup, passkeys and recovery-code pages replace the detail pane and
  keep the rail row **Account & security** filled. Back from them returns to
  the page.
- **Web (1280, 1440):** the `W3Account` content column (760 max) with the
  same groups; the passkey rows use the `W3Account` device-row shape (40 icon
  tile, 15/600 name, 13/500 note, 32-high inline actions). Under 640 wide, the
  phone layout.
- <a id="tv-account--security"></a>**TV (1920):** a read-only page with the
  TV row geometry: **Display name**, **Username**, **Role**, **Password** (On /
  Off), **Two-factor authentication** (On / Off), **Passkeys** (`[N]` /
  None), **Recovery code** (Saved / Not set), then the note **"Change these from
  VIPTV on your phone or computer, or in a browser."** For the server owner
  the list also includes **Allow new accounts** (On / Off) with its on or off
  note. Rows are focus stops so the remote can read them; OK does nothing;
  Left returns to the rail and Back to the **Account & security** rail row.

### Focus and input

- Phone and tablet: tapping a row opens it. Desktop: pointer only, no focus
  ring (`DESK-PLAYBACK-2026-10-03`). Web: Tab order follows reading order;
  Enter or Space opens a row; dialogs trap focus and return it to the row that
  opened them.
- Dialogs open with focus in their first field, or on **Cancel** for the
  danger confirmations (**Turn off**, **Remove**). On desktop and TV Cancel is
  neutral and default.
- No long-press, hold or repeat action exists on any row.
- In-flight writes show the pending label on the pressed control and ignore a
  second press (`components.md` §9, instant feedback). The **Allow new
  accounts** switch is the exception that flips optimistically in the same
  frame and reverts on failure; the Passkey-only switch does not flip
  optimistically: it moves only after the server answers, because the dialog
  and step-up stand in between.

### Accessibility

- Group labels are headings. Each row is one node with label, value and note;
  the switch exposes on/off and, when disabled, its reason note.
- The QR code has the accessible name **"QR code for your authenticator
  app"**; the setup key is always reachable as text.
- The recovery code and setup key are read character by character by screen
  readers (grouped spans with `aria-label` spelling the characters).
- The code field announces its errors through the field's error relation.

## Change password

Page title **Change password**, three fields: **Current password**, **New
password** (at least 12 characters, matching the register rule), **Confirm new
password**. Primary **Change password**, secondary **Cancel**. Opened from
**Account & security › Password**; absent while passkey-only sign-in is on.
New password is 12–256 characters (**"Use at most 256 characters."**). With
2FA on, the current password alone is enough: the change keeps 2FA and its
secret.

- Success: return to Account & security and show **"Password changed. Other devices
  stay signed in."** — accurate, because no route revokes them; offering
  **Sign out all other devices** is the Devices page's job.
- Wrong current password: inline **"That password is not correct."** on the
  Current password field; the field is cleared, the new password is kept.
- Mismatch: inline **"Passwords do not match."** under Confirm.
- Rate limited: **"Too many attempts. Wait 1 minute and try again."** or **"Too
  many attempts. Wait [n] minutes and try again."**, with
  `n = ceil(Retry-After / 60)` (minimum 1).
- Server or network failure: **"Could not change your password. Try again."**
- Back, Cancel and Escape leave without saving and change nothing.

## Devices and sessions

Status: **proposed**. The baseline (app `ad1329a0`, `AccountDevicesScreen`,
`AccountDeviceRow`, `TvAccountDevices`; backend `8a21ad8`,
`engine_v3/account_devices.rs`) draws one flat list: a 40 icon tile with one of
two icons, the stored name or **This browser** / **Browser** / **VIPTV app**,
and **Now** or **Signed in [day]**. Every sign-in adds a row, so a device that
signs in again appears twice under the same name. The backend half is
viptv-org/backend#463 and the app half viptv-org/app#1449.

The page answers three questions for each row: which physical device is it,
is it still in use, and is it mine. It lists the account's own sessions only.
Any account session opens it, a paired TV included; a server that refuses the
list (`403`) leaves the Account row reading **Manage on the web**, which opens
the dashboard. Who may rename and sign out is [Roles](#roles): every write
below follows `manage_own_account`, and while it is false the page shows no
**Rename** or sign-out action and reads its [read-only note](#roles).

### One row per installation

- Every installation keeps one random `client_device_id` (local preferences on
  Android, iOS and desktop; `localStorage` on web) and sends it with every
  sign-in, registration, recovery and pairing. It survives sign-out and is new
  only after a reinstall or cleared browser data.
- A sign-in with a `client_device_id` the account already has replaces that
  installation's session: still one row, with its custom name kept and a new
  **Signed in** time.
- Two devices of the same model have different ids and stay two rows. Their
  names match until one is renamed, and the **Active** and **Signed in** times
  tell them apart.
- A session from a client that sends no id stays one row per sign-in, as in the
  baseline. It is never merged by name.

### Layout

The page title is **Devices & sessions** on every layout. Under it, the lead:
**"Everywhere [name]'s account is signed in. Signing a device out doesn't
delete anything from the account."**

1. **This device** — a group label over one card holding the device in use.
2. **Other devices** — a group label over one card holding every other
   session, most recently active first; a session never active sorts by its
   sign-in time. Empty: **"No other devices are signed in."** in place of the
   card.
3. The bulk actions: **Sign out all other devices** when at least one other row
   exists, then **Sign out of all devices** (not on TV).

Group labels use the Settings group-label role of each layout
([Settings shell per platform](#settings-shell-per-platform)) and are headings,
never focus stops.

### The row

| Part | Content |
|---|---|
| Icon | 40 tile at radius 10 on a 0.08 white fill, 20 Lucide icon in `text-primary`, picked by platform (table below) |
| Name | The session's name, else the platform's default name; 15/600, one line, ellipsized |
| Line 1 | **[Platform] · VIPTV [version]**, then **· [profile]** when the session has an active profile of this account. **VIPTV [version]** is dropped when the version is unknown |
| Line 2 | **[Activity] · Signed in [date], [time]** |

Activity is measured from the later of the session's last request and last
progress write, in the device's locale and clock:

| Age | Reads |
|---|---|
| This device, or under 5 minutes | **Active now** |
| Under 1 hour | **Active [N] min ago** |
| Under 24 hours | **Active [N]h ago** |
| The calendar day before | **Active yesterday** |
| Older | **Active [Mon D]**, with the year when it is not this year (**Active Dec 14, 2025**) |
| No activity recorded | omitted; line 2 is **Signed in [date], [time]** alone |

**Signed in [date], [time]** is the session's sign-in moment: **Signed in Dec
14, 3:42 PM** (24-hour clock: **Signed in Dec 14, 15:42**), with the year when
it is not this year. It never collapses to a day name.

Platform comes from the session's `X-VIPTV-Client` value (`[platform]/[version]`),
else from its kind:

| Client platform | Icon | Platform label | Default name |
|---|---|---|---|
| `web` | `Globe` | Web | **[Browser] on [OS]** sent by the browser, else **Web browser** |
| `android-phone` | `Smartphone` | Android | The device model (**Pixel 8**), else **Android phone** |
| `android-tv` | `Tv` | Android TV | **Fire TV** on Amazon hardware, else the model, else **Android TV** |
| `ios` | `Smartphone` | iOS | **iPhone** or **iPad** |
| `desktop-windows` | `Laptop` | Windows | **Windows computer** |
| `desktop-macos` | `Laptop` | macOS | **Mac** |
| `desktop-linux` | `Laptop` | Linux | **Linux computer** |
| `tv-web`, `webos`, `tizen`, `roku` | `Tv` | TV browser, webOS, Tizen, Roku | **[Platform label] TV** |
| none, kind `browser` | `Globe` | Web | **Web browser** |
| none, kind `device` | `MonitorSmartphone` | VIPTV app | **VIPTV app** |

- The web client names itself **[Browser] on [OS]** from its user agent:
  browser Chrome, Edge, Firefox, Safari, Opera or Samsung Internet, OS Windows,
  macOS, Linux, ChromeOS, Android, iPhone or iPad (**Chrome on Linux**,
  **Safari on iPhone**). An unknown browser reads **Browser on [OS]**; an
  unknown OS drops **on [OS]**.
- Each client sends its default name as `device_name` at sign-in. A blank or
  unchanged default never overwrites a name the viewer chose.
- No row shows an IP address, location, token or session id.

### Actions


| Action | Where | Result |
|---|---|---|
| **Rename** | Every row, This device included | The rename dialog |
| **Sign out** | Every other row | **Sign out [device name]?** · "This device will need to sign in again. Your profiles, lists and history stay on your account." · Cancel · Sign out (danger) |
| **Sign out all other devices** | Below the list, when another row exists | **Sign out all other devices?** · "Every device except this one will need to sign in again. Your profiles, lists and history stay on your account." · Cancel · Sign out other devices (danger) |
| **Sign out of all devices** | Below that, not on TV | **Sign out of all devices?** · "Every device, including this one, will need to sign in again. Your profiles, lists and history stay on your account." · Cancel · Sign out of all devices (danger). Confirming clears this device's session and returns to sign-in |

This device has no **Sign out** in the list; leaving it is **Account › Sign
out**. A write answered `403 parent_required` closes its dialog and the page
reads the restricted note from [Roles](#roles).

**Rename device** (dialog on tablet, desktop, web and TV; bottom sheet on
phone):

- Title **Rename device**, field **Device name** holding the current name with
  it selected, note "Only shown in your account's device list.", **Save** /
  **Cancel**.
- The name is trimmed and 1–80 characters; control characters are dropped as
  typed and the field stops at 80. **Save** is disabled while the trimmed name
  is empty or unchanged.
- **Save** reads **Saving…** and the dialog stays until the server answers.
  Success closes it and the row shows the new name; the list order does not
  change. Failure keeps the typed name and shows one line: "Use 1 to 80
  characters." (`400`), "This device is no longer signed in." (`404`, the
  list refreshes and the dialog closes), or "Could not rename the device. Try
  again."
- Cancel, Back and Escape close it without saving.

A sign-out in flight draws **Signing out…** on the confirming button; success
removes the row (focus rules below) and refreshes the list. A row that
disappears stays gone. A failed sign-out keeps the dialog with "Could not sign
out [device name]. Try again.", or with the reason when the server refused it:
"Could not sign out [device name]. Your server did not allow this."

### Per layout

- **Phone (390):** the pushed sub-page with the 48 header row titled **Devices
  & sessions**, content 16 side padding, group label and cards as the Settings
  list draws them (radius 14, 0.06 white fill, hairlines between rows). A row
  is 12 / 16 padded, at least 72 high, with the icon, the name and both lines,
  and a 44 **More** button (`Ellipsis`) that opens a bottom sheet holding
  **Rename** and, on other rows, **Sign out** (danger). Line 2 never ellipsizes:
  when it does not fit it breaks at its **·**, so **Signed in [date], [time]**
  moves whole to the next line. **Sign out all other devices** is a
  danger-text row in its own card; **Sign out of all devices** is the 240 × 40
  danger button under it.
- **Tablet (1194), desktop (1440) and web (1280, 1440):** the detail pane or
  content column of the Settings shell; cards on a 0.05 white fill, rows
  14 / 16 padded, line 1 in `text-secondary`, line 2 in `text-tertiary`, both
  13/500 and one line each. The row ends in inline actions 32 high at radius 10
  with the 0.14 inset ring and 13/700 text: **Rename**, then **Sign out** in
  danger text on other rows. The bulk actions follow the list: **Sign out all
  other devices** as an inline danger action, then the 240 × 40 **Sign out of
  all devices** button. A web window under 640 wide takes the phone layout.
- **TV (1920 × 1080):** the content column at x 640, 1184 wide. Rows are
  1184 × 120 at radius 14 with 28 side padding: the 40 icon tile, the name
  26/600 and both lines 20/500 in `text-secondary`, one line each. Group labels
  are 18/700 uppercase `text-tertiary`. OK on a row opens the **[device name]**
  panel: both lines, then **Rename**, **Sign out** (danger, other rows only) and
  **Cancel**, with focus on **Rename**. Rename uses the device IME
  (`AND-KEYBOARD-001`). **Sign out all other devices** is an 80-high danger row
  after the list; TV has no **Sign out of all devices**, because the TV's own
  **Sign out** row covers leaving. Every sign-out confirmation opens with
  **Cancel** focused.

### Focus and return

- Phone, tablet, desktop and web return the viewer to the row whose action
  opened a dialog or sheet. After a sign-out the next row takes its place;
  with none left, the **Other devices** empty line shows and keyboard focus
  goes to the This device row.
- TV: the remote enters on the This device row. Up/Down walk the rows and the
  bulk row; Left returns to the **Devices & sessions** rail row; Back from the
  page lands there too. Closing the panel or a dialog returns focus to its row;
  after a sign-out focus moves to the next row, else the previous, else the
  This device row.

### States

- **Loading:** a This device card with one skeleton row and an Other devices
  card with three, each at the row height of its layout, under the real title
  and lead.
- **Failure:** the error line plus **Retry**, with the rows already loaded left
  as they were; a loaded page also offers **Refresh**.
- **Empty:** the This device card stays; **"No other devices are signed in."**
  replaces the Other devices card and **Sign out all other devices** is absent.
- **A row reappearing after its own sign-out** (a stale reply) is dropped.

## Delete account

Page title **Delete account**, danger. Body: **"This deletes [name]'s account,
its profiles, their history, My List, add-ons and paired devices. It cannot be
undone."** Fields: the account's username typed to confirm (**"Type [username]
to confirm"**), the account password, and the household PIN when one is set —
the PIN field is absent when the account has none. Primary **Delete account**
(danger, disabled until the typed username matches exactly, the password is not
empty and the PIN is well formed), secondary **Cancel**.

- Success: the app clears its session and opens the sign-in screen with
  **"Your account was deleted."**
- Wrong username or password: **"The username or password is not correct."**
- Wrong PIN: **"The parent PIN is not correct."**
- The last owner: **"Other accounts still need an owner. Have them delete their
  accounts first."**
- Failure: **"Could not delete your account. Nothing was changed. Try again."**
- Back, Cancel and Escape leave without deleting.

## Entry, Back and focus

- **Phone:** the Settings row on the profile sheet opens the list; the back arrow
  in the 48 header row leaves it. A sub-page's back arrow returns to the list with
  the list's scroll position kept. Android Back does the same. The groups do not
  change the list's position, so a viewer who was on Add-ons returns to Add-ons'
  row.
- **Tablet, desktop, web:** the rail is the navigation; opening a row never hides
  it, and the rail keeps the current row filled. Browser and app Back leave
  Settings. Desktop has no focus ring at all.
- **TV:** the rail is one focus column; Left from a content row returns to the
  rail row that opened the page, Up/Down clamp inside each column, and Back
  returns to the rail with the same row focused. A dialog returns the remote to
  the row that opened it. Nothing in the split changes these rules; only the row
  order and the two new rows do.
- Opening Settings from the player and pressing Back returns to the player
  (`settingsReturnsToPlayer` today) with the page it left, unchanged by this
  split.

## Inputs

- **Tap/OK** opens a row, toggles a switch, or picks a choice. Every row is one
  target; a row's value and chevron are inside it.
- **Long press, repeat and hold** do nothing in Settings on any layout; there is
  no hidden action behind a row.
- **Keyboard:** text fields are editable by clicking and typing on desktop; the
  TV uses the device IME (`AND-KEYBOARD-001`), and Back dismisses the IME before
  it leaves the dialog.
- Destructive rows and dialogs keep Cancel neutral and unfocused-by-default on
  desktop and TV, and put the destructive action second on phone.

## States

- **Loading:** the page's rows are drawn from what the app already has; a page
  whose data is still arriving shows its own skeleton rows (Devices) or its
  existing progress line (Parental controls). No page shows a full-screen spinner.
- **Failure:** the page keeps its title and any rows it can draw, and shows one
  error line plus a retry action. A failed save never claims success.
- **One part failed** (PART-RETRY-001 in
  [components.md § 9](../../viptv-design-system/components.md#9-feedback)): the
  part says so in its own place and has its own **Try again**; the rest of the
  page stays as it is.
  - **Parental controls:** a profile whose limits could not be read says
    **"limits unavailable"** and keeps **Edit restrictions** off. One whose leave
    PIN status could not be read says **"Leave PIN status unavailable"** and keeps
    **Change leave PIN** off, while its limits stay editable. **Try again** reads
    only what that profile is missing. When the server answers that the household
    is locked, the page shows the parent PIN step.
  - **Allow new accounts:** the row reads **"Could not load this setting."** with
    **Try again** in place of the switch.
  - **Add-ons, Source integrations and VOD matches:** while it is unknown what
    this session or this profile may change, the page reads **"Could not load
    what you can change here."** with **Try again** where its read-only note
    would be. Lists stay readable, and the rule for who may change them is
    [ACCOUNT-INTEGRATIONS-01](integration-permissions.md#authority).
- **Empty:** Devices **"No other devices are signed in."**; Approved titles
  **"No approved titles yet."**; Linked services shows the connect action.
- **Disabled:** a row is disabled only when the server would reject it, with the
  reason as its note; otherwise the row is absent.
- **Session expired:** any page's 401 goes to sign-in with **"Session expired.
  Sign in again."**, as it does today. From a kids profile the sign-in screen
  follows [KIDS-SIGN-IN-001](change-server.md#kids-profiles).
- **Profile or account changed elsewhere:** late replies are dropped, never shown
  under the new profile (`HAF-05`, `pull-to-refresh.md`).

## Accessibility

- Group labels are headings for assistive technology, not list items, and are
  skipped by the TV remote.
- Every row is one node with its label, its value and its note, plus its role:
  switch rows expose on/off, choice rows expose the current value, and a disabled
  row exposes disabled with its note.
- Icon-only controls (avatar change, back, close) keep 44 targets on phone and
  tablet and an `aria-label`/content description.
- Contrast follows the tokens: labels `text-primary`, notes and values
  `text-secondary`, disabled 0.4 opacity with `text-tertiary`.
- The danger rows are the only red text on the page; focus never uses accent.

## Platform equivalents

| Action | Phone / tablet | Desktop / web | TV |
|---|---|---|---|
| Switch profile | Profile card → **Switch profile** | Rail profile card → **Switch profile** | **Switch profile** rail row → Who's watching? |
| Delete profile | Dialog over the Profile page | Dialog over the Profile page | Full-page dialog, Cancel focused |
| Change server | Row → sign-in screen | Desktop: row → sign-in screen; not in the browser | Rail row → sign-in choice |
| Sign out | Danger row → confirmation | Danger row → confirmation | Danger row → confirmation (`Tv3SignOut`) |
| Household PIN | Own page with 4–8 digit fields | Own page | Last row of Parental controls |
| Devices | Own page; row actions in a **More** sheet | Own page; inline **Rename** and **Sign out** | Own page; OK opens the row's panel; no **Sign out of all devices** |
| Add a device | Own page, code entry | Own page, code entry | Not on TV; a TV shows the code and is signed in from a phone, computer or the web dashboard that holds an account session |
| Edit display name and username | Sheet | 460 dialog | Read-only rows; edit on phone, computer or browser |
| Change password | Own page | Own page | Not on TV |
| Two-factor setup and turn off | Own page; **Open in authenticator app** first | Detail pane; QR code first | Read-only status |
| Two-factor sign-in code | Code step in the password panel | Code step in the password panel | Code step with the IME or PIN keypad |
| Passkeys: add, step-up, sign in | Android 9+ with a password manager: yes. iOS: browser via **Continue in browser** | Web: yes. Desktop app: not in this release | Not on TV; sign in with the phone |
| Passkeys: rename, remove | Own page (remove by password step-up) | Own page | Read-only count |
| Passkey-only switch | Android where passkeys work: yes. Otherwise disabled with the web note | Web: yes. Desktop app: disabled with the web note | Read-only status |
| Allow new accounts | Server owner only; switch in the **Server** group | Server owner only; switch in the **Server** group | Server owner only; read-only status with its note |
| New recovery code | Own page | Detail pane | Not on TV |
| Add a device | Own page, code entry | Own page, code entry | Not on TV; a TV shows the code and is signed in from a phone, computer or the web dashboard that holds an account session |

Every action keeps a stated equivalent. TV shows the account rows it cannot use
as disabled with the reason, the Devices & sessions row reads **Manage on the
web** only when the server refuses the list, and the pages that need a browser session say where to use them.

## Acceptance

1. **ACCT-SPLIT-01** On phone, tablet, desktop, web, Android TV and tv-web, open
   Settings. The labelled groups appear in the order Profile, Playback, Account,
   This device, About & Help; no row sits outside a group except the profile
   card; **About** and **Help** are the last rows; on web, desktop and iOS no
   **This device** label is drawn and About & Help follows Account directly.
2. **ACCT-SPLIT-02** The Account group shows Account & security, Household PIN,
   Devices & sessions, Add a device, Add-ons, Source integrations, VOD matches,
   Playback gateways, Change server (not in the browser), Sign out and Delete
   account (no standalone Xtream connections row), with Sign out and Delete account its last two rows; no row
   in it changes a single profile's playback.
3. **ACCT-SPLIT-03** The Playback group holds Playback and Subtitles & audio; on
   desktop and web the sidebar is no longer titled Account, and neither page is
   reachable from the Account group.
4. **ACCT-SPLIT-04** Profile opens the current profile's page; changing the name
   saves and the Profile page, the profile card and the switcher all show the new
   name without a restart. Cancelling changes nothing.
5. **ACCT-SPLIT-05** Turning Kids profile on asks for the household PIN when none
   is set; with the PIN set, the maturity limit and approved titles rows appear
   and save. The Parental controls page shows the same values after returning.
6. **ACCT-SPLIT-06** Language on the Profile page shows the profile's audio and
   subtitle languages, and opens Subtitles & audio; saving a language there is
   visible on the Profile row when it is shown again.
7. **ACCT-SPLIT-07** Delete profile on the only profile is absent; on a second
   profile it asks **Delete [name]?** and, on confirmation, returns to the
   profile switcher with the profile gone. Cancel returns to the Profile page.
8. **ACCT-SPLIT-08** Simkl appears under Profile › Linked services for watch
   tracking/sync and Simkl enrichment ("More like this") — never as a metadata
   or browsing provider and never under Account — and links and unlinks for the
   selected profile only. Switching profiles shows that profile's link state.
9. **ACCT-SPLIT-09** On TV, the rail shows group labels, a **Profile** row and a
   **Switch profile** row; the remote walks the labels without stopping on them,
   Left returns to the rail row that opened a page, and Back from a page lands on
   that row.
10. **ACCT-SPLIT-10** On TV, Household PIN and Delete account are absent;
    Account & security opens read-only; Devices & sessions renames a device and signs out another one, has
    no **Sign out of all devices**, and Sign out keeps working.
11. **ACCT-SPLIT-11** Change password with a wrong current password shows
    **"That password is not correct."** and saves nothing; with a mismatch shows
    **"Passwords do not match."**; on success returns to Account & security with
    **"Password changed. Other devices stay signed in."**
12. **ACCT-SPLIT-12** Delete account is disabled until the typed username matches
    and the password is not empty; a wrong password or PIN fails without deleting
    anything; success clears the session and shows **"Your account was deleted."**
    on sign-in.
13. **ACCT-SPLIT-13** In local mode, Settings lists only the pages that do
    something on this device: the Account group holds **Add-ons**, **Source
    integrations** and **Change connection**, every page that needs a server is
    absent on every surface (including TV's **VOD matches** and **Playback
    gateways**), a group with no listed page shows no heading, no link to an
    absent page is drawn, TV's Add-ons page has no pairing card, and the Profile
    page offers the local profile PIN instead of a household PIN.
14. **ACCT-SPLIT-14** A failed load on Devices and on Parental controls keeps the
    page, shows one error line and a retry, and retrying recovers. When only one
    profile's limits or leave PIN status failed, that profile has its own **Try
    again**: pressing it shows **Loading…** in the same frame, a second press
    sends nothing, and the answer moves no other profile and closes nothing. An expired
    session from any row goes to sign-in with **"Session expired. Sign in again."**
15. **ACCT-SPLIT-15** On phone, Back from a sub-page returns to the list at the
    same scroll position with the same row visible; on tablet, desktop and web
    the rail stays visible and keeps the current row filled throughout.
16. **ACCT-SPLIT-16** From **Account › Source integrations**, an account
    session, `owner` or `member`, manages IPTV/Xtream accounts (multi-account add, status/expiry/streams info,
    content scopes, optional adult/XXX filtering, password replacement,
    sync/check, Live TV categories & lineup manager, eligible default live
    playlist and confirmed removal), M3U playlists and VIPTV Sources in one
    place. Saved server details and credentials never appear in the list or edit
    form. A session without write permission sees the stated read-only guidance;
    a connection requiring operator migration keeps its write actions disabled.
    Load, provider and sync failures keep the page available with mapped error
    copy and a retry path. TV Back returns focus to the **Source integrations**
    rail row.
17. **ACCT-SPLIT-17** A member filters and searches VOD matches, opens a title,
    saves its metadata ID and sees that row update without losing list
    position or filters. Empty, filtered-empty and failed-load states remain
    distinct. A save from a locked kids profile shows the restricted note; TV
    Escape returns focus to the title row and an empty list starts on Search.
18. **ACCT-SPLIT-18** A member registers and checks its own gateway, replaces
    or deletes it with confirmation, and grants or revokes another account's
    access. Another account's gateway shared with it shows **Shared with your
    account** or **Shared with all server accounts**, checks capacity, and has
    no change action. TV exposes the registering account's toggle and capacity
    check, and a `gateway_required` playback failure opens Gateways. Missing
    secret storage, load errors and gateway failures show their mapped copy and
    recovery action.
19. **ACCT-SPLIT-19** A member account session, by password and from a paired
    device, sets and removes its Household PIN, signs out one of its other
    devices and then all of its devices, and installs an add-on and a source
    integration, with no `owner_required` and no read-only note. Using another
    account's device, gateway, add-on or connection ID answers `404` and
    changes nothing.
20. **ACCT-SPLIT-20** A paired session gets **Add a device** on phone, tablet,
    desktop and web like a password sign-in, and approves a code.
21. **ACCT-SPLIT-21** On TV and tv-web, from the rail's first row, hold Down.
    Focus walks Profile, Playback, Account (ending on Sign out), This device,
    then About & Help, and stops on the last row; Back from About lands on the
    About rail row. On phone, scrolling to the end shows About and Help below
    every other group.
22. **ACCT-SPLIT-22** The server owner turns on **Share with all server
    accounts** on a gateway it registered; a member and an account registered
    afterwards list it with **Shared with all server accounts**, check its
    capacity and play through it. Turning it off asks **Stop sharing [gateway
    name]?**; afterwards a granted account keeps it and an ungranted one loses
    it at its next playback. A member never sees the switch, and a member's
    request with `share_with_all_accounts: true` answers `403 owner_required`.
    The setting survives a reload.
23. **ACCT-SPLIT-23** A member calling `GET /auth/accounts`,
    `GET /admin/devices`, `DELETE /admin/devices/:id` or `GET /auth/events`
    answers `403 owner_required`; the server owner's same calls succeed.
24. **ACCT-SPLIT-24** On a kids profile the household PIN has not unlocked,
    the Household PIN, device sign-out, gateway, add-on, source and match
    writes answer `403 parent_required`, each page shows **"Unlock parental
    controls or switch to an adult profile to change this."** and no write
    action, and **Sign out** of this device still works. After unlocking, the
    same writes succeed.
25. **ACCT-SPLIT-25** Against a server that omits `manage_own_account` and
    `manage_integrations`, a member sees the legacy read-only notes and no write
    actions, and the owner keeps every write.
26. **ACCT-SPLIT-26** On phone, tablet, desktop, web and TV, Devices & sessions
    shows **This device** in its own card above **Other devices**, ordered by
    last activity. Each row shows its platform icon, name, **[Platform] ·
    VIPTV [version]** and **Active [when] · Signed in [date], [time]**; a web
    sign-in from Chrome on Linux reads **Chrome on Linux**, never **Browser**.
27. **ACCT-SPLIT-27** Signing out and back in on the same installation leaves
    one row for it, with its custom name and a new sign-in time; two phones of
    the same model signed in to one account are two rows told apart by their
    times.
28. **ACCT-SPLIT-28** **Rename** on This device and on another row saves a 1–80
    character name that survives a reload on every layout. Blank or unchanged
    names cannot be saved, a failure keeps the typed name with its error line,
    and Cancel or Back changes nothing and returns focus to the row.
29. **ACCT-SPLIT-29** A member account renames its own devices and never sees
    another account's sessions; renaming another account's device ID answers
    `404`. On a kids profile the household PIN has not unlocked, **Rename** and
    every sign-out action are absent and the restricted note shows.
30. **ACCT-SPLIT-30** **Sign out all other devices** leaves only This device and
    its empty line; **Sign out of all devices** returns this device to sign-in.
    TV offers the first and not the second, and every TV sign-out confirmation
    opens on **Cancel**.
31. **ACCT-SPLIT-31** Loading shows one This device skeleton row and three Other
    devices skeleton rows; a failed load keeps the loaded rows with one error
    line and **Retry**; on TV, after a sign-out focus lands on the next row.
32. **ACCT-SPLIT-32** On phone, tablet, desktop, web and TV, Settings › This
    device › **Display** shows **Accent colour** with value **Silver** on a
    fresh install, and the choices list Silver first, then Amber, Coral, Mint,
    Periwinkle and Purple. Choosing Purple repaints toggles, progress and
    selected chips in the same frame, survives a restart, and Back returns
    focus to the Display row. A device that had stored Amber opens on Silver;
    one that had stored Mint keeps Mint.

### Account & security (ACCT-SEC)

1. **ACCT-SEC-01** On phone, tablet, desktop and web, **Account & security**
   opens one page with the groups Identity, Sign-in, Two-factor authentication
   and Recovery in that order, plus the server owner's Server group after
   Recovery; there is no separate Password row and no read-only identity page.
   On TV the same values show read-only with the phone-or-computer note, and
   Back returns to the rail row.
2. **ACCT-SEC-02** Changing the display name to `"  Ana  "` saves `Ana` without
   a step-up and shows it on the page, the Devices lead and the Delete account
   body; an empty value and 81 bytes keep **Save** disabled with their errors.
3. **ACCT-SEC-03** Changing the username to `Ana.B` shows `ana.b`, asks
   **Change your username?**, then step-up, then saves; existing sessions stay
   signed in and the next password sign-in works only with `ana.b`. A taken
   name shows **"That username is taken."**; a fourth change within 24 hours
   shows **"You've changed your username recently. Try again tomorrow."**
4. **ACCT-SEC-04** A sensitive write without step-up answers
   `403 step_up_required`; the dialog opens, a correct password (and code, with
   2FA on) re-sends the write once, and a second sensitive action within 5
   minutes opens no dialog. After 5 minutes the dialog opens again. Five wrong
   passwords in 15 minutes lock step-up for 15 minutes.
5. **ACCT-SEC-05** **Make new code** after step-up shows the code once;
   **Done** stays disabled until **I saved this code** is ticked; the old code
   fails at **Recover your account** and the new one succeeds. Reopening the
   page never shows the code again.
6. **ACCT-SEC-06** 2FA setup shows the QR code and the grouped key; a wrong
   code clears the field and keeps the step; the correct current code turns 2FA
   on. A setup left 10 minutes or given 5 wrong codes shows **"This setup
   expired. Start again."**
7. **ACCT-SEC-07** With 2FA on, password sign-in on web, phone, desktop,
   `/device` and TV issues no session until **Enter your code** accepts a
   valid code. Reusing the same code inside its window fails; 5 wrong codes
   return to the password panel with **"Too many incorrect codes. Sign in
   again."**; a challenge older than 5 minutes returns with **"This sign-in
   timed out. Enter your password again."**
8. **ACCT-SEC-08** Turning 2FA off requires the confirmation and a step-up with
   password plus code (or a passkey); the next password sign-in asks no code.
9. **ACCT-SEC-09** On web, **Add a passkey** registers a credential with user
   verification, names it **[Browser] on [OS]** unless renamed, and lists it
   with **Added [date] · Never used**; cancelling the browser prompt shows
   nothing and saves nothing; a second registration from the same
   authenticator shows **"This device already has a passkey for your
   account."**
10. **ACCT-SEC-10** **Sign in with a passkey** on web `ConnectScreen` and
    `/device` signs in without a username or 2FA code and updates the passkey's
    **Last used**; conditional autofill offers the same passkey from the
    Username field. A browser without `PublicKeyCredential` shows no passkey
    button and no errors. On an Android phone or tablet the button and the row
    sign in with the system sheet and keep a device session; cancelling leaves
    the page as it was; Android 8, a device without a password manager and every
    TV show no passkey action.
11. **ACCT-SEC-11** **Passkey-only sign-in** is disabled with **"Add a passkey
    first."** until a passkey exists. Turning it on needs the ticked checkbox
    and a passkey step-up (a password step-up is refused); afterwards every
    password sign-in answers `403 passkey_only` and shows the platform's
    passkey message, and the Password row reads **Off**.
12. **ACCT-SEC-12** With passkey-only on and one passkey, **Remove** is
    disabled with **"Turn off passkey-only sign-in to remove your last
    passkey."** and a direct `DELETE` answers `409 last_passkey_required`. With
    two, one can be removed.
13. **ACCT-SEC-13** Turning passkey-only off requires a new 12–256 character
    password and a passkey step-up; the old password does not work, the new one
    does.
14. **ACCT-SEC-14** Recovery with the recovery code on an account with 2FA,
    passkeys and passkey-only on sets the new password, turns 2FA and
    passkey-only off, removes every passkey, signs out other sessions and shows
    a new recovery code once.
15. **ACCT-SEC-15** Every write on the page follows [Roles](#roles): a member
    account and a paired session complete each one for their own account, a
    kids profile the household PIN has not unlocked gets the PIN step first,
    and another account's passkey ID answers 404 to rename and remove.
16. **ACCT-SEC-16** On phone, tablet, desktop and web the server owner sees
    **Allow new accounts** in the **Server** group of **Account & security**;
    on reads **"Anyone who can reach this server can create an account."**,
    off reads **"Nobody can create a new account on this server."**, and every
    client hides **Create account** while off. The switch flips in the same
    frame, reverts on a failed write with **"Could not change who can create
    accounts. Try again."**, and keeps focus. A member never sees the row or
    group; a member's `GET` or `PATCH` answers `403 owner_required`. On TV the
    owner sees the same value and note read-only.
17. **ACCT-SEC-17** Against a server without the passkey routes, a passkey
    request answering `404` shows **"This server doesn't support passkeys
    yet."**; the Passkeys and Passkey-only rows stay absent from **Account &
    security**.
18. **ACCT-SEC-18** On an Android phone or tablet the password manager can fill
    **Username** and **Password** and sign-in still waits for **Sign in**; a
    filled code waits for **Verify**. An accepted typed password brings up the
    system's save prompt without holding up the profile picker; a refused one, a
    cancelled code step and a recovery code or PIN bring up nothing. On a TV no
    field offers to fill or save anything.

## Superseded

- `M3Settings`, `T3Settings` and `D3SetGeneral` draw one flat list and put
  **Account** last with no group labels. Their geometry and type stand; their row
  lists are replaced by the five groups above.
- `W3Account`'s nav is titled **Account** and lists Profiles, Devices, Add-ons,
  Source integrations, Parental controls, Playback and Subtitles & audio. Its
  geometry, row shapes and destructive button stand; the nav is retitled
  **Settings** with the five groups, and Playback, Subtitles & audio and Parental
  controls move out of the account group.
- `Tv3SignOut` and `Tv3SetAbout` list Account, Profiles, Playback, Subtitles &
  audio, Add-ons, Source integrations, Display, Parental controls, About with no
  group labels. The rail gains the group labels, **Profile**, and **Switch
  profile** in place of **Profiles**.
- The earlier order Profile, Playback, This device, Account, with About and Help
  inside This device, is superseded. On web, desktop and iOS it left About and
  Help alone in This device, above every Account row.
- tv-web's rail at `ba41438` (`src/ui/Settings.tsx`): Profile (Switch profile,
  Manage profiles), Playback (Playback preferences), This device (Appearance,
  Watch on TV), Account (Addons, About VIPTV) and a **Sign out** row pinned to
  the rail's bottom. Its order, About VIPTV under Account and the pinned Sign
  out are replaced by the five groups above.
- The app's current `AccountSettingsSidebar` (web), `SettingsSidebar` (desktop,
  phone) and `TvSettingsSidebar` row lists are replaced. `DESIGN_GAPS`-style
  placeholder pages (**Notifications**, **General**) are not carried over.
- The earlier standalone **Account › Xtream connections** row and page are
  superseded and unified into **Account › Source integrations**, alongside M3U
  playlists and VIPTV Sources.
- The read-only identity page (**Name**, **Username**, **Role**) and the
  separate **Password** row in the Account group are replaced by
  [Account & security](#account--security-acct-sec-001).
- The issue text's "sign-in email" is corrected here: there is no email.
- The owner-only household writes of backend `04bcbfc` (Household PIN, device
  sign-outs, add-ons, source integrations, matches, gateways): [Roles](#roles)
  gives each account its own writes and keeps the owner role for server
  administration and gateway sharing.

## Unknowns

- No board shows group labels on phone, tablet, desktop or TV, or the Profile
  page. Their geometry is derived from the type roles and the surrounding board
  spacing and is marked above; a canvas board should follow.
- `W3Recovery`, `M3Recovery` and `D3Recovery` draw ten codes with email copy;
  the server holds one code and has no email. They stand for geometry and type
  only; [Recovery code](#recovery-code) defines the page.
- No board draws Account & security, the 2FA setup, the passkey list, the
  step-up dialog or the sign-in code step. Their geometry comes from the
  settings group, dialog, text field and device-row rules cited above; a
  canvas board should follow.
- `recovery_generated_at` does not exist for codes made before it is added;
  those rows read the note without a date.
- Passkeys in the iOS and desktop apps are a later release; until then those
  apps send passkey work to the browser.
- **No per-profile menu language exists** and the app has one string language, so
  the Language row covers audio and subtitles only.
- [Roles](#roles) and [Sharing with all server accounts](#sharing-with-all-server-accounts)
  have no implementation yet (backend#459, app#1440). No board draws the
  sharing switch or its dialog; they take the page's existing switch row and
  confirmation geometry.
- A gateway stays shared only while its registering account's role is
  `owner`. No route changes a role today, so this matters only once role
  changes exist.
- No route signs out every session but the current one, which **Sign out all
  other devices** needs (backend#463). Signing the rows out one by one is not
  atomic and is not the contract.
- Fire TV is told apart from other Android TV hardware only by the default name
  the app sends; `X-VIPTV-Client` reports both as `android-tv`. An iPad's
  `ios` client draws the phone icon.
- No board draws the proposed Devices & sessions page on any layout.
- No device evidence exists for the account page layouts. The unified Source
  integrations page and the baseline VOD matches and Playback gateways pages
  above have no device parity evidence.
