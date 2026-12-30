/** @jsxImportSource @solidtv/solid */
import { createMemo, createSelector, createSignal, Index, onCleanup, onMount, Show } from "solid-js";
import { KeyedFor, TvView } from "../runtime";
import { icon, Label, outline, palette } from "./visuals";
import { NameLabel } from "./NameLabel";
import { profileAvatar, profileAvatarColor } from "./setup/avatar-catalog";
import { imageSource } from "./image-source";
import { reducedMotion } from "./motion";
import { sdfTextMetrics } from "./text-measure";
import type { Profile } from "./types";
import { Loading } from "./Skeleton";
import { profilesSkeleton } from "./skeleton-shapes";

const TILE_W = 200;
const STEP = 256;
const PAD = 40;
const VIEW_W = 1440;
const VIEW_H = 292;
const VIEW_X = 240;
const VIEW_Y = 360;
const TILE_ENTER = { alpha: { duration: 150, timingFunction: "cubic-bezier(.2,0,0,1)" } };
const DOT = 8, ACTIVE_DOT = 24, DOT_GAP = 10, LABEL_GAP = 24;
const RAIL_MOTION = { x: { duration: 180, easing: "ease-out" } };

/** Six tiles overflow the 1440px rail; five keep the original centered row. */
export function profileRailLayout(count: number, index: number) {
  const clamped = count > 0 ? Math.max(0, Math.min(count - 1, index)) : 0;
  const overflow = count > 5;
  const totalW = count * STEP - 56 + PAD * 2;
  const maxOffset = overflow ? Math.max(0, totalW - VIEW_W) : 0;
  const center = PAD + clamped * STEP + TILE_W / 2;
  const offset = overflow
    ? Math.max(0, Math.min(maxOffset, Math.round(center - VIEW_W / 2)))
    : 0;
  return {
    overflow,
    offset,
    maxOffset,
    canScrollLeft: offset > 2,
    canScrollRight: offset < maxOffset - 2,
    viewportX: overflow ? VIEW_X : 0,
    viewportW: overflow ? VIEW_W : 1920,
    stripX: offset === 0 ? 0 : -offset,
    tileX: (i: number) =>
      overflow ? PAD + i * STEP : 960 - (count * STEP - 56) / 2 + i * STEP,
  };
}

let leftRailScrim: ImageData | undefined;
let rightRailScrim: ImageData | undefined;
/** Cached edge fades make a peeking tile dissolve instead of ending at a hard clip. */
function railEdgeScrim(left: boolean) {
  const cached = left ? leftRailScrim : rightRailScrim;
  if (cached) return cached;
  const image = new ImageData(120, VIEW_H);
  const row = image.data.subarray(0, image.width * 4);
  for (let x = 0; x < image.width; x++) {
    const alpha = x / (image.width - 1);
    const i = x * 4;
    row[i] = 11;
    row[i + 1] = 11;
    row[i + 2] = 12;
    row[i + 3] = Math.round((left ? 1 - alpha : alpha) * 255);
  }
  for (let y = 1; y < VIEW_H; y++) image.data.set(row, y * row.length);
  if (left) leftRailScrim = image;
  else rightRailScrim = image;
  return image;
}

type Item = Pick<
  Profile,
  "id" | "name" | "avatar_id" | "avatar_style" | "avatar_choice" | "locked"
