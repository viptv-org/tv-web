import { UPDATE_REQUIRED_MESSAGE } from "./updates";

/**
 * A paired TV holds a `device` session. The server's household guard refuses
 * every write from one with `account_session_required`, and no parent PIN
 * changes a session role. A refusal therefore has to name the remedy that can
 * work: an account session. Only the PIN family may ask for a PIN.
 */

/** Household writes refused because this is a paired device, not an account. */
export const ACCOUNT_SESSION_REQUIRED =
  "Change this from an account session on the VIPTV website. A parent PIN cannot unlock it on this TV.";

/** Household writes refused because the account session is not the owner. */
export const OWNER_REQUIRED =
  "Only the account owner can change household settings. Ask the owner to sign in on the website.";

/** A write refused until the parent PIN is unlocked. */
export const PARENT_PIN_REQUIRED = "Unlock the parent PIN to continue.";

/** Any other refusal, stated without promising a remedy that may not exist. */
export const NOT_AVAILABLE = "This isn’t available for this account.";

/** The settings-board line that replaces a household write this session cannot
 * make. Short enough for one row; the full refusal is shown on selection. */
export const ACCOUNT_SESSION_REQUIRED_ROW =
  "Change this on the VIPTV website — a parent PIN cannot unlock it here.";

const parentPinCodes = [
  "parent_required",
  "parent_pin_invalid",
  "parent_pin_incorrect",
];

const playbackFailureCopy: Record<string, string> = {
  startup_timeout: "The playback gateway timed out preparing this source. The upstream source may be slow or the gateway may be stuck. Try again or choose another source.",
  gateway_startup_timeout: "The playback gateway timed out preparing this source. The upstream source may be slow or the gateway may be stuck. Try again or choose another source.",
  gateway_timeout: "The playback gateway timed out preparing this source. The upstream source may be slow or the gateway may be stuck. Try again or choose another source.",
  playback_control_timeout: "The playback gateway timed out preparing this source. The upstream source may be slow or the gateway may be stuck. Try again or choose another source.",
  source_unavailable: "The upstream source could not be reached or inspected. Check the source URL or choose another source.",
  source_preparation_failed: "The upstream source could not be reached or inspected. Check the source URL or choose another source.",
  egress_unavailable: "The upstream source could not be reached or inspected. Check the source URL or choose another source.",
  source_expired: "The upstream source expired. Choose another source or try again.",
  gateway_unavailable: "The playback gateway could not be reached or failed internally. Check the gateway connection or logs, or try again shortly.",
  gateway_not_ready: "The playback gateway is not ready. Wait a moment and try again.",
  gateway_dns_unavailable: "The playback gateway's address could not be resolved. Check the gateway connection.",
  gateway_processing_failed: "The playback gateway failed internally while preparing this stream. Check the gateway logs or choose another source.",
  gateway_capacity: "Playback capacity is currently full. Stop another stream or try again shortly.",
  playback_capacity: "Playback capacity is currently full. Stop another stream or try again shortly.",
  gateway_encoder_capacity: "The gateway has no encoder capacity for this source right now. Try again or choose another source.",
  gateway_cleanup_pending: "The previous stream is still being closed. Try again shortly.",
  gateway_worker_unavailable: "The gateway's torrent worker is unavailable. Try again shortly.",
  delivery_unsupported: "This source cannot be delivered with this device's playback capabilities. Choose another source or use a different device.",
  compatible_delivery_required: "The gateway could not convert this source into a compatible stream. Try again or choose another source.",
  provider_connection_limit: "This IPTV provider has reached its connection limit. Stop another stream or choose another provider.",
};

/** The user-facing copy for a playback preparation failure, when the code names one. */
export function playbackFailureMessage(code: string | undefined): string | undefined {
  if (!code) return undefined;
  return playbackFailureCopy[code.toLowerCase().replace(/-/g, "_")];
}

/** The user-facing message for a refused request. */
export function refusalMessage(status: number, code: string): string {
  const playback = playbackFailureMessage(code);
  if (playback) return playback;
  if (status === 404 && code === "metadata_not_found") return "This title is no longer available.";
  if (status === 401) return "Sign in again to continue.";
  if (status === 403) {
    if (code === "account_session_required") return ACCOUNT_SESSION_REQUIRED;
    if (code === "owner_required") return OWNER_REQUIRED;
    if (parentPinCodes.includes(code)) return PARENT_PIN_REQUIRED;
    return NOT_AVAILABLE;
  }
  if (status === 409 && code === "client_update_required")
    return UPDATE_REQUIRED_MESSAGE;
  if (status === 409)
    return "This changed on another device. Refresh and try again.";
  if (status === 422 && code === "calendar_unavailable")
    return "Calendar isn’t available for this profile.";
  if (status === 429) return "Too many requests. Try again shortly.";
  return "Couldn’t connect. Try again.";
}

/**
 * Whether the settings board may offer a household write. `undefined` means the
 * capability is not known yet (bootstrap omits it), so the control stays and a
 * refusal explains itself rather than the board guessing.
 */
export function offersHouseholdWrite(manageAccount: boolean | undefined) {
  return manageAccount !== false;
}