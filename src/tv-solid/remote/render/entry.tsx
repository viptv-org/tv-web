/** @jsxImportSource @solidtv/solid */
import { Show } from "solid-js";
import { EntryScreen } from "../EntryScreens";
import { PairingScreen } from "../PairingScreen";
import { SignedIn } from "../SignedIn";
import type { Bootstrap, Pairing } from "../types";
import type { Screen } from "../app-types";

type EntryProps = Parameters<typeof EntryScreen>[0];
type PairingProps = Parameters<typeof PairingScreen>[0];
type SignedInProps = Parameters<typeof SignedIn>[0];

/** The three screens that stand between a cold TV and a profile: welcome,
 * pairing, and the signed-in confirmation. None of them belongs to the app's
 * own chrome — they fill the frame on their own. */
export function EntryScreensView(props: {
  screen: Screen;
  entry: EntryProps;
  pairing: Pairing | undefined;
  pairingQr: PairingProps["qr"];
  pairingDeadline: PairingProps["deadline"];
  pairingFocused: PairingProps["focused"];
  pairingChangeServer?: PairingProps["changeServer"];
  pairingAction?: PairingProps["action"];
  signedIn: Bootstrap | undefined;
  onSignedIn: SignedInProps["onComplete"];
}) {
  // The browser already animates an opaque startup cover until the first
  // usable frame. Avoid running a second, invisible splash on the GPU.
  // Native hosts and later returns to the welcome screen keep their splash.
  const covered = () => props.entry.loading && typeof document !== "undefined" &&
    document.documentElement?.dataset?.tvStartup === "loading";
  return <>
    <Show when={props.screen === "welcome" && !covered()}>
      <EntryScreen
        loading={props.entry.loading}
        focused={props.entry.focused}
        create={props.entry.create}
        changeServer={props.entry.changeServer}
        serverOrigin={props.entry.serverOrigin}
        choice={props.entry.choice}
      />
    </Show>
    <Show when={props.screen === "pairing"}>
      <PairingScreen
        pairing={props.pairing}
        qr={props.pairingQr}
        deadline={props.pairingDeadline}
        focused={props.pairingFocused}
        changeServer={props.pairingChangeServer}
        action={props.pairingAction}
      />
    </Show>
    <Show when={props.screen === "signed-in" && props.signedIn}>
      {(value) => <SignedIn bootstrap={value()} onComplete={props.onSignedIn} />}
    </Show>
  </>;
}