>;
function ProfileTile(props: {
  profile: Item;
  x: number;
  y: number;
  focused: boolean;
}) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [entered, setEntered] = createSignal(reduced);
  onMount(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setEntered(true));
    });
    onCleanup(() => cancelAnimationFrame(frame));
  });
  const nameOffsets = createMemo(() => {
    const { locked, name } = props.profile;
    const center = (face: string) => {
      const width = sdfTextMetrics(face).measureText(name).width;
      return 100 - (Math.min(locked ? 168 : 200, width) + (locked ? 32 : 0)) / 2;
    };
    return { normal: center("28px Onest500"), focused: center("28px Onest700") };
  });
  const nameX = () => props.focused ? nameOffsets().focused : nameOffsets().normal;
  return (
    <TvView
      x={props.x}
      y={props.y}
      alpha={entered() ? 1 : 0}
      transition={reduced ? undefined : TILE_ENTER}
    >
      <TvView shape="avatar"
        w={200}
        h={200}
        clipping
        color={
          props.profile.id === "add"
            ? "rgba(255,255,255,.08)"
            : profileAvatarColor(props.profile)
        }
      >
        <Show
          when={props.profile.id === "add" ? undefined : profileAvatar(props.profile)}
          fallback={
            <Show
              when={props.profile.id !== "add"}
              fallback={
                <TvView
                  x={68}
                  y={68}
                  w={64}
                  h={64}
                  src={icon("plus", false, 2, palette.muted)}
                />
              }
            >
              <Label
                w={200}
                centerY={100}
                align="center"
                size={90}
                font="Onest700"
                content={
                  Array.from(props.profile.name.trim())[0]?.toUpperCase() ?? ""
                }
              />
            </Show>
          }
        >
          {(src) => (
            <TvView shape="avatar"
              w={200}
              h={200}
              src={imageSource(src())}
              fit="cover"
            />
          )}
        </Show>
      </TvView>
      <Show when={props.profile.id === "add"}>
        <TvView
          w={200}
          h={200}
          src={outline(200, 200, 40, 2, "#FFFFFF", 0.18)}
        />
      </Show>
      <TvView show={props.focused} w={200} h={200} src={outline(200, 200, 40, 4, "#FFFFFF")} />
      <TvView show={props.focused} x={4} y={4} w={192} h={192}
        src={outline(192, 192, 36, 1, "#000000", 0.35)} />
      <Show when={props.profile.locked}>
        <TvView
          x={nameX()}
          y={226}
          w={24}
          h={24}
          src={icon(
            "profile-lock",
            false,
            2.2,
            props.focused ? palette.text : palette.muted,
          )}
        />
      </Show>
      <NameLabel
        x={nameX() + (props.profile.locked ? 32 : 0)}
        y={220}
        size={28}
        font={props.focused ? "Onest700" : "Onest500"}
        color={props.focused ? palette.text : palette.muted}
        maxwidth={props.profile.locked ? 168 : 200}
        content={props.profile.name}
        focused={props.focused}
      />
    </TvView>
  );
}
export function ProfilesScreen(props: {
  profiles: Profile[];
  create: boolean;
  manage: boolean;
  index: number;
  zone: string;
  loading?: boolean;
}) {
  const items = createMemo<Item[]>(() => [
    ...props.profiles,
    ...(props.create
      ? [{ id: "add", name: "Add profile", locked: false }]
      : []),
  ]);
  const count = createMemo(() => items().length);
  const geometry = createMemo(() => profileRailLayout(count(), 0));
  const clampedIndex = createMemo(() => Math.max(0, Math.min(count() - 1, props.index)));
  const focused = createSelector(() => props.zone === "profiles" ? clampedIndex() : -1);
  const activeDot = createSelector(clampedIndex);
  const afterActive = createSelector(clampedIndex, (key: number, index) => key > index);
  const motion = () => (reducedMotion() ? undefined : RAIL_MOTION);
  const stops = createMemo(() => {
    const total = count();
    if (!geometry().overflow) return [];
    const context = sdfTextMetrics("18px Onest500");
    const span = ACTIVE_DOT + (total - 1) * (DOT + DOT_GAP) + LABEL_GAP;
    return items().map((_, index) => {
      const label = `${index + 1} / ${total}`;
      const left = (1920 - span - context.measureText(label).width) / 2;
      const { stripX, canScrollLeft, canScrollRight } = profileRailLayout(total, index);
      return { stripX, canScrollLeft, canScrollRight, label, left, labelX: left + span };
    });
  });
  const selectedStop = createMemo(() => stops()[clampedIndex()]);
  const manageWidth = createMemo(() => {
    const ctx = sdfTextMetrics("26px Onest700");
    return ctx.measureText("Manage profiles").width + 40;
  });
  return (
    <>
      <Label
        y={220}
        w={1920}
        align="center"
        size={56}
        font="Onest700"
        letterspacing={-1.12}
        content="Who’s watching?"
      />
      <Show when={!props.create && !props.loading}>
        <Label y={306} w={1920} align="center" size={28} color={palette.muted} content="Ask the account owner to add profiles." />
      </Show>
      <Loading when={!!props.loading && !items().length} blocks={profilesSkeleton(profileRailLayout(3, 0).tileX)}>
        <Show when={!items().length && !props.loading}>
          <TvView shape="button"
            x={810}
            y={780}
            w={300}
            h={72}
            color={palette.text}
          >
            <Label
              w={300}
              centerY={36}
              align="center"
              size={26}
              font="Onest700"
              color="#111113"
              content="Retry"
            />
          </TvView>
        </Show>
        <Show
          when={geometry().overflow}
          fallback={
            <KeyedFor each={items()} keyOf={(profile) => profile.id}>
              {(profile, i) => (
                <ProfileTile
                  profile={profile()}
                  x={geometry().tileX(i())}
                  y={380}
                  focused={focused(i())}
                />
              )}
            </KeyedFor>
          }
        >
          <TvView
            x={geometry().viewportX}
            y={VIEW_Y}
            w={geometry().viewportW}
            h={VIEW_H}
            clipping={true}
          >
            <TvView x={selectedStop().stripX} transition={motion()}>
              <KeyedFor each={items()} keyOf={(profile) => profile.id}>
                {(profile, i) => (
                  <ProfileTile
                    profile={profile()}
                    x={geometry().tileX(i())}
                    y={20}
                    focused={focused(i())}
                  />
                )}
              </KeyedFor>
            </TvView>
            <TvView w={120} h={VIEW_H} src={railEdgeScrim(true)} show={selectedStop().canScrollLeft} />
            <TvView x={VIEW_W - 120} w={120} h={VIEW_H} src={railEdgeScrim(false)} show={selectedStop().canScrollRight} />
          </TvView>
          <Show when={selectedStop().canScrollLeft}>
            <TvView
              shape="pill"
              x={152}
              y={452}
              w={56}
              h={56}
              color="rgba(255,255,255,.14)"
            >
              <TvView x={14} y={14} w={28} h={28} src={icon("back", false, 2.4, palette.text)} />
            </TvView>
          </Show>
          <Show when={selectedStop().canScrollRight}>
            <TvView
              shape="pill"
              x={1712}
              y={452}
              w={56}
              h={56}
              color="rgba(255,255,255,.14)"
            >
              <TvView x={14} y={14} w={28} h={28} src={icon("chevron", false, 2.4, palette.text)} />
            </TvView>
          </Show>
          <TvView x={selectedStop().left} y={664}>
            <Index each={items()}>
              {(_, index) => (
                <TvView
                  shape="pill"
                  x={index * (DOT + DOT_GAP) + (afterActive(index) ? ACTIVE_DOT - DOT : 0)}
                  w={activeDot(index) ? ACTIVE_DOT : DOT}
                  h={DOT}
                  color={activeDot(index) ? palette.text : "rgba(255,255,255,.28)"}
                />
              )}
            </Index>
          </TvView>
          <Label
            x={selectedStop().labelX}
            centerY={668}
            size={18}
            color={palette.muted}
            content={selectedStop().label}
          />
        </Show>
      </Loading>
      <Show when={props.manage}>
        <TvView shape="button"
          x={810}
          y={720}
          w={300}
          h={72}
          color={
            props.zone === "profile-manage"
              ? palette.text
              : "rgba(255,255,255,.16)"
          }
        >
          <TvView
            x={(300 - manageWidth()) / 2}
            y={22}
            w={28}
            h={28}
            src={icon("edit", props.zone === "profile-manage", 2.2)}
          />
          <Label
            x={(300 - manageWidth()) / 2 + 40}
            centerY={36}
            size={26}
            font="Onest700"
            color={props.zone === "profile-manage" ? "#111113" : palette.text}
            content="Manage profiles"
          />
        </TvView>
      </Show>
    </>
  );
}
