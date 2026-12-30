/** @jsxImportSource @solidtv/solid */
import { Show } from "solid-js";
import { ProfilesScreen } from "../ProfilesScreen";
import type { Screen } from "../app-types";

type ProfilesProps = Parameters<typeof ProfilesScreen>[0];

/** Who is watching. One row of tiles plus whatever the profile editor adds. */
export function ProfilesView(props: ProfilesProps & { screen: Screen }) {
  return (
    <Show when={props.screen === "profiles"}>
      <ProfilesScreen
        profiles={props.profiles}
        create={props.create}
        manage={props.manage}
        index={props.index}
        zone={props.zone}
        loading={props.loading}
      />
    </Show>
  );
}
