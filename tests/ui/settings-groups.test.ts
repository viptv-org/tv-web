import { describe, expect, it } from "vitest";
import { createSignal } from "solid-js";
import { SETTINGS_GROUPS, SETTINGS_RAIL, SETTINGS_TABS, settingsRailLayout } from "../../src/tv-solid/remote/settings/groups";
import { createSettingsNavigation } from "../../src/tv-solid/remote/navigation/settings";

describe("Settings groups (ACCT-SPLIT-001)", () => {
  it("orders the groups Profile, Playback, Account, This device, About & Help with About last", () => {
    expect(SETTINGS_GROUPS.map(group => group.label)).toEqual(["Profile", "Playback", "Account", "This device", "About & Help"]);
    expect(SETTINGS_TABS).toEqual([
      "Profiles", "Parental controls",
      "Playback", "Subtitles & audio",
      "Account", "Add-ons", "Source integrations",
      "Display",
      "About",
    ]);
    expect(SETTINGS_TABS.at(-1)).toBe("About");
  });

  it("draws one heading per group above its first row, inside the 1080 frame, never over a row", () => {
    const { labels, rows } = settingsRailLayout(SETTINGS_TABS);
    expect(labels.map(label => label.text)).toEqual(["PROFILE", "PLAYBACK", "ACCOUNT", "THIS DEVICE", "ABOUT & HELP"]);
    expect(rows).toHaveLength(SETTINGS_TABS.length);
    let first = 0;
    SETTINGS_GROUPS.forEach((group, index) => {
      expect(labels[index].y + SETTINGS_RAIL.labelHeight).toBeLessThanOrEqual(rows[first]);
      if (first > 0) expect(labels[index].y).toBeGreaterThan(rows[first - 1] + SETTINGS_RAIL.rowHeight);
      first += group.tabs.length;
    });
    rows.slice(1).forEach((y, index) => expect(y - rows[index]).toBeGreaterThanOrEqual(SETTINGS_RAIL.rowHeight));
    expect(labels[0].y).toBeGreaterThanOrEqual(150);
    expect(rows.at(-1)! + SETTINGS_RAIL.rowHeight).toBeLessThanOrEqual(1080 - 40);
  });

  it("walks every row with Down and Up, skipping the headings, and stops at both ends", () => {
    const [zone, setZone] = createSignal("settings-nav");
    const [column, setColumn] = createSignal(0);
    const [tab, setTab] = createSignal(0);
    const navigate = createSettingsNavigation({
      focus: { zone, column, setZone, setColumn } as never,
      tab, tabCount: SETTINGS_TABS.length, items: () => [],
      load: setTab, fail: error => { throw error; },
    });
    const visited = [SETTINGS_TABS[tab()]];
    for (let i = 0; i < SETTINGS_TABS.length + 2; i++) {
      navigate(0, 1);
      if (visited.at(-1) !== SETTINGS_TABS[tab()]) visited.push(SETTINGS_TABS[tab()]);
    }
    expect(visited).toEqual([...SETTINGS_TABS]);
    expect(SETTINGS_TABS[tab()]).toBe("About");
    for (let i = 0; i < SETTINGS_TABS.length + 2; i++) navigate(0, -1);
    expect(tab()).toBe(0);
    expect(zone()).toBe("settings-nav");
  });
});
