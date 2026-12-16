/** @jsxImportSource @solidtv/solid */
import { createEffect, For, onCleanup, Show } from "solid-js";
import { defineScreen, TvView } from "../../runtime";
import { exitTizen } from "../../platform/tizen-host";
import { exitWebos } from "../../webos";
import { Button, Label, outline, palette } from "../visuals";
import { CONTENT_WIDTH, LAYOUT } from "../layout";
import { publishStandaloneSurface } from "../debug-surface";
import type { TvTextInputEvent } from "../input/text";
import { createServerConnectScene } from "./server-connect-scene";

const DANGER = "#FF8A7E";

export function ServerConnectScreen(props: {
  platform: string;
  initialOrigin?: string;
  onConnected: (origin: string) => void | Promise<void>;
}) {
  const scene = createServerConnectScene({
    initialOrigin: props.initialOrigin,
    onConnected: props.onConnected,
    onExit: () => {
      if (props.platform === "webos") exitWebos();
      else if (props.platform === "tizen") exitTizen();
    },
  });

  createEffect(() => {
    publishStandaloneSurface({
      screen: "connect-server",
      ready: !scene.checking(),
      focus: scene.zone() === "actions" ? `actions:${scene.action()}` : `keyboard:${scene.key()}`,
    });
  });

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Backspace" && scene.text().length > 0 && !scene.checking()) {
      event.preventDefault();
      event.stopPropagation();
      scene.backspace();
      return;
    }
    if (event.key.length === 1 && !scene.checking()) {
      event.preventDefault();
      event.stopPropagation();
      scene.appendText(event.key);
    }
  };

  const onPaste = (event: ClipboardEvent) => {
    if (scene.checking()) return;
    const pasted = event.clipboardData?.getData("text") ?? "";
    if (!pasted) return;
    event.preventDefault();
    scene.appendText(pasted.trim());
  };

  const onTextInput = (event: Event) => {
    if (scene.checking()) return;
    const input = event as unknown as TvTextInputEvent;
    input.preventDefault?.();
    if (input.inputType === "insertLineBreak") {
      void scene.submit();
      return;
    }
    if (input.inputType === "deleteContentBackward") {
      scene.backspace();
      return;
    }
    if (input.inputType === "insertReplacementText") {
      scene.setText(input.data ?? "");
      return;
    }
    if (input.data) scene.appendText(input.data);
  };

  const onClick = (event: MouseEvent) => {
    if (event.button !== 0 || scene.checking()) return;
    const canvas = document.querySelector<HTMLCanvasElement>("#app canvas");
    const bounds = canvas?.getBoundingClientRect();
    if (!bounds?.width || !bounds.height) return;
    const x = ((event.clientX - bounds.left) * 1920) / bounds.width;
    const y = ((event.clientY - bounds.top) * 1080) / bounds.height;
    if (x >= 660 && x <= 1040 && y >= 412 && y <= 488) {
      event.preventDefault();
      void scene.submit();
    } else if (x >= 660 && x <= 1040 && y >= 508 && y <= 584) {
      event.preventDefault();
      scene.clear();
    }
  };

  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("paste", onPaste);
  window.addEventListener("viptvtextinput", onTextInput);
  window.addEventListener("click", onClick);
  onCleanup(() => {
    window.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("paste", onPaste);
    window.removeEventListener("viptvtextinput", onTextInput);
    window.removeEventListener("click", onClick);
    scene.dispose();
  });

  const keys = () => [
    ...scene.characters(),
    scene.upper() ? "aa" : "Aa",
    "Space",
    "⌫",
    scene.symbols() ? "ABC" : "#+=",
    "Done",
    "Clear",
  ];

  const Root = defineScreen({
    input: {
      left() {
        scene.move(-1, 0);
      },
      right() {
        scene.move(1, 0);
      },
      up() {
        scene.move(0, -1);
      },
      down() {
        scene.move(0, 1);
      },
      enter(event?: KeyboardEvent) {
        if (event?.repeat) return;
        void scene.activate();
      },
      back(event?: KeyboardEvent) {
        if (event?.repeat) return;
        scene.back();
      },
    },
    render: () => (
      <TvView w={1920} h={1080} color={palette.bg}>
        <Label
          x={LAYOUT.inset}
          y={76}
          size={56}
          font="Onest700"
          letterspacing={-1.12}
          content="Connect to server"
        />
        <Label
          x={LAYOUT.inset}
          y={156}
          size={26}
          lineheight={1.45}
          maxwidth={1400}
          color={palette.muted}
          content="Enter the HTTPS address of your VIPTV server."
        />
        <TvView
          shape="field"
          x={LAYOUT.inset}
          y={224}
          w={CONTENT_WIDTH}
          h={88}
          color={palette.surface}
        >
          <TvView
            w={CONTENT_WIDTH}
            h={88}
            src={outline(
              CONTENT_WIDTH,
              88,
              24,
              2,
              scene.error() ? DANGER : "#FFFFFF",
              scene.error() ? 0.9 : 0.24,
            )}
          />
          <Label
            x={28}
            centerY={44}
            size={32}
            maxwidth={CONTENT_WIDTH - 56}
            maxlines={1}
            color={scene.text() ? palette.text : palette.muted}
            content={scene.text() || "https://your-server.example"}
          />
        </TvView>
        <Label
          x={LAYOUT.inset + 16}
          y={328}
          size={24}
          maxwidth={CONTENT_WIDTH - 32}
          maxlines={1}
          color={scene.error() ? DANGER : palette.muted}
          content={
            scene.checking()
              ? "Checking server…"
              : scene.error() || "Enter your server domain (for example, your-server.example) and select Connect."
          }
        />
        <TvView x={LAYOUT.inset} y={392}>
          <For each={keys()}>
            {(letter, index) => {
              const selected = () => scene.zone() === "keyboard" && scene.key() === index();
              return (
                <TvView
                  shape="key"
                  x={(index() % 6) * 78}
                  y={Math.floor(index() / 6) * 78}
                  w={68}
                  h={68}
                  color={selected() ? palette.text : "rgba(255,255,255,.1)"}
                >
                  <Label
                    centerY={34}
                    w={68}
                    align="center"
                    size={letter.length > 1 ? 18 : 26}
                    font="Onest600"
                    content={letter}
                    color={selected() ? "#111113" : palette.text}
                  />
                </TvView>
              );
            }}
          </For>
        </TvView>
        <Button
          x={660}
          y={412}
          w={380}
          h={76}
          label={scene.checking() ? "Connecting…" : "Connect"}
          focused={scene.zone() === "actions" && scene.action() === 0}
          disabled={scene.checking() || !scene.text().trim()}
          shadow
        />
        <Button
          x={660}
          y={508}
          w={380}
          h={76}
          label="Clear"
          focused={scene.zone() === "actions" && scene.action() === 1}
          disabled={scene.checking() || !scene.text()}
        />
        <Label
          x={660}
          y={636}
          size={24}
          lineheight={1.5}
          maxwidth={1120}
          maxlines={3}
          color={palette.muted}
          content="Use the remote keys or a connected keyboard. VIPTV checks your server before saving it to this TV."
        />
        <Show when={props.initialOrigin && scene.text() !== props.initialOrigin}>
          <Label
            x={660}
            y={748}
            size={22}
            maxwidth={1120}
            maxlines={1}
            color={palette.muted}
            content={`Previous server: ${props.initialOrigin}`}
          />
        </Show>
      </TvView>
    ),
  });

  return <Root />;
}
