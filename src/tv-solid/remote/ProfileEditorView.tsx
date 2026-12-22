/** @jsxImportSource @solidtv/solid */
import { For, Show } from "solid-js";
import { TvView } from "../runtime";
import { Button, Label, palette } from "./visuals";
import { NameLabel } from "./NameLabel";
import { profileAvatar, profileAvatarColor } from "./setup/avatar-catalog";
import type { Profile } from "./types";
import type { Item } from "./app-types";
import { LAYOUT } from "./layout";

export function ProfileEditorView(props: { profile: Profile; items: readonly Item[]; selected: number }) {
  return (
    <TvView w={1920} h={1080} color={palette.bg}>
      <Label
        x={LAYOUT.inset}
        y={96}
        size={56}
        font="Onest700"
        content="Edit profile"
      />
      <TvView shape="avatar"
        x={156}
        y={220}
        w={280}
        h={280}
        color={profileAvatarColor(props.profile)}
      >
        <Show
          when={profileAvatar(props.profile)}
          fallback={
            <Label
              w={280}
              centerY={140}
              align="center"
              size={96}
              font="Onest700"
              content={props.profile.name.slice(0, 1)}
            />
          }
        >
          <TvView shape="avatar"
            w={280}
            h={280}
            src={profileAvatar(props.profile)}
            fit="cover"
          />
        </Show>
      </TvView>
      <Show
        when={props.items.some(
          (item) => item.id === "avatar",
        )}
      >
        <Button
          x={156}
          y={524}
          w={280}
          label="Change avatar"
          focused={props.items[props.selected]?.id === "avatar"}
        />
      </Show>
      <For
        each={props.items.filter(
          (item) => item.id !== "avatar",
        )}
      >
        {(item, index) => (
          <TvView shape="row"
            x={640}
            y={
              item.id === "delete" ? 784 : 220 + index() * 108
            }
            w={1184}
            h={item.id === "delete" ? 80 : 96}
            color={
              props.items[props.selected]?.id === item.id
                ? palette.text
                : "#1B1B1D"
            }
          >
            <Label
              x={28}
              centerY={item.id === "delete" ? 40 : 48}
              size={28}
              font="Onest600"
              content={item.label}
              color={
                item.id === "delete"
                  ? "#FF8A7E"
                  : props.items[props.selected]?.id === item.id
                    ? "#111113"
                    : palette.text
              }
            />
            <NameLabel
              x={720}
              centerY={48}
              maxwidth={430}
              align="right"
              size={26}
              font="Onest"
              content={
                item.id === "rename"
                  ? props.profile.name + "  ›"
                  : ""
              }
              color={
                props.items[props.selected]?.id === item.id
                  ? "#444444"
                  : palette.muted
              }
              focused={
                item.id === "rename" &&
                props.items[props.selected]?.id === item.id
              }
            />
          </TvView>
        )}
      </For>
    </TvView>
  );
}
