# TRACK-CONSENT-001 — Consent and status for add-ons that receive watch activity

Status: **proposed**, owner-approved direction
([design#272](https://github.com/viptv-org/design/issues/272)). Blocks server
dispatch ([backend#418](https://github.com/viptv-org/backend/issues/418),
[backend#419](https://github.com/viptv-org/backend/issues/419)) and the client
follow-up ([app#1438](https://github.com/viptv-org/app/issues/1438)).

Source: the protocol and owner decisions recorded in
[`backend/docs/research/stremio-tracking-and-live.md`](https://github.com/viptv-org/backend/blob/main/docs/research/stremio-tracking-and-live.md)
and its issue drafts. The existing Add-ons inventory, profile enable switch,
read-only/permission rules and TV panel behavior remain
[ACCT-SPLIT-001](account-and-profile-settings.md#the-five-groups),
[ACCOUNT-INTEGRATIONS-01](integration-permissions.md) and
[ACCT-SPLIT-001 § Account](account-and-profile-settings.md#account).

## Intent

Some Stremio add-ons declare the `player` and/or `library` resource and receive
a copy of what the viewer does: playback `start`/`pause`/`stop` with position
and duration, and `libraryAdd`/`libraryRemove`/`watched`/`unwatched` events.
This is a third-party service receiving private viewing activity, and the
protocol itself carries no consent field. VIPTV therefore asks before installing
such an add-on, asks again when an upgrade adds or widens that access, keeps
consent strictly per profile, shows plainly when an add-on receives watch
activity, blocks it completely on kids profiles, and warns and pauses when a
linked native provider (Simkl) would duplicate the same activity.

Nothing in this spec claims tracking events are confirmed writes. Delivery is
best-effort and fire-and-forget; the UI never promises that an add-on saved or
recorded an event.

## What counts as a tracking add-on

An add-on is a **tracking add-on** when its fetched manifest declares a
`player` resource, a `library` resource, or both, in either string or object
form. An object-form resource carries `types` and `idPrefixes`; those fields
decide which items the add-on may hear about.

- The server projects the tracking capability and its per-resource `types` and
  `idPrefixes` from the manifest. Clients must not parse `resources` themselves
  or guess from the add-on's name.
- A tracking add-on may also declare `catalog`, `meta`, `stream` and
  `subtitles`. Those capabilities are separate: revoking or declining watch
  activity never removes or disables them.
- Installation is account-wide; watch-activity consent is strictly per profile.
  Installing an add-on, importing it from Stremio, or enabling it for a profile
  never grants consent for any profile.
- For the active profile the server reports one tracking status, whether the add-on
  now asks for consent again, and any matching linked native provider. Clients
  render from that status; they never infer "active" from an installed manifest,
  a prior profile's cache or a locally remembered checkbox.

## Per-profile tracking state

Each installed tracking add-on has one state for the active profile. When more
than one condition applies, the first matching row wins for the displayed badge
or label and for dispatch.

| Priority | State | When | Dispatch for this profile | Badge / label |
|---|---|---|---|---|
| 1 | **Kids blocked** | The active profile is a kids profile, whatever the add-on's installation, the profile switch, a household PIN unlock or another profile's consent | Never | **Off for kids profiles** |
| 2 | **Profile disabled** | The existing profile switch disables this add-on for the active profile | Off for every resource | **Off for this profile** |
| 3 | **Needs re-consent** | The add-on was previously consented for an older tracking scope and its manifest now newly declares `player`/`library` or expands the tracking scope | Off for `player` and `library` alike | **Watch activity paused** |
| 4 | **Native overlap paused** | A matching native provider (Simkl) is linked for this profile and the viewer has not explicitly turned this add-on's tracking dispatch on for the overlap | Off for `player` and `library` | **Off — Simkl is linked** (provider name substituted; pattern in `copy.md`) |
| 5 | **Not sharing** | The viewer never allowed watch activity for this profile, revoked it, or an import installed the add-on without consent | Off for `player` and `library` | **Not sharing watch activity** |
| 6 | **Active** | The add-on is installed and enabled for this profile, the profile is not a kids profile, consent covers the current manifest scope, and the native-overlap gate is satisfied when a provider overlaps | On for matching `player` and `library` events only | **Receives your watch activity** |

A badge or label is always shown for a tracking add-on whenever the add-on is
listed or opened for a profile; the list must not leave an installed tracking
add-on looking like an ordinary catalog add-on. A profile that has not consented
yet is visibly **Not sharing watch activity**, never implied to be sharing
because another profile consented.

## Install, upgrade and re-consent

### Install consent

In the add-on install form, after the manifest validates and whenever the
manifest declares `player` and/or `library`:

1. Show a **Watch activity** consent block before the install action, with the
   exact copy in `copy.md` § Watch-activity tracking add-ons.
2. Render a checkbox labelled **Allow this add-on to receive what this profile
   watches**. It is unchecked by default on every install, reopen, retry,
   profile switch and manifest change. It is never pre-selected or remembered
   from a previous install.
3. Keep **Install** disabled while that checkbox is unchecked. Show the disabled
   hint **Allow watch activity first to install this add-on.** while that is the
   only thing blocking installation. Checking the box enables **Install**; the
   existing validation, duplicate-URL and pending **Installing…** states are
   unchanged.
4. On install, the server stores the account add-on and records consent for the
   installing profile only, for the exact current tracking scope. Other
   profiles of the account receive no consent; each sees **Not sharing watch
   activity** and must allow it for themselves before any event is sent.
5. Cancelling, closing, dismissing the sheet/dialog/panel, switching profile or
   account, changing the URL, or receiving a different manifest clears the
   checkbox. A failed install with the same manifest keeps the form open with
   the existing inline error and does not silently grant consent.
6. An add-on whose manifest declares neither `player` nor `library` shows no
   consent block and installs exactly as before.

### Kids profiles at install

A kids profile can never grant watch-activity consent. On a kids profile the
install form replaces the checkbox with **Watch activity isn't shared from kids
profiles.** and keeps **Install** disabled for a tracking add-on, so a kids
profile cannot create a new tracking-add-on installation from its own session.
An adult profile on the same account can still install the add-on account-wide;
the kids profile then sees it with **Off for kids profiles** and its non-tracking
capabilities working. A locked kids profile also keeps the existing
`manage_integrations` / parent restrictions and read-only note.

### Upgrades and manifest refreshes

The server compares each refreshed manifest's tracking scope with the scope the
profile consented to:

- **Scope expands** (newly adds `player` or `library`, adds a resource to an
  existing tracking manifest, adds a `types` value, or adds or broadens
  `idPrefixes` for a tracking resource): every profile whose consent covered the
  older scope moves to **Needs re-consent**. The add-on remains installed and
  every other capability keeps working; all `player` and `library` dispatch for
  that profile stays off until the viewer allows the new scope. Profiles that
  had never consented stay **Not sharing watch activity**, not paused, and must
  allow the current scope once.
- **Scope is unchanged or narrows** (for example a version bump, rename,
  catalog change, removing a type or an `idPrefix`): no re-prompt. Existing
  consent remains valid; dispatch follows the narrowed scope automatically.
- **Tracking is removed completely**: the tracking badge and section disappear
  and stored tracking consent for the add-on is cleared. If a later manifest
  adds tracking again, treat it as a new scope: ask again, never reuse the old
  consent.

The upgrade surface is non-blocking: the add-on list row carries **Watch
activity paused** and opening the add-on details shows why. The details block
shows the upgrade line from `copy.md` (newly adds tracking or expands scope),
the required checkbox unchecked by default, and a primary **Allow watch
activity** (newly adds tracking) or **Allow again** (expands scope) action that
stays disabled until the box is checked. Success moves that profile to
**Active** and restores dispatch for the new scope; leaving without allowing
keeps the add-on installed with tracking paused for that profile. Each profile
re-consents independently. If the manifest refreshes while details are open and
changes the scope, a grant for the stale scope is rejected and the details
refresh to the current scope before enabling anything.

## Per-profile management and revocation

**Settings › Account › Add-ons** owns viewing and changing tracking consent for
the active profile. The add-on list row always shows the status badge/label
from the table above. Tapping or clicking the row body (outside its existing
switch and actions) opens add-on details:

- **Phone and tablet:** bottom sheet with the add-on title and existing overlay
  rules.
- **Desktop and web:** centred 460 dialog with the existing overlay rules.
- **TV:** the existing hold-OK **Manage [Addon]** panel is the add-on details
  surface; it carries the status badge and the tracking action reachable by the
  D-pad. OK on the row keeps its existing enable/disable meaning.

Add-on details shows the add-on name, its existing actions where applicable, and
a **Watch activity** section containing:

- the status badge/label;
- for a profile that can change it, the control described below;
- the native-overlap warning when a matching provider is linked;
- the kids-profile note when the profile is a kids profile;
- the upgrade explanation and re-consent control when **Watch activity
  paused**;
- an inline error if a change fails, with **Retry** where it can help.

### Toggling and revoking

On a non-kids profile without a matching native provider, the Watch activity
section has one switch labelled **Allow this add-on to receive what this profile
watches**, with the note **Sends this profile's playback and My List activity to
[Addon].** Turning it on grants consent for the current manifest scope and
starts dispatch for this profile; turning it off immediately revokes consent for
this profile.

- The switch follows the shared instant-feedback rule: the new state, label and
  badge draw optimistically in the frame of the action, and a failed write
  reverts to the last confirmed state and shows **Couldn't change watch activity
  sharing. Try again.** with **Retry**. A refused write shows the reason without
  **Retry**. When the add-on's scope changed on another device, the switch shows
  the current state and **Retry** sends the viewer's choice again
  ([REFUSED-WRITE-001](../../viptv-design-system/components.md#9-feedback)).
- On accepted revocation the server stops `player` and `library` dispatch for
  that profile and add-on, and discards queued-but-unsent events for that
  profile and add-on. Events already in flight cannot be recalled. Nothing is
  retried or confirmed.
- Revoking tracking consent does not uninstall the add-on, does not disable it
  for the profile, and does not affect its catalog, meta, stream or subtitle
  capabilities. Other profiles keep their own consent.
- The existing profile enable switch is separate. Disabling the add-on for the
  profile stops every capability including tracking dispatch and shows **Off
  for this profile**. The stored consent is retained; re-enabling the add-on
  resumes **Active** only if consent for the current scope is still valid and
  no overlap gate is closed. Revoked or never-granted consent stays **Not
  sharing watch activity** after re-enabling.
- Uninstalling the add-on removes it and deletes its stored per-profile consent
  for every profile. Dispatch stops at once and queued events are discarded. A
  later reinstall is a fresh install and asks for consent again for the
  installing profile only.

### Profile, account and stale responses

Every tracking status, badge, toggle and details view belongs to the active
profile and account. Switching profile or account updates them to the new
profile's server-reported state before any control becomes usable; while the
new state loads, show the existing loading state without a prior profile's
**Receives your watch activity** badge or an enabled consent switch. Late
responses for a replaced profile, account or add-on record are dropped and can
never enable or revoke another profile's consent.

## Kids profiles (owner decision)

Any profile flagged as a kids profile **never** sends `player` or `library`
events, even when the add-on is installed on the account, enabled for that
profile, consented on another profile, imported from Stremio, or the household
PIN has unlocked the session.

- The server enforces the kids fence at dispatch time, independently of stored
  consent. A stored consent record from before a profile became a kids profile
  does not bypass it.
- The add-on remains listed and its catalog, meta, stream and subtitle
  capabilities keep working.
- The row badge and details show **Off for kids profiles**.
- The details section shows **Watch activity isn't shared from kids profiles.**
  and offers no watch-activity switch or re-consent action on a kids profile.
- A locked kids profile keeps the existing read-only page note and cannot
  install or change anything. An unlocked kids profile still cannot grant
  watch-activity consent and sees Install disabled at a tracking add-on's
  install form.

## Native provider overlap (owner decision)

When the active profile already has the same provider linked natively — Simkl
under **Profile › Linked services** today — and the installed add-on targets
that provider for tracking, the server reports the overlap and the client shows
a warning. The match comes from the server's provider/add-on identity, never
from matching the add-on's display name.

- **At install:** show **Simkl is already linked for this profile.** with the
  explanatory body from `copy.md`. The required install checkbox is still
  unchecked and required. In addition, a second checkbox **Send watch activity
  to this add-on as well** is shown unchecked by default. Checking only the
  required box installs the add-on with tracking dispatch **off**; the
  Simkl-linked default wins so there is no double-dispatch. Checking both boxes
  is the explicit opt-in and starts dispatch after install.
- **Default when overlap exists:** the add-on stays off for tracking dispatch
  and shows **Off — Simkl is linked** (or the linked provider's name) in the
  list and details, even if consent for the add-on was recorded. Its
  non-tracking capabilities still work. No `player` or `library` events are
  sent while the overlap gate is closed.
- **Turning it on later:** in add-on details the Watch activity section keeps
  the overlap warning and uses the switch **Send watch activity to this add-on
  as well** (off by default). Turning it on is the explicit opt-in: it grants
  consent for the current scope if needed, opens the overlap gate and moves the
  profile to **Active**. The details keeps a reminder that both services
  receive the activity; the list badge becomes **Receives your watch activity**.
  Turning the switch off closes the overlap gate and returns to **Off — Simkl
  is linked**, stopping dispatch without uninstalling or changing other
  capabilities.
- **Linking the provider later:** if a profile links Simkl natively while a
  Simkl tracking add-on was already active, the server closes the overlap gate
  and stops dispatch; the list and details move to **Off — Simkl is linked** with
  the warning, and the viewer must explicitly turn **Send watch activity to this
  add-on as well** on before events resume.
- **Unlinking the provider:** removing the native link removes the overlap
  warning and gate. The add-on's stored watch-activity consent applies again; if
  consent was never granted it stays **Not sharing watch activity**.

## Surfaces, input and accessibility

The same words, states and actions appear on phone, tablet, desktop, web,
Android TV, browser/webOS/Tizen/Vizio TV and Roku TV; geometry follows the
existing Settings and Add-ons layouts.

- **Phone, tablet, desktop, web:** the install consent block sits in the install
  form; the row badge sits under the add-on name; add-on details opens from the
  row body as above. Checkboxes and switches are ordinary accessible controls:
  label as accessible name, the explanatory line as description, warning and
  error lines announced (`role=alert` for errors), pending state named on the
  acted control, and no toggle without a tap, click, Enter/Space or pointer
  equivalent. Focus opens in the opened details overlay and returns to the row
  that opened it on close, Cancel, Escape, scrim or Back.
- **TV:** rows keep the existing OK enable/disable behavior and hold-OK **Manage
  [Addon]** panel. The badge is visible in the list row and inside the Manage
  panel but is never a focus stop. The install consent checkbox (and the
  overlap opt-in checkbox when present) is a D-pad focus stop before the
  disabled **Install** action: OK toggles it, Back/Cancel leaves without
  installing, and focus returns to the URL field/install control as the form
  already does. In the Manage panel the tracking action is a focus stop:
  **Allow watch activity** when off, **Allow again** when paused,
  **Allow watch activity anyway** when the overlap gate is closed, and **Turn
  off watch activity** when active; OK performs it with **Saving…** on the
  action and focus kept in the panel, and the action wraps onto the panel's
  action rows per DIALOG-TV-ACTIONS-001. Back returns focus to the add-on row
  that opened the panel. Long-press, repeat and hold do nothing in these
  controls beyond the existing TV hold-OK panel trigger.
- **Read-only and permission gates:** installing, granting, re-consenting,
  toggling and revoking follow `manage_integrations` and the parent/PIN check
  exactly like the existing add-on writes ([ACCOUNT-INTEGRATIONS-01](integration-permissions.md)).
  A session without write permission, or a locked kids profile, still sees the
  badge and the current state but no active consent control or install action,
  and the page keeps its existing read-only note. A failed inventory request
  keeps the existing rows and error state; it is never shown as an empty list.
- **Accessibility of the badge:** the visible badge/label text is the
  accessible status; the add-on row's accessible name or description includes
  it without adding a focus stop. It never ellipsizes; long add-on names and
  localized longer labels wrap the row or panel taller on narrow phones
  (360–390 dp) and short TV/desktop windows.

## Server dispatch fences

The server owns these checks and enforces them on every event, independently of
what the client last showed:

- Send a `player` event only when the add-on is installed, enabled for the
  profile, the profile is not a kids profile, consent is granted for the current
  manifest scope, the add-on does not need re-consent, any linked native-provider
  overlap gate is open, the item matches the `player` resource's `types` and
  `idPrefixes`, and the add-on has not been removed.
- Send a `library` event under the same fences for a `library` resource match.
  Batch episode `videoId` lists at most 100 and omit `videoId` for whole-title
  marks; imports and background repair emit no events.
- Re-check the fences at dispatch time, not only when an event is enqueued. When
  consent is revoked, the profile turns kids, the add-on is disabled or
  removed, or an overlap gate closes, discard queued-but-unsent events for that
  profile and add-on. Do not retry or confirm delivery, and discard queued
  events when a profile's add-on scope narrows.
- Consent writes are scoped to the active profile and an installed add-on, and
  require the existing integration-write authority. Stremio import may install a
  tracking add-on account-wide but grants no watch-activity consent to any
  profile.

## Copy and components

Exact strings are in [copy.md § Watch-activity tracking add-ons](../../viptv-design-system/copy.md#watch-activity-tracking-add-ons-track-consent-001).
Badge, checkbox, row and details component rules are in
[components.md § 3](../../viptv-design-system/components.md#3-badges-and-indicators),
[§ 4](../../viptv-design-system/components.md#4-inputs),
[§ 5](../../viptv-design-system/components.md#5-selection-and-settings-rows) and
[§ 8](../../viptv-design-system/components.md#8-overlays) under
TRACK-CONSENT-001.

## Acceptance

Scenarios use the active profile unless stated otherwise. `player` and
`library` events are observed at a fake add-on endpoint.

1. **TRACK-CONSENT-01 — Install requires explicit allow.** Fetch a manifest
   with `player` and/or `library`. The Watch activity block and unchecked
   checkbox appear; **Install** is disabled with **Allow watch activity first to
   install this add-on.** Check it: **Install** enables. Install succeeds and
   the installing profile's row and details show **Receives your watch
   activity**; playback and library actions send matching events.
2. **TRACK-CONSENT-02 — Ordinary add-ons unchanged.** A manifest with only
   catalog/meta/stream/subtitles shows no Watch activity block, no badge, and
   installs with **Install** enabled as today.
3. **TRACK-CONSENT-03 — Consent is per profile.** Grant on profile A, then
   switch to profile B on the same account. B shows **Not sharing watch
   activity**, its switch is off and no events for B reach the add-on. Allow on
   B independently; A and B each send only their own activity, and revoking on B
   never changes A.
4. **TRACK-CONSENT-04 — Revoke without losing other capabilities.** With
   playback and library events arriving, turn the Watch activity switch off.
   The badge changes immediately to **Not sharing watch activity**, queued
   events are discarded, and later playback, My List, watched/unwatched,
   catalog, stream, meta and subtitle requests behave normally with the add-on
   still installed and enabled. Turning the switch on again resumes events.
5. **TRACK-CONSENT-05 — Uninstall revokes completely.** Remove the add-on.
   All profiles' stored consent is deleted, queued events are discarded, and
   reinstalling asks for consent again with the checkbox unchecked; an old
   consent cannot be revived.
6. **TRACK-CONSENT-06 — Upgrade adding tracking asks again.** Upgrade an
   installed non-tracking add-on so its manifest now declares `player` or
   `library`. Its row shows **Watch activity paused**, dispatch sends nothing,
   other capabilities still work, and details shows the upgrade explanation,
   unchecked checkbox and disabled **Allow watch activity**. Allowing resumes
   events; leaving it keeps the add-on installed and paused. A profile that
   never consented shows **Not sharing watch activity**, not paused.
7. **TRACK-CONSENT-07 — Scope expansion asks again.** A consented add-on's
   refreshed manifest adds `library`, adds a type, or adds/broadens an
   `idPrefix`. Its profile moves to **Watch activity paused**, both `player`
   and `library` dispatch stop, and the checkbox is required again before
   **Allow again** enables. A version/name/catalog-only change or a narrowing
   scope (removing a type/idPrefix) does not re-prompt, and dispatch follows the
   narrower scope. Removing tracking hides the section and clears consent so a
   later re-add asks again.
8. **TRACK-CONSENT-08 — Kids profiles never send.** Install a tracking add-on
   from an adult profile and consent there. On a kids profile the row and
   details show **Off for kids profiles** and **Watch activity isn't shared from
   kids profiles.**; playback and library actions send no events for that kids
   profile even after household PIN unlock, profile enable, or a stored consent
   made before the profile became kids. The add-on's catalogs and streams still
   work. At a tracking add-on's install form on a kids profile, **Install** is
   disabled with the kids note. A locked kids profile also keeps the existing
   read-only note and no write controls.
9. **TRACK-CONSENT-09 — Simkl overlap defaults off.** On a profile with Simkl
   linked, the install form shows **Simkl is already linked for this profile.**
   The required checkbox is still required; the separate **Send watch activity
   to this add-on as well** checkbox is unchecked by default. Installing with
   only the required box shows **Off — Simkl is linked** in the list and details
   and sends no events; the add-on's non-tracking capabilities work. Turning the
   overlap switch on in details is the explicit opt-in, starts events and shows
   **Receives your watch activity** plus the both-receive reminder. Turning it
   off stops events and returns to **Off — Simkl is linked**.
10. **TRACK-CONSENT-10 — Simkl overlap explicit opt-in at install.** With Simkl
    linked, check both boxes at install. After install the badge is **Receives
    your watch activity**, events are sent, and details keeps the reminder that
    the same activity is sent to both services. Cancelling or changing the URL
    resets both checkboxes to unchecked.
11. **TRACK-CONSENT-11 — Linking Simkl later pauses dispatch.** Link Simkl for a
    profile whose Simkl tracking add-on is active. Events stop immediately,
    queued events are discarded, and the row/details show **Off — Simkl is
    linked** with the warning until the viewer explicitly turns **Send watch
    activity to this add-on as well** on again. Unlinking Simkl removes the
    warning and gate and applies the stored consent.
12. **TRACK-CONSENT-12 — Badge appears in list and details with exact states.**
    For active, not sharing, paused, profile disabled, kids blocked and
    overlap-paused states, the add-on list row and details/Manage panel show the
    exact label from `copy.md`: **Receives your watch activity**, **Not sharing
    watch activity**, **Watch activity paused**, **Off for this profile**, **Off
    for kids profiles**, **Off — Simkl is linked**. The badge is non-interactive,
    never truncates, wraps rows taller at 360–390 dp and is included in the
    row's accessible name without an extra focus stop.
13. **TRACK-CONSENT-13 — Profile enable switch is separate.** Disable the add-on
    for the profile: all capabilities and tracking stop and the label reads
    **Off for this profile**. Re-enable with valid consent: tracking resumes
    **Active**. Re-enable after revocation or no consent: label stays **Not
    sharing watch activity** and no events are sent.
14. **TRACK-CONSENT-14 — Save failure reverts safely.** Make the consent write
    fail. The optimistic switch/badge change reverts to the last confirmed
    state, the inline error reads **Couldn't change watch activity sharing. Try
    again.** with **Retry**, and no event fence changes on the server. A retry
    that succeeds updates the state. When the server refuses the write, the line
    gives the reason and has no **Retry**.
15. **TRACK-CONSENT-15 — Stale and replaced profile state is dropped.** Switch
    from a consented profile to another profile while the inventory or write is
    still in flight. The previous **Receives your watch activity** badge and
    enabled switch never appear for the new profile; loading is neutral, late
    replies are dropped, and the new profile's own state is shown and enforced.
16. **TRACK-CONSENT-16 — Imports and background work stay silent.** A Stremio
    import that installs a tracking add-on creates no consent for any profile
    and emits no `player` or `library` events; every profile shows **Not sharing
    watch activity** (or **Off for kids profiles**). Imported history,
    background repair and replayed progress never fan out tracking events.
17. **TRACK-CONSENT-17 — Phone, tablet, desktop and web surface.** On each
    layout the install form enforces the checkbox-gated Install, the list row
    shows the badge, the row body opens the details sheet/dialog with the
    current state/toggle/warning/error, and close/Back/Escape/scrim restores
    focus to the row. Long labels wrap at 360–390 dp with no horizontal scroll
    or truncation.
18. **TRACK-CONSENT-18 — TV D-pad and read-only rules.** On TV, D-pad reaches
    the install consent checkbox (and overlap opt-in when present), OK toggles
    it, Install stays disabled until required consent is checked, Back cancels
    and restores focus. The row badge is visible but not focusable; OK on the
    row retains enable/disable, hold-OK opens **Manage [Addon]** where the
    tracking action is a D-pad focus stop with pending **Saving…** and focus
    kept in the panel, and Back returns focus to the row. A locked kids profile
    or session without `manage_integrations` sees the badge/state and the
    existing read-only note with no install/consent/revoke action. No hidden
    long-press or repeat action grants or revokes consent.
19. **TRACK-CONSENT-19 — Read-only and failed inventory.** A session without
    write permission sees the current badge and state but cannot install,
    allow, re-consent or revoke; a failed inventory request shows its error/retry
    and never misreports the add-on as having no tracking capability.
20. **TRACK-CONSENT-20 — Delivery is best effort.** After any allowed action,
    the UI never shows a delivery confirmation, retry prompt or failure notice
    for a tracking event; failed add-on requests are lost by design and do not
    change consent state.
