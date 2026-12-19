import { describe, expect, it } from "vitest";
import { playbackFailureMessage, refusalMessage } from "../../src/tv-solid/remote/refusals";

describe("playback preparation failure copy", () => {
  it("names the upstream source separately from the gateway", () => {
    for (const code of ["source_unavailable", "source_preparation_failed", "egress_unavailable"]) {
      expect(playbackFailureMessage(code)).toContain("upstream source");
      expect(refusalMessage(502, code)).toBe(playbackFailureMessage(code));
    }
    expect(playbackFailureMessage("gateway_startup_timeout")).toContain("gateway timed out");
    expect(playbackFailureMessage("gateway_unavailable")).toContain("gateway could not be reached");
    expect(playbackFailureMessage("gateway_processing_failed")).toContain("gateway failed internally");
  });

  it("accepts hyphenated client codes and leaves non-playback refusals unchanged", () => {
    expect(playbackFailureMessage("gateway-unavailable")).toContain("gateway could not be reached");
    expect(playbackFailureMessage("account_session_required")).toBeUndefined();
    expect(refusalMessage(403, "account_session_required")).toBe("Change this from an account session on the VIPTV website. A parent PIN cannot unlock it on this TV.");
    expect(refusalMessage(503, "request_failed")).toBe("Couldn’t connect. Try again.");
  });
});
