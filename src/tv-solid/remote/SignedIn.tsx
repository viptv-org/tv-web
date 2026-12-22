/** @jsxImportSource @solidtv/solid */
import { createMemo, createSignal, onCleanup, onMount, Show } from "solid-js";
import { TvView, measureTvText } from "../runtime";
import { Label, palette } from "./visuals";
import { profileAvatar, profileAvatarColor } from "./setup/avatar-catalog";
import { CONTENT_WIDTH, LAYOUT } from "./layout";
import type { Bootstrap } from "./types";

const WELCOME_Y = 504;
const USERNAME_Y = 598;
const PROGRESS_Y = 680;
const WELCOME_SIZE = 48;
const USERNAME_SIZE = 26;
const USERNAME_LINEHEIGHT = 1.45;

/** Tv3SignedIn: a presentation-only acknowledgement of the accepted bootstrap. */
export function SignedIn(props: {
  bootstrap: Bootstrap;
  onComplete: () => void;
}) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [entered, setEntered] = createSignal(reduced);
  const profile = () =>
    props.bootstrap.profile_management.profiles.find(
      (profile) => profile.id === props.bootstrap.identity.profile_id,
    );
  const account = () => props.bootstrap.identity.account;
  const welcome = () =>
    account()?.name ? `Welcome back, ${account()!.name}` : "Welcome back";
  const username = () => (account()?.username ? `Signed in as ${account()!.username}` : "");
  const welcomeHeight = (lines: number) =>
    measureTvText({
      content: welcome(),
      font: "Onest700",
      size: WELCOME_SIZE,
      maxwidth: CONTENT_WIDTH,
      maxlines: lines,
      lineheight: 1.15,
      letterspacing: -1.12,
    }).h;
  const usernameHeight = (lines: number) =>
    username()
      ? measureTvText({
          content: username(),
          font: "Onest",
          size: USERNAME_SIZE,
          maxwidth: CONTENT_WIDTH,
          maxlines: lines,
          lineheight: USERNAME_LINEHEIGHT,
        }).h
      : 0;
  const welcomeExtra = createMemo(() =>
    Math.max(0, welcomeHeight(2) - welcomeHeight(1)),
  );
  const usernameExtra = createMemo(() =>
    Math.max(0, usernameHeight(2) - usernameHeight(1)),
  );
  const usernameY = () => USERNAME_Y + welcomeExtra();
  const progressY = () => PROGRESS_Y + welcomeExtra() + usernameExtra();
  const motion = () => reduced ? undefined : {
    alpha: { duration: 150, timingFunction: "cubic-bezier(.2,0,0,1)" },
  };
  onMount(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setEntered(true));
    });
    const timer = setTimeout(props.onComplete, 800);
    onCleanup(() => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    });
  });
  return (
    <>
      <TvView
        y={300}
        alpha={entered() ? 1 : 0}
        transition={motion()}
      >
        <TvView shape="avatar" x={876} w={168} h={168} color={profileAvatarColor(profile())}>
          <Show when={profile() ? profileAvatar(profile()) : undefined}>
            {(src) => (
              <TvView shape="avatar" w={168} h={168} src={src()} fit="cover" />
            )}
          </Show>
          <Show when={!profile() || !profileAvatar(profile())}>
            <Label
              w={168}
              centerY={84}
              align="center"
              size={72}
              font="Onest700"
              content={(profile()?.name ?? account()?.name ?? "V").slice(0, 1)}
            />
          </Show>
        </TvView>
      </TvView>
      <TvView
        y={WELCOME_Y}
        alpha={entered() ? 1 : 0}
        transition={motion()}
      >
        <Label
          x={LAYOUT.inset}
          maxwidth={CONTENT_WIDTH}
          align="center"
          size={WELCOME_SIZE}
          font="Onest700"
          letterspacing={-1.12}
          maxlines={2}
          content={welcome()}
        />
      </TvView>
      <Show when={account()?.username}>
        <TvView
          y={usernameY()}
          alpha={entered() ? 1 : 0}
          transition={motion()}
        >
          <Label
            x={LAYOUT.inset}
            maxwidth={CONTENT_WIDTH}
            align="center"
            size={USERNAME_SIZE}
            lineheight={USERNAME_LINEHEIGHT}
            maxlines={2}
            color={palette.muted}
            content={username()}
          />
        </TvView>
      </Show>
      <TvView
        x={860}
        y={progressY()}
        w={200}
        h={4}
        color="rgba(255,255,255,.12)"
      >
        <TvView
          w={entered() ? 200 : 0}
          h={4}
          color={palette.text}
          transition={
            reduced
              ? undefined
              : { w: { duration: 800, timingFunction: "linear" } }
          }
        />
      </TvView>
    </>
  );
}
