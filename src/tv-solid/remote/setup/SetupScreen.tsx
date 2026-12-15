/** @jsxImportSource @solidtv/solid */
import { createSignal, Index, Match, onCleanup, onMount, Show, Switch } from "solid-js";
import { TvView } from "../../runtime";
import { Button, icon, Label, outline, palette } from "../visuals";
import { LAYOUT } from "../layout";
import { AvatarPicker } from "./AvatarPicker";
import { ACCOUNT_HINTS, type AccountField } from "./setup-rules";
import { ACCOUNT_ROWS, type SetupScene } from "./setup-scene";

const FIELD_LABELS: Record<AccountField, string> = {
  username: "Username",
  display_name: "Display name",
  password: "Password",
  confirm: "Confirm password",
};
const ROW_W = 1100;
const DANGER = "#FF8A7E";

function Heading(props: { title: string; body?: string }) {
  return (
    <>
      <Label x={LAYOUT.inset} y={96} size={56} font="Onest700" letterspacing={-1.12} content={props.title} />
      <Show when={props.body}>
        <Label x={LAYOUT.inset} y={182} size={26} lineheight={1.45} maxwidth={1200} maxlines={2} color={palette.muted} content={props.body} />
      </Show>
    </>
  );
}

function Field(props: { x: number; y: number; label: string; value: string; placeholder?: string; focused: boolean; error?: string; hint?: string }) {
  return (
    <TvView x={props.x} y={props.y}>
      <TvView shape="field" w={ROW_W} h={88} color={props.focused ? palette.text : "#1B1B1D"}>
        <Show when={props.error && !props.focused}>
          <TvView w={ROW_W} h={88} src={outline(ROW_W, 88, 24, 2, DANGER)} />
        </Show>
        <Label x={32} centerY={44} size={26} font="Onest600" color={props.focused ? "#111113" : palette.text} content={props.label} />
        <Label x={380} centerY={44} w={ROW_W - 412} align="right" maxlines={1} size={26}
          color={props.focused ? "#444444" : props.value ? palette.text : palette.muted}
          content={props.value || props.placeholder || ""} />
      </TvView>
      <Show when={props.error || props.hint}>
        <Label x={32} y={96} size={22} maxwidth={ROW_W - 64} maxlines={1} color={props.error ? DANGER : palette.muted} content={props.error || props.hint} />
      </Show>
    </TvView>
  );
}

function ChoiceRow(props: { y: number; title: string; body?: string; glyph: string; focused: boolean }) {
  return (
    <TvView shape="row" x={LAYOUT.inset} y={props.y} w={ROW_W} h={120} color={props.focused ? palette.text : "#1B1B1D"}>
      <TvView x={36} y={42} w={36} h={36} src={icon(props.glyph, props.focused, 2.2)} />
      <Label x={104} y={props.body ? 24 : undefined} centerY={props.body ? undefined : 60} size={30} font="Onest700"
        color={props.focused ? "#111113" : palette.text} content={props.title} />
      <Show when={props.body}>
        <Label x={104} y={68} size={22} color={props.focused ? "#444444" : palette.muted} content={props.body} />
      </Show>
    </TvView>
  );
}

