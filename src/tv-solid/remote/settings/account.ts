import type { Accessor } from "solid-js";
import type { Item } from "../app-types";
import type { DialogActions } from "../feature-ports";
export function accountSettings(options: {
    email: Accessor<string>;
    serverOrigin?: string;
    dialogs: Pick<DialogActions, "open" | "close">;
    signOut: () => Promise<void>;
    changeServer?: () => Promise<void>;
}): Item[] {
    const { email: accountEmail } = options;
    const { open: openOverlay, close: closeOverlay } = options.dialogs;
    const items: Item[] = [
        {
            id: "email",
            label: "Email",
            value: accountEmail() || "—",
            run: () => { },
        },
        {
            id: "logout",
            label: "Sign out of this TV",
            run: () => openOverlay({
                kind: "confirm",
                title: "Sign out of this TV?",
                description: "Your profiles, My List and progress stay on your account.",
                items: [
                    { id: "cancel", label: "Stay signed in", run: closeOverlay },
                    {
                        id: "confirm",
                        label: "Sign out",
                        run: options.signOut,
                    },
                ],
            }),
        },
    ];
    if (options.changeServer) {
        items.push({
            id: "change-server",
            label: "Change server",
            value: options.serverOrigin?.replace(/^https:\/\//, ""),
            run: () => openOverlay({
                kind: "confirm",
                title: "Change server?",
                description: "This signs you out of this TV and lets you connect to another VIPTV server.",
                items: [
                    { id: "cancel", label: "Keep current server", run: closeOverlay },
                    {
                        id: "confirm",
                        label: "Change server",
                        run: options.changeServer!,
                    },
                ],
            }),
        });
    }
    return items;
}
