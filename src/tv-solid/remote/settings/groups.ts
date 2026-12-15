export const SETTINGS_GROUPS: readonly { label: string; tabs: readonly string[] }[] = [
  { label: "Profile", tabs: ["Profiles", "Parental controls"] },
  { label: "Playback", tabs: ["Playback", "Subtitles & audio"] },
  { label: "Account", tabs: ["Account", "Add-ons", "Source integrations"] },
  { label: "This device", tabs: ["Display"] },
  { label: "About & Help", tabs: ["About"] },
];

export const SETTINGS_TABS: readonly string[] = SETTINGS_GROUPS.flatMap(group => group.tabs);

export const SETTINGS_RAIL = {
  top: 164,
  rowHeight: 64,
  rowPitch: 72,
  labelHeight: 24,
  labelGap: 8,
  groupGap: 24,
} as const;

export interface SettingsRailLayout {
  labels: { text: string; y: number }[];
  rows: number[];
}

export function settingsRailLayout(tabs: readonly string[]): SettingsRailLayout {
  const groupOf = (tab: string) => SETTINGS_GROUPS.find(group => group.tabs.includes(tab))?.label;
  const labels: SettingsRailLayout["labels"] = [];
  const rows: number[] = [];
  let y = SETTINGS_RAIL.top;
  let current: string | undefined;
  tabs.forEach((tab, index) => {
    const group = groupOf(tab);
    if (index === 0 || group !== current) {
      if (index > 0) y += SETTINGS_RAIL.rowHeight + SETTINGS_RAIL.groupGap;
      if (group) {
        labels.push({ text: group.toUpperCase(), y });
        y += SETTINGS_RAIL.labelHeight + SETTINGS_RAIL.labelGap;
      }
      current = group;
    } else {
      y += SETTINGS_RAIL.rowPitch;
    }
    rows.push(y);
  });
  return { labels, rows };
}
