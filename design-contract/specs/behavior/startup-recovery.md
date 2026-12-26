# STARTUP-RECOVERY-001 — Startup session-restore recovery

Status: **shipped**, except where marked. The quiet retries and **Try again** are
in app `1900359fb` ([app#563](https://github.com/viptv-org/app/pull/563)), the
reason on the startup screen in `ccdfcf68a`
([app#1203](https://github.com/viptv-org/app/issues/1203)) and the [retries by
itself](#retries-by-itself) on devices with downloads in `988814fe8`. Proposed:
the same retries on every other client with a startup screen
([app#1814](https://github.com/viptv-org/app/issues/1814)). Source:
`state/ControllerSession.kt` (`restore`, `retryStartup`),
`state/ControllerFreshness.kt` (return to the app), `App.kt`,
`features/entry/StartupScreen.kt`, `features/entry/TvSplash.kt` and
`features/entry/ConnectScreen.kt`. No canvas board defines these states; the
geometry below is the implementation's, and the copy is normative.

## Intent

A launch can come before the device's network is back, or while the server
restarts after an update. That must not cost the viewer a sign-in or an app
restart: the outage is retried quietly, then explained where the viewer already
is, and the app carries on by itself once the server answers.

## The recovery state

- **Entry:** a cold launch restores the saved remote connection by refreshing
  its session (`restore()`). The app is on the startup screen; nothing about the
  failure is shown yet.
- **Quiet retries:** when that refresh fails with a transport error (the
  network or the server is unreachable) or a **5xx** server response, the failed
  connection is released and the refresh is retried after **1 s, 2 s and 4 s**,
  still on the startup screen: four attempts in all. Every attempt builds a
  fresh connection, so no failed client is reused.
- **Settle with a reason:** if every attempt fails, the startup screen stays. The
  reason takes the place of **Getting VIPTV ready…**, with **Try again** and
  **Change server** under it, and the saved session is kept
  (`startupRetryable`). The browser has no such screen: its sign-in form shows
  the reason and **Try again**.
  - Transport failure shows **"Could not reach your server. Check the
    connection and try again."**
  - A 5xx shows the server's own message (for example **"The server could not
    complete this request."**).
- **Devices with downloads** open Downloads offline instead, sooner than the
  quiet retries end; [OFFLINE-001](offline.md#when-the-app-is-offline) owns that
  start.
- **The device is slow to open the saved sign-in** (proposed): after **4 s**
  without an answer from its secure storage the startup screen gives the reason
  **"Your saved sign-in is taking longer than usual to open."** with the same
  actions, network or not. No download is listed, because nobody knows yet whose
  they are. The read goes on: when it answers, the launch continues by itself as
  if it had answered at once. **Try again** reads again. The browser has no such
  wait.
- **Expired session:** a 401 whose session has expired makes exactly one attempt
  and goes straight to sign-in with **"Session expired. Sign in again."**, never
  retried, with no **Try again**.
- **Other non-5xx server response** (for example a rate limit): not retried
  quietly; the server's message shows at once and the saved session is kept, so
  **Try again** is still offered.
- **Unparseable answer** (a proxy or captive portal answering something that is
  not VIPTV's JSON): treated like a transport failure everywhere in this spec;
  the saved session is never cleared.

## Retries by itself

Every client with a startup screen (phone, tablet, TV and desktop, not the
browser's form) keeps trying after it has settled, with nothing for the viewer
to press. Shipped where the app has downloads; proposed elsewhere
([app#1814](https://github.com/viptv-org/app/issues/1814)).

- One attempt after **2, 4, 8 and 15 s**, then every **30 s**, until the session
  is restored. A success opens the app exactly as a normal launch does.
- An attempt is invisible: the reason, **Try again** and **Change server**
  stay in place and usable, focus does not move and the screen never flashes
  back to **Getting VIPTV ready…**. A later failure with another cause only
  changes the reason.
- A signal that the network is available, and a return to the app, start an
  attempt at once.
- Nothing is tried while the app is in the background, or after an answer that
  needs the viewer: an expired session, or a saved address the app refuses.
- **Try again** and **Change server** end the waiting attempt; two restores
  never run at once.

## Try again

- Present only when a failed launch left the saved session retriable: a
  transport, 5xx or other server failure that showed the reason, and no viewer
  action has retired it. **`Try again`** re-runs `restore()` and returns the
  startup screen to **Getting VIPTV ready…**; a success reaches Home without a
  sign-in and the action retires.
- A press while a restore from **Try again** runs dispatches nothing.
- **Any viewer action** (sign-in, local mode, changing the server) retires
  **Try again**; the way back from **Change server** brings it back. One action never retries the saved session behind another.
- **Return to the app:** the launch's own start is not a return and retries
  nothing. A genuine return, after the app was stopped with the saved session
  still retriable, retries it by itself on every client, the browser included.

**Update** ([AND-APP-UPDATE-001](app-updates.md#sign-in-and-startup-screens),
proposed): with the reason showing, the screen also offers **Check for updates**, so
an app that is too old for its server, or whose server is gone, can still update. A
check leaves the reason, the other actions and the waiting attempt alone.

**Change server** opens the sign-in screen and keeps the saved session until
another server has signed the viewer in
([CHANGE-SERVER-001](change-server.md)). It is on the startup screen from the
start, so a viewer whose server is gone for good never has to wait for the
retries.

## Copy and placement

| Layout | Reason | Actions |
|---|---|---|
| TV (`TvSplash`) | Centred at y = 664 × scale, 96 × scale side padding, danger, 26 × scale / 36 × scale, up to 3 lines | One centred row at y = 800 × scale: **Try again** (primary), then **Change server**, then **Check for updates**, each 360 × 72 × scale, 20 × scale apart; what the check found is one line 12 × scale under the row. Without a reason **Change server** stands alone at y = 736 × scale. |
| Phone (`StartupScreen`) | Centred under the progress bar, at most 420 dp wide, danger, 15 sp / 20 sp | **Try again** 30 dp below the reason, **Change server** (outlined) 12 dp below that, **Check for updates** (text button) 12 dp below that with what the check found above it. |
| Tablet / desktop (`StartupScreen`) | As on the phone, 16 sp / 22 sp | **Try again** 38 dp below the reason, **Change server** (outlined) 12 dp below that, **Check for updates** as on the phone. |
| Browser (`ConnectScreen`) | The sign-in form's own error line | **Try again**, a full-width text button below the form, above **Create account** / **Use recovery code**. |

`scale` = viewport width ÷ 1920 on TV; phones, tablets, desktop and web use the
density-pixel figures. The TV positions are those at text size 1.0; larger text
moves the actions down ([TV-TEXT-001](../../viptv-design-system/components.md#9-feedback)). The expired-session line shows on the sign-in screen and
offers no action.

## Focus, inputs and cancellation

- **TV:** when the reason first appears, **Try again** takes focus; Right moves
  to **Change server** and then **Check for updates**. Background attempts leave
  focus where the viewer put it.
- **Phone / tablet / desktop / web:** **Try again**, **Change server** and, where
  the screen has it, **Check for updates** are normal buttons, reachable by
  keyboard in that order.
- Back on the startup screen is the system's: on Android it leaves the app. It
  never retries the saved session. The sign-in screen that **Change server** opens
  has its own way back to the startup screen.
- The browser's startup screen has **Change connection** instead, which opens its
  sign-in form, and Back does the same.
- No long-press, repeat or hold does anything new here.

## Acceptance

1. **STARTUP-RECOVERY-01:** a saved session that fails the first refresh with a
   transport error retries after 1 s, 2 s and 4 s and reaches Home on a later
   attempt with no error shown.
2. **STARTUP-RECOVERY-02:** if every attempt fails, the startup screen stays and
   shows **"Could not reach your server. Check the connection and try again."**
   on a transport failure, or the server's own message on a 5xx, in place of
   **Getting VIPTV ready…**, with **Try again** and **Change server**; on TV
   **Try again** has focus. The browser shows the reason and **Try again** on its
   sign-in form. The sign-in screen never opens by itself on the other clients.
3. **STARTUP-RECOVERY-03:** choosing **Try again** returns the startup screen to
   **Getting VIPTV ready…** and restores the saved session without a sign-in and
   without restarting the app; a success reaches Home and the action retires.
4. **STARTUP-RECOVERY-04:** an expired session makes one attempt and goes to
   sign-in with **"Session expired. Sign in again."**; no **Try again** is
   offered and no retry runs.
5. **STARTUP-RECOVERY-05:** returning to the app while the session is in the
   retriable state retries it by itself at once; the first launch's own start
   retries nothing.
6. **STARTUP-RECOVERY-06:** a viewer action (sign-in, local mode, changing
   the server) retires **Try again**, and repeated presses while a retry runs
   dispatch one restore.
7. **STARTUP-RECOVERY-07:** an unparseable answer (a non-JSON 200 from a proxy or
   captive portal) retries quietly like a transport failure, then shows the
   reason with **Try again**, and never clears the saved session.
8. **STARTUP-RECOVERY-08:** the server comes back a minute after the reason
   appeared, and nobody touches the phone, TV or computer: the app reaches Home by
   itself within 30 s. Until then the screen does not change and, on TV, focus
   stays on **Change server** if the viewer moved it there.
9. **STARTUP-RECOVERY-09:** with the reason showing, the network comes back after
   the device was offline: an attempt starts at once, not at the next interval.
   With the app in the background nothing is tried until the viewer returns.
10. **STARTUP-RECOVERY-10:** with the reason showing, **Check for updates** finds,
    downloads and installs a newer build while the server stays away. The reason and
    the waiting attempt stay; a session restored meanwhile opens the app as usual.
11. **STARTUP-RECOVERY-11:** the device's secure storage never answers and there is
    no network: **Change server** opens the sign-in screen, both before and after
    the reason shows. After 4 s **Try again** and **Check for updates** are there
    too. A late answer opens the app, or Downloads offline, without a press.
