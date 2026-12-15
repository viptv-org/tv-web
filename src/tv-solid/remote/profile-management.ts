import type { Accessor } from "solid-js";
import { segment } from "./api";
import type { Management } from "./types";
import { profileAvatarChoice } from "./setup/avatar-catalog";
import { openPicker } from "./setup/avatar-picker";
import type { DialogActions, ScopedRequest, TextPrompt } from "./feature-ports";

/** Profile edits only; switching retains the root playback/scope transaction. */
export function createProfileManagement(options: {
  current: Accessor<Management | undefined>;
  request: ScopedRequest;
  refresh: () => Promise<void>;
  dialogs: DialogActions;
  prompt: TextPrompt;
  adopt: (value: Management) => void;
}) {
  const {current: management, request: call, refresh: refreshProfiles, prompt: edit} = options;
  const {open: openOverlay, close: closeOverlay, dismiss: dismissOverlay} = options.dialogs;
  const available = (value?: {availability: string}) => value?.availability === "Available";
  function manageProfile(index: number) {
    const current = management()?.profiles[index];
    if (!current) return;
    const capabilities = management()?.capabilities;
    if (
      !available(capabilities?.rename) &&
      management()?.parent.pin_configured
    ) {
      edit(
        "Parent PIN",
        async (pin) => {
          await call("/api/parent/unlock", "POST", { pin });
          await refreshProfiles();
          manageProfile(index);
        },
        "",
        true,
      );
      return;
    }
    openOverlay({
      kind: "choices",
      title: "Edit profile",
      profile: current,
      items: [
        ...(available(capabilities?.rename)
          ? [
              {
                id: "rename",
                label: "Name",
                value: current.name,
                run: () =>
                  edit(
                    "Profile name",
                    async (name) => {
                      await call(
                        `/api/profiles/${segment(current.id)}`,
                        "PATCH",
                        { name },
                      );
                      await refreshProfiles();
                      dismissOverlay();
                    },
                    current.name,
                  ),
              },
            ]
          : []),
        ...(available(capabilities?.avatar)
          ? [
              {
                id: "avatar",
                label: "Change avatar",
                run: () =>
                  openOverlay(
                    {
                      kind: "avatar",
                      title: "Choose an avatar",
                      state: openPicker(profileAvatarChoice(current), ["previous", "next"]),
                      pick: async (state) => {
                        const avatar = state.selected ?? state.marked;
                        const before = management();
                        if (before)
                          options.adopt({
                            ...before,
                            profiles: before.profiles.map((profile) =>
                              profile.id === current.id
                                ? { ...profile, avatar_style: avatar.style, avatar_choice: avatar.choice, avatar_id: null }
                                : profile),
                          });
                        dismissOverlay();
                        try {
                          await call(`/api/profiles/${segment(current.id)}`, "PATCH", {
                            avatar_style: avatar.style,
                            avatar_choice: avatar.choice,
                          });
                        } catch (error) {
                          if (before) options.adopt(before);
                          throw error;
                        }
                        await refreshProfiles();
                      },
                    },
                    true,
                  ),
              },
            ]
          : []),
        ...(current.can_delete && available(capabilities?.delete)
          ? [
              {
                id: "delete",
                label: "Delete profile",
                run: () =>
                  openOverlay(
                    {
                      kind: "confirm",
                      title: `Delete ${current.name}?`,
                      items: [
                        {
                          id: "cancel",
                          label: "Cancel",
                          run: dismissOverlay,
                        },
                        {
                          id: "delete",
                          label: "Delete profile",
                          run: async () => {
                            await call(
                              `/api/profiles/${segment(current.id)}`,
                              "DELETE",
                            );
                            await refreshProfiles();
                            closeOverlay();
                          },
                        },
                      ],
                    },
                    true,
                  ),
              },
            ]
          : []),
      ],
    });
  }
  return manageProfile;
}