function PhoneStep(props: { setup: SetupScene }) {
  const [now, setNow] = createSignal(performance.now());
  onMount(() => {
    const timer = setInterval(() => setNow(performance.now()), 1000);
    onCleanup(() => clearInterval(timer));
  });
  const pairing = () => props.setup.pairing();
  const remaining = () => Math.max(0, Math.min(pairing()?.expires_in ?? 0, Math.ceil((props.setup.deadline() - now()) / 1000)));
  const address = () => String(pairing()?.verification_uri ?? "").replace(/^https:\/\//, "");
  return (
    <>
      <Heading title="Use your phone" body="Scan this code with your phone to create your account. This TV signs in when you're done." />
      <TvView shape="qr" x={LAYOUT.inset} y={300} w={340} h={340} color={props.setup.qr() ? "#FFFFFF" : "#212124"}>
        <Show when={props.setup.qr()}>
          <TvView x={20} y={20} w={300} h={300} src={props.setup.qr()} />
        </Show>
      </TvView>
      <Label x={540} y={300} size={26} color={palette.muted} content="Go to" />
      <Label x={540} y={344} size={44} font="Onest700" maxwidth={1200} maxlines={2} content={address() || "Your server"} />
      <Label x={540} y={468} size={26} color={palette.muted} content="Enter this code" />
      <Label x={540} y={512} size={72} font="Onest700Tabular" letterspacing={5.76} maxwidth={1280} maxlines={1} content={pairing()?.user_code ?? "Waiting…"} />
      <Show when={pairing()}>
        <Label x={540} y={612} size={22} color="#8F8D89"
          content={`Code expires in ${Math.floor(remaining() / 60)}:${String(remaining() % 60).padStart(2, "0")}`} />
      </Show>
      <Label x={LAYOUT.inset} y={900} size={24} color={palette.muted}
        content={pairing() ? "Waiting for you to sign in…" : "Creating your sign-in code…"} />
    </>
  );
}

function AccountStep(props: { setup: SetupScene }) {
  const field = (row: AccountField) => props.setup.form()[row];
  const shown = (row: AccountField) =>
    row === "password" || row === "confirm" ? "•".repeat(Array.from(field(row)).length) : field(row);
  return (
    <>
      <Heading title="Create your account" body="Create an account on this server. You’ll receive a recovery code to keep somewhere safe." />
      <Index each={ACCOUNT_ROWS.filter((row): row is AccountField => row !== "submit")}>
        {(row, i) => (
          <Field x={LAYOUT.inset} y={276 + i * 140} label={FIELD_LABELS[row()]} value={shown(row())}
            focused={props.setup.focus() === i} error={props.setup.errors()[row()]} hint={ACCOUNT_HINTS[row()]} />
        )}
      </Index>
      <Button x={LAYOUT.inset} y={846} w={320} label="Create account" focused={props.setup.focus() === ACCOUNT_ROWS.length - 1}
        disabled={!props.setup.ready()} />
    </>
  );
}

function RecoveryStep(props: { setup: SetupScene }) {
  const focused = (row: string) => props.setup.recoveryRows()[props.setup.focus()] === row;
  return (
    <>
      <Heading title="Save your recovery code" body="You need this code to get back into your account if you forget your password. It's shown only once." />
      <TvView shape="button" x={LAYOUT.inset} y={300} w={ROW_W} h={140} color="rgba(255,255,255,.08)">
        <TvView w={ROW_W} h={140} src={outline(ROW_W, 140, 16, 1, "#FFFFFF", 0.12)} />
        <Label w={ROW_W} centerY={70} align="center" size={48} font="Onest700Tabular" letterspacing={3}
          maxwidth={ROW_W - 64} maxlines={1} content={props.setup.recovery()} />
      </TvView>
      <Show when={props.setup.recoveryRows().includes("copy")}>
        <Button x={LAYOUT.inset + ROW_W + 32} y={334} w={200} label={props.setup.copied() ? "Copied" : "Copy"} focused={focused("copy")} />
      </Show>
      <TvView shape="row" x={LAYOUT.inset} y={492} w={ROW_W} h={96} color={focused("saved") ? palette.text : "#1B1B1D"}>
        <TvView shape="button" x={28} y={28} w={40} h={40} color={props.setup.saved() ? palette.accent : "rgba(255,255,255,.12)"}>
          <Show when={props.setup.saved()}>
            <TvView x={8} y={8} w={24} h={24} src={icon("check", true, 3)} />
          </Show>
        </TvView>
        <Label x={96} centerY={48} size={28} font="Onest600" color={focused("saved") ? "#111113" : palette.text} content="I saved my recovery code" />
      </TvView>
      <Button x={LAYOUT.inset} y={640} w={280} label="Continue" focused={focused("continue")} disabled={!props.setup.saved()} />
    </>
  );
}

function NameStep(props: { setup: SetupScene }) {
  return (
    <>
      <Heading title="Name your profile" body="This is the name on your profile in Who's watching?" />
      <Field x={LAYOUT.inset} y={300} label="Name" value={props.setup.name()} focused={props.setup.focus() === 0}
        error={props.setup.nameError()} />
      <Button x={LAYOUT.inset} y={460} w={240} label="Next" focused={props.setup.focus() === 1} />
    </>
  );
}

export function SetupScreen(props: { setup: SetupScene }) {
  const step = () => props.setup.step();
  return (
    <TvView w={1920} h={1080} color={palette.bg}>
      <Switch>
        <Match when={step() === "create"}>
          <Heading title="Create your account" body="Create an account on this server. You’ll receive a recovery code to keep somewhere safe." />
          <ChoiceRow y={300} title="Use your phone" body="Scan a QR code — quickest" glyph="search" focused={props.setup.focus() === 0} />
          <ChoiceRow y={444} title="Use the remote" glyph="edit" focused={props.setup.focus() === 1} />
        </Match>
        <Match when={step() === "phone"}>
          <PhoneStep setup={props.setup} />
        </Match>
        <Match when={step() === "account"}>
          <AccountStep setup={props.setup} />
        </Match>
        <Match when={step() === "recovery"}>
          <RecoveryStep setup={props.setup} />
        </Match>
        <Match when={step() === "name"}>
          <NameStep setup={props.setup} />
        </Match>
        <Match when={step() === "avatar"}>
          <AvatarPicker state={props.setup.picker()} />
        </Match>
      </Switch>
    </TvView>
  );
}
