export const CHOICE_PANEL = {
  titleY: 72,
  titleWidth: 692,
  titleSize: 44,
  titleLine: 44 * 1.15,
  descriptionY: 150,
  descriptionSize: 22,
  descriptionLine: 28,
  listTop: 230,
  rowHeight: 88,
  rowPitch: 104,
  maxRows: 7,
  bottom: 1040,
} as const;

export interface ChoicePanelLayout {
  descriptionY: number;
  listTop: number;
  visibleRows: number;
}

const extraLines = (height: number, line: number) => Math.max(0, height - line);

export function choicePanelLayout(input: {
  titleHeight: number;
  descriptionHeight: number;
  scale: number;
}): ChoicePanelLayout {
  const extraTitle = extraLines(input.titleHeight, CHOICE_PANEL.titleLine * input.scale);
  const extraDescription = extraLines(
    input.descriptionHeight,
    CHOICE_PANEL.descriptionLine * input.scale,
  );
  const descriptionY = CHOICE_PANEL.descriptionY + extraTitle;
  const listTop = CHOICE_PANEL.listTop + extraTitle + extraDescription;
  const fit =
    Math.floor(
      (CHOICE_PANEL.bottom - listTop - CHOICE_PANEL.rowHeight) / CHOICE_PANEL.rowPitch,
    ) + 1;
  return {
    descriptionY,
    listTop,
    visibleRows: Math.max(0, Math.min(CHOICE_PANEL.maxRows, fit)),
  };
}

export function choiceTitleMaxLines(input: { descriptionHeight: number; scale: number }) {
  const titleLine = CHOICE_PANEL.titleLine * input.scale;
  const extraDescription = extraLines(
    input.descriptionHeight,
    CHOICE_PANEL.descriptionLine * input.scale,
  );
  const room =
    CHOICE_PANEL.bottom - CHOICE_PANEL.rowHeight - CHOICE_PANEL.listTop - extraDescription;
  return Math.max(1, Math.floor((titleLine + room) / titleLine));
}
