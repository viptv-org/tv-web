# SETUP-001 — Account and profile setup on every device

Status: **proposed**, owner request 2026-12-15
([app#1490](https://github.com/viptv-org/app/issues/1490)):

> making accounts on devices it doesn't seem like they have the proper flow for
> like picking Avatar and username stuff like we have a bunch of icons that they
> can choose from we need to make sure that that setup flow is the same when
> every single device and very thorough with like you know choosing from a
> multitude of a lot of different icons and such

Source: six audits on app#1490 (design and backend, phone, tablet and desktop,
web, Android TV, tv-web), against app `edge` 0d0acfeb, backend `5d0d342`,
tv-web `1333303` and design `d00b983`.

## Intent

A new viewer creates an account, names their first profile and picks its avatar
from the full catalog in one guided flow. The flow has the same steps on every
device: phone, tablet, desktop, web, Android TV, browser/webOS/Tizen/Vizio TV
and Roku. Nobody lands on an empty **Who's watching?** or on a profile with a
silent default face. A profile added later goes through the same name and
avatar steps.

## The flow

Each step is one screen, and Back returns to the previous step. The steps, in
order:

1. **Create account**: the fields **Username**, **Display name**, **Password**
   and **Confirm password**, with the rules and copy of copy.md §Create account
   and recovery. A taken username reads "That username is unavailable. Choose
   another." on the Username field, and focus returns to that field.
2. **Save your recovery code**: the code, **Copy** (on devices that have a
   clipboard), and the required check **I saved my recovery code**, then
   **Continue**. Back is disabled because the account already exists.
3. **Name your profile**: one **Name** field, prefilled with the display name,
   then **Next**.
4. **Choose an avatar**: the avatar picker (below) as a full step, with **Done**,
   and **Skip** keeping the default avatar.
5. **Home** opens on the new profile.

Steps 3 and 4 are the **profile steps**. They also run, without steps 1 and 2:

- whenever a signed-in client reads `profile_setup_required: true` from
  `/auth/me`. That covers an account created on another device, a paired TV,
  and imported or migrated profiles that aren't yet `presentation_complete`.
  For an incomplete existing profile, step 3 is prefilled with its name.
- for **Add a profile**, which replaces the name-only dialog.
- for local mode (Use without an account) on first run, instead of a silent
  "Default" profile.

## Where account creation happens

Every client creates accounts in-app while the server's `registration_enabled`
is true. When it is false, **Create account** is hidden and nothing replaces it.

- **Phone, tablet, desktop and web:** **Create account** opens step 1 in the app.
  It never leaves for the browser.
- **TV** (Android TV, browser/webOS/Tizen/Vizio, Roku): **Create account** offers
  **Use your phone** and **Use the remote**. **Use your phone** shows a QR code
  and address that open step 1 on the phone. When the phone finishes step 2,
  the TV is signed in through the pairing it showed, and the TV runs the
  profile steps. **Use the remote** runs step 1 with the TV keyboard.
- Accounts made in a client are `member` accounts. The server owner is still
  made with the server CLI.

## Avatar picker

One picker on every layout, titled **Choose an avatar**. It is opened from the
setup step, **Add a profile**, Edit profile and Settings › Profile.

- **Header:** "[N] avatars. Pick a world, then pick your character." N is
  counted from the catalog in use (624 today), never written down.
- **Worlds:** one chip per world, in catalog order.
  - Phone and TV: one row that scrolls sideways, with a fade on the edge that
    has more chips past it.
  - Tablet, desktop and web: the chips wrap.
  - Moving onto a chip shows its world.
- **Grid:** 15 avatars per page on phone, 18 elsewhere. **Previous** and
  **Next** wrap around, with "[World] · [page] / [pages]".
  - Named characters show their name as a caption under the tile on every
    layout: one line, ellipsized, secondary text, the tile's own accessible
    name. On TV the pager reads "[Name] · [page] / [pages]" while one has
    focus. Generated worlds have no caption and keep "[World] [position]" as
    the accessible name.
  - Captions take their height from the tiles, so the grid still fits above
    the pager.
  - The selected avatar carries the check badge.
  - The picker opens on the selected avatar's world and page, with focus on it.
  - With no choice yet, it opens on the default avatar's world, with the
    default marked.
- **Fit:** chips, grid and **Previous**/**Next** all stay visible at 360 × 640
  phones and 1024 × 560 windows. Tiles shrink to fit and the page never scrolls.
- **Choosing an avatar:**
  - In the setup step and Add a profile, a pick marks the tile and **Done**
    saves it.
  - From Edit profile and Settings › Profile, a pick saves at once and closes
    the picker, with the change shown in the same frame.
- **D-pad and arrow keys:**
  - Arrows move within the grid.
  - Left from the first column and Right from the last go to the previous or
    next page, with focus on the same row.
  - Up from the top row goes to the chip of the current world.
  - Down from the bottom row goes to **Next**.
  - On chips, Left and Right move between worlds and Down returns to the grid.
  - OK or Enter picks. Back or Escape closes the picker or returns to the
    previous step.
- **Tab order:** the chip row, the grid and the pager are one Tab stop each,
  with arrows moving inside each stop.
- **Pointer and touch:** hover and click or tap. On touch, a sideways swipe on
  the grid changes page.
- **Images:** they come from the client's bundled catalog, or from the VIPTV
  server's own origin. Never from a third-party host.

## Default avatar

A profile without a choice uses the catalog's default avatar: the first avatar
of the first generated world (Creatures #1). Every client and the server draw
that same image. The server never picks a random seed, and `avatar_url` never
points off the server.

## Copy

Each surface's copy is in copy.md §Account setup.

## Acceptance

- On each client, a new account goes from **Create account** to Home through
  steps 1–5 with nothing skipped. Afterwards the profile has the chosen name
  and avatar on every other client.
- A paired TV, signed in to an account with no profiles, runs the profile
  steps before **Who's watching?**.
- **Add a profile** runs steps 3–4 on every client.
- Arrow keys and the D-pad reach every chip, tile and pager control with no
  pointer. A test walks grid → chips → grid → **Next** on TV and desktop.
- At 360 × 640 and 1024 × 560 the whole picker is visible without scrolling.
- No client or server response loads an avatar from a third-party host.
