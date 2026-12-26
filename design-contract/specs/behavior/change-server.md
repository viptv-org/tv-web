# CHANGE-SERVER-001 — Change server

Status: **proposed** ([design#412](https://github.com/viptv-org/design/issues/412),
[app#2031](https://github.com/viptv-org/app/issues/2031)). Covers the KMP client
on phone, tablet, TV and desktop. The browser app belongs to the server that
served it and has no **Change server**.

## Intent

A server can move, be reinstalled or go away for good. The viewer must be able to
get to another one from any screen, without the old server's help, and must not
lose anything by trying.

## Where it is

| Place | Control |
|---|---|
| [Startup screen](startup-recovery.md) | **Change server**, from the start |
| [Offline banner, Downloads line and page state](offline.md#what-the-viewer-sees) | **Change server**, only for **Can't reach your server** |
| [Settings › Account](account-and-profile-settings.md) | **Change server**, the row above **Sign out**, always |
| Who's watching?, with nobody selected | **Change server**, also while managing |
| PIN page and **Edit profile** | **Change server** at the bottom, while the server can't be reached |
| **Name your profile**, for an account without a profile | **Change server** under **Next** |
| Its picture step | **Change server** beside the buttons, once saving has failed |
| Recovery code of a new account | **Change server**, once the code is saved and the app can't go on |

- With no network at all another server doesn't help, so the banner doesn't offer
  it. Settings still does.
- On TV the banner would cover the PIN, so the PIN page and **Edit profile** show
  only the button. It comes and goes with the same rule as the banner.
- When the server answers with an error, or with something that isn't VIPTV, the
  banner stays away. From a PIN page and **Edit profile** the way is then Back to
  Who's watching?; a viewer who already has a profile goes back from there to
  Home and Settings.
- A session that has ended can't be kept: the recovery code page then says **Return
  to sign in**.
- In local mode the Settings row keeps its name, **Change connection**, and its
  confirmation.

## What it does

- **Change server** opens the sign-in screen in the frame of the press. It asks
  nothing first, because nothing is given up yet.
- The heading is **Sign in to another server**. Under it stands what stays:
  - signed in to a server: **"You stay signed in to [server] until another server
    has signed you in."**, with "your server" when the address isn't known;
  - local mode: **"Your profiles and progress stay on this device. Nothing changes
    until another server has signed you in."**;
  - where the app has downloads, followed by **"Your downloads stay on this
    device for when you come back."**
  - on TV "this TV" takes the place of "this device".
- The last row is the way back: **Back to [server]**, **Back to this device** (TV:
  **Back to this TV**) in local mode, **Back to your server** when the address isn't known. Back on the
  sign-in choice does the same. On TV the screen opens on the sign-in choice, not
  on the welcome screen, with focus on its first row.
- The way back returns to the page the viewer left, in the same frame, still
  signed in and with the same profile. A server that was unreachable is asked
  again at once.
- **The old session ends only when another server has signed the viewer in.** A
  wrong address, a refused password, a server that doesn't answer, an answer that
  isn't VIPTV and a closed app all leave it alone: the message shows on the
  sign-in screen and the way back stays. An app closed halfway starts on the old
  server.
- When the new server has signed the viewer in, the app forgets the old
  session, its last profile, recent searches and the page to reopen. Downloads
  are never deleted. They [belong to the old server](downloads.md#one-server-one-profile):
  on the new one an adult profile sees only how much space they use, and they are
  listed again back on the old one.
- Local mode chosen on the sign-in screen (**Use without an account**) replaces a
  server session the same way.

## Kids profiles

The sign-in screen never opens anything the kids profile couldn't open before,
whichever way it was reached: **Change server**, **Sign out** or an expired
session (KIDS-SIGN-IN-001, proposed).

- While a kids profile is selected, or was the last one on this device, or the app
  can't tell, the sign-in screen offers neither **Use without an account** nor
  **Create account**: both would open a library without limits and without a
  password. Every way to sign in stays.
- The rule ends when somebody has signed in or the viewer has gone back to a
  profile that isn't a kids profile. Closing and opening the app doesn't end it,
  and neither does what the app forgets at the end of a session.
- A new install, and a device whose last profile wasn't a kids profile, offer
  everything. The browser client is not part of the rule.
- The way back returns to the same kids profile, never to **Who's watching?**.
- The household PIN isn't asked: only the server can check it, and it is the
  server that is gone.

## Acceptance

1. **CHANGE-SERVER-01:** on phone, tablet, TV and desktop, at a cold start and
   during a session, with no network, an unreachable server, a 5xx, a wrong
   certificate, an answer that isn't VIPTV, an expired session and a server that
   never comes back, and from every entry, profile and PIN screen, the viewer
   reaches the sign-in screen of another server with touch, keyboard and remote.
2. **CHANGE-SERVER-02:** after **Change server**, a malformed address, a server
   that refuses the password, one that never answers and the way back each leave
   the old session usable; the way back opens the page the viewer left.
3. **CHANGE-SERVER-03:** the app is closed on the sign-in screen after **Change
   server** and started again: it restores the old server.
4. **CHANGE-SERVER-04:** another server signs the viewer in: the old session is
   gone from the device and the old server can be signed in to again. Its downloads
   are still on the device: not listed on the new server, listed again on the old one.
5. **CHANGE-SERVER-05:** from a kids profile, the sign-in screen has no **Use
   without an account** and no **Create account**, and the way back opens the
   same kids profile.
6. **KIDS-SIGN-IN-01:** after **Sign out** from a kids profile, after a session
   that expired while one was open and after one that expired while the app was
   closed, the sign-in screen has neither button on phone, tablet, TV and
   desktop, also after a restart. After somebody signed in, and from any other
   profile, both are there.
7. **CHANGE-SERVER-06:** on TV every screen on the way has a focused control, and
   when the banner leaves while **Change server** has focus, focus returns to the
   page.
