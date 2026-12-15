import { RemoteError } from "../api";
import type { Item } from "../app-types";
import { ACCOUNT_SESSION_REQUIRED, ACCOUNT_SESSION_REQUIRED_ROW } from "../refusals";
import type { HouseholdSettings } from "./ports";

export const ADDON_ORDER_FAILED = "Couldn’t save the add-on order. Try again.";

type Addon = { id: number; name: string };
type Activation = { connection_id: string; enabled: boolean };

export interface AddonSettings extends HouseholdSettings {
    present: (rows: Item[], focus: string) => void;
}

function orderFailure(error: unknown) {
    return error instanceof RemoteError && error.status === 403 ? error.message : ADDON_ORDER_FAILED;
}

export function createAddonSettings(options: AddonSettings) {
    const { request: call, mayWrite: mayWriteHousehold, prompt: edit, notify, present } = options;
    const { open: openOverlay, close: closeOverlay, dismiss: dismissOverlay } = options.dialogs;
    return async (signal: AbortSignal): Promise<Item[]> => {
        const write = await mayWriteHousehold();
        const [inventory, states] = await Promise.all([
            call<{ items: Addon[] }>("/api/addons?limit=200", "GET", undefined, signal),
            call<{ addons: Activation[] }>(options.path("/addon-activation"), "GET", undefined, signal),
        ]);
        let shown = inventory.items;
        let confirmed = shown;
        let latest = 0;
        let saving = Promise.resolve();

        function move(id: number, delta: number) {
            const from = shown.findIndex((addon) => addon.id === id);
            const to = from + delta;
            if (from < 0 || to < 0 || to >= shown.length) return;
            const next = [...shown];
            [next[from], next[to]] = [next[to], next[from]];
            shown = next;
            const ticket = ++latest;
            closeOverlay();
            present(rows(next), String(id));
            saving = saving.then(async () => {
                try {
                    const saved = await call<{ items: Addon[] }>("/api/addons/order", "PUT", { addon_ids: next.map((addon) => addon.id) });
                    confirmed = saved.items;
                    if (ticket === latest && saved.items.map((addon) => addon.id).join() !== shown.map((addon) => addon.id).join()) {
                        shown = saved.items;
                        present(rows(shown), String(id));
                    }
                } catch (error) {
                    if (ticket !== latest) return;
                    shown = confirmed;
                    present(rows(shown), String(id));
                    notify(orderFailure(error));
                }
            });
        }

        function rows(order: Addon[]): Item[] {
            return [
                // Installing and removing add-ons is an account-owner write. A paired
                // TV can only enable an installed add-on for its own profile.
                ...(write
                    ? [
                        {
                            id: "add",
                            label: "Add by address",
                            run: () => edit("Add-on address", async (address) => {
                                const installed = await call<{
                                    id: number;
                                }>("/api/addons", "POST", { manifest_url: address });
                                await call(options.path("/addon-activation"), "PUT", {
                                    connection_id: `addon:${installed.id}`,
                                    enabled: true,
                                });
                                closeOverlay();
                                await options.reload();
                            }),
                        },
                    ]
                    : [
                        {
                            id: "add",
                            label: "Add or remove add-ons",
                            value: "On the web",
                            description: ACCOUNT_SESSION_REQUIRED_ROW,
                            run: () => notify(ACCOUNT_SESSION_REQUIRED),
                        },
                    ]),
                ...order.map((addon, index) => {
                    const state = states.addons.find((item) => item.connection_id === `addon:${addon.id}`);
                    return {
                        id: String(addon.id),
                        label: addon.name,
                        value: state
                            ? state.enabled
                                ? "Enabled"
                                : "Disabled"
                            : "Disabled for account",
                        run: () => !write && !state
                            ? notify(ACCOUNT_SESSION_REQUIRED)
                            : openOverlay({
                                kind: "choices",
                                title: addon.name,
                                items: [
                                    ...(state
                                        ? [
                                            {
                                                id: "enabled",
                                                label: state.enabled
                                                    ? "Disable for this profile"
                                                    : "Enable for this profile",
                                                run: async () => {
                                                    await call(options.path("/addon-activation"), "PUT", {
                                                        connection_id: state.connection_id,
                                                        enabled: !state.enabled,
                                                    });
                                                    closeOverlay();
                                                    await options.reload();
                                                },
                                            },
                                        ]
                                        : []),
                                    ...(write && index > 0
                                        ? [{ id: "move-up", label: "Move up", run: () => move(addon.id, -1) }]
                                        : []),
                                    ...(write && index < order.length - 1
                                        ? [{ id: "move-down", label: "Move down", run: () => move(addon.id, 1) }]
                                        : []),
                                    ...(write
                                        ? [
                                            {
                                                id: "remove",
                                                label: "Remove add-on",
                                                run: () => openOverlay({
                                                    kind: "confirm",
                                                    title: `Remove ${addon.name}?`,
                                                    items: [
                                                        {
                                                            id: "cancel",
                                                            label: "Cancel",
                                                            run: dismissOverlay,
                                                        },
                                                        {
                                                            id: "remove",
                                                            label: "Remove",
                                                            run: async () => {
                                                                await call(`/api/addons/${addon.id}`, "DELETE");
                                                                closeOverlay();
                                                                await options.reload();
                                                            },
                                                        },
                                                    ],
                                                }, true),
                                            },
                                        ]
                                        : []),
                                ],
                            }),
                    };
                }),
            ];
        }

        return rows(shown);
    };
}
