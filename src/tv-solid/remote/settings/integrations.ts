import { segment } from "../api";
import type { IntegrationSchema } from "../app-types";
import { ACCOUNT_SESSION_REQUIRED, ACCOUNT_SESSION_REQUIRED_ROW } from "../refusals";
import type { HouseholdSettings } from "./ports";
export function createIntegrationSettings(options: HouseholdSettings & { iptvRequest?: HouseholdSettings["request"] }) {
    const { request: call, iptvRequest, mayWrite: mayWriteHousehold, prompt: edit, notify } = options;
    const { open: openOverlay, update: updateOverlay, close: closeOverlay } = options.dialogs;
    async function loadIntegrations(signal: AbortSignal) {
        const write = await mayWriteHousehold();
        const value = await call<{
            revision: number;
            schemas: IntegrationSchema[];
        }>(options.path("/source-integrations"), "GET", undefined, signal);
        const rows = value.schemas
            .filter((schema) => schema.runtime_enabled && schema.state !== "Unavailable")
            .map((schema) => {
            const enabledCount = schema.saved_providers?.length ?? schema.saved_provider_count ?? 0;
            return ({
                id: schema.plugin_id,
                label: schema.name,
                value: schema.state === "Ready" ? "Connected" : write ? "Set up" : "",
                // Saving or removing an integration is an account-owner write; the
                // TV only reads it. Saying so beats a form that cannot save.
                description: write
                    ? enabledCount
                        ? `${enabledCount} ${enabledCount === 1 ? "provider" : "providers"} enabled`
                        : undefined
                    : ACCOUNT_SESSION_REQUIRED_ROW,
                run: write
                    ? () => integrationForm(schema, value.revision)
                    : () => notify(ACCOUNT_SESSION_REQUIRED),
            });
        });
        type IptvConnectionSummary = {
            id: number;
            name: string;
            enabled: boolean;
            filter_adult?: boolean;
            live_count?: number;
            vod_count?: number;
            series_count?: number;
            account_info?: {
                status?: string;
                active_cons?: number;
                max_connections?: number;
            } | null;
        };
        type LiveViewSettingsSummary = {
            mode?: string;
            active_lineup_id?: string | null;
            combine_sources?: boolean;
            auto_epg_heal?: boolean;
        };
        const [iptvResult, liveSettingsResult] = iptvRequest
            ? await Promise.all([
                iptvRequest<{ connections?: IptvConnectionSummary[] }>("/api/iptv/connections", "GET", undefined, signal).catch(() => null),
                iptvRequest<LiveViewSettingsSummary>("/api/iptv/live/settings", "GET", undefined, signal).catch(() => null),
            ])
            : [null, null];
        const connections = Array.isArray(iptvResult?.connections) ? iptvResult.connections : [];
        const iptvRows = connections.map((conn) => {
            const info = conn.account_info;
            const status = info?.status || (conn.enabled ? "Active" : "Paused");
            const parts: string[] = [];
            if (info?.active_cons !== undefined && info?.max_connections !== undefined) {
                parts.push(`${info.active_cons}/${info.max_connections} conn`);
            }
            if ((conn.live_count ?? 0) > 0) parts.push(`${conn.live_count} live`);
            if ((conn.vod_count ?? 0) > 0) parts.push(`${conn.vod_count} movies`);
            if ((conn.series_count ?? 0) > 0) parts.push(`${conn.series_count} series`);
            if (conn.filter_adult !== false) parts.push("XXX filtered");
            return {
                id: `iptv:${conn.id}`,
                label: conn.name,
                value: status,
                description: parts.length ? parts.join(" · ") : (write ? "IPTV / Xtream account" : ACCOUNT_SESSION_REQUIRED_ROW),
                run: write
                    ? () => openOverlay({
                        kind: "choices",
                        title: conn.name,
                        items: [
                            {
                                id: "toggle-adult",
                                label: conn.filter_adult !== false ? "Allow adult (XXX) content" : "Filter adult (XXX) content",
                                run: async () => {
                                    await call(`/api/iptv/connections/${conn.id}`, "PATCH", { filter_adult: conn.filter_adult === false });
                                    closeOverlay();
                                    await options.reload();
                                },
                            },
                            {
                                id: "sync",
                                label: "Sync catalog now",
                                run: async () => {
                                    await call(`/api/iptv/connections/${conn.id}/sync`, "POST", {});
                                    closeOverlay();
                                    notify(`Sync started for ${conn.name}.`);
                                    await options.reload();
                                },
                            },
                            {
                                id: "check",
                                label: "Refresh account info",
                                run: async () => {
                                    await call(`/api/iptv/connections/${conn.id}/check`, "POST", {});
                                    closeOverlay();
                                    await options.reload();
                                },
                            },
                        ],
                    })
                    : () => notify(ACCOUNT_SESSION_REQUIRED),
            };
        });
        const modeRows = liveSettingsResult?.mode
            ? [{
                id: "live-tv-mode",
                label: "Live TV mode",
                value: liveSettingsResult.mode === "lineup"
                    ? (liveSettingsResult.active_lineup_id ? `Lineup (${liveSettingsResult.active_lineup_id})` : "Rebuilt lineup")
                    : liveSettingsResult.mode === "combined"
                        ? "Combined sources"
                        : "Raw categories",
                description: write ? "Switch between Raw categories, Combined sources, or your Rebuilt lineup." : ACCOUNT_SESSION_REQUIRED_ROW,
                run: write
                    ? () => openOverlay({
                        kind: "choices",
                        title: "Live TV mode",
                        items: [
                            { id: "raw", label: "Raw categories", value: liveSettingsResult.mode === "raw" ? "✓" : "", run: async () => { await call("/api/iptv/live/settings", "PUT", { mode: "raw" }); closeOverlay(); await options.reload(); } },
                            { id: "combined", label: "Combined sources", value: liveSettingsResult.mode === "combined" ? "✓" : "", run: async () => { await call("/api/iptv/live/settings", "PUT", { mode: "combined", combine_sources: true }); closeOverlay(); await options.reload(); } },
                            { id: "lineup", label: "Rebuilt lineup", value: liveSettingsResult.mode === "lineup" ? "✓" : "", run: async () => { await call("/api/iptv/live/settings", "PUT", { mode: "lineup" }); closeOverlay(); await options.reload(); } },
                        ],
                    })
                    : () => notify(ACCOUNT_SESSION_REQUIRED),
            }]
            : [];
        return [...iptvRows, ...modeRows, ...rows];
    }
    function integrationForm(schema: IntegrationSchema, revision: number) {
        const draft: Record<string, string | string[]> = {};
        if (schema.saved_providers?.length) {
            draft.providers = [...schema.saved_providers];
        }
        const openProviders = (inPlace = false) => {
            const selected = (draft.providers as string[] | undefined) ?? [];
            const modal = {
                kind: "choices" as const,
                title: "Providers",
                description: `${selected.length} of ${schema.maximum_providers} enabled · Select to toggle`,
                items: [
                    ...schema.provider_choices.map((provider) => {
                        const enabled = selected.includes(provider.id);
                        return {
                            id: provider.id,
                            label: provider.label,
                            value: enabled ? "✓ Enabled" : "Off",
                            run: () => {
                                const current = (draft.providers as string[] | undefined) ?? [];
                                if (current.includes(provider.id)) {
                                    draft.providers = current.filter((id) => id !== provider.id);
                                }
                                else {
                                    draft.providers = [...current, provider.id].slice(-schema.maximum_providers);
                                }
                                openProviders(true);
                            },
                        };
                    }),
                    { id: "done", label: "Done", run: openForm },
                ],
            };
            if (inPlace && updateOverlay)
                updateOverlay(modal);
            else
                openOverlay(modal);
        };
        const openForm = () => openOverlay({
            kind: "choices",
            title: schema.name,
            items: [
                ...schema.credential_fields.map((field) => ({
                    id: field.id,
                    label: field.label,
                    value: draft[field.id]
                        ? "Entered"
                        : schema.state === "Ready"
                            ? "Saved"
                            : "",
                    run: () => edit(field.label, async (value) => {
                        draft[field.id] = value;
                        openForm();
                    }, "", field.secret),
                })),
                ...(schema.provider_choices.length
                    ? [
                        {
                            id: "providers",
                            label: "Providers",
                            value: `${(draft.providers as string[] | undefined)?.length ?? schema.saved_provider_count ?? 0} selected`,
                            run: () => openProviders(false),
                        },
                    ]
                    : []),
                {
                    id: "save",
                    label: "Save",
                    run: async () => {
                        await call(options.path("/source-integrations"), "PUT", {
                            revision,
                            plugin_id: schema.plugin_id,
                            configuration: draft,
                        });
                        closeOverlay();
                        await options.reload();
                    },
                },
                ...(schema.connection_id
                    ? [
                        {
                            id: "remove",
                            label: "Remove integration",
                            run: () => openOverlay({
                                kind: "confirm",
                                title: `Remove ${schema.name}?`,
                                items: [
                                    { id: "cancel", label: "Cancel", run: openForm },
                                    {
                                        id: "remove",
                                        label: "Remove",
                                        run: async () => {
                                            await call(options.path(`/source-integrations/${segment(schema.connection_id!)}?revision=${revision}`), "DELETE");
                                            closeOverlay();
                                            await options.reload();
                                        },
                                    },
                                ],
                            }),
                        },
                    ]
                    : []),
            ],
        });
        openForm();
    }
    return loadIntegrations;
}
