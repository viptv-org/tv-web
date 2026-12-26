export type SourceMenuOption = {
  id: string;
  label: string;
  count: number;
  height?: number;
  provider?: string;
};

export const sourceActionOptions = [
      {
        id: "direct",
        label: "Direct play",
        detail: "Try the original stream if this device can play it.",
      },
      {
        id: "gateway",
        label: "Play with gateway",
        detail: "Server delivery · transcodes when needed",
      },
      { id: "cancel", label: "Cancel", detail: "" },
    ];
