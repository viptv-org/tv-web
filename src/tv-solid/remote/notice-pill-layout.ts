import { sdfLineHeight } from "../fonts";
import { CONTENT_WIDTH, LAYOUT } from "./layout";
import { sdfTextMetrics } from "./text-measure";

export const NOTICE_FONT = "Onest600";
export const NOTICE_SIZE = 22;
export const NOTICE_LINE_HEIGHT = sdfLineHeight(NOTICE_FONT, NOTICE_SIZE);
export const NOTICE_PADDING_X = 24;
export const NOTICE_PADDING_Y = 14;
export const NOTICE_MIN_WIDTH = 440;
export const NOTICE_MAX_WIDTH = CONTENT_WIDTH;
export const NOTICE_WIDTH_STEP = 40;
export const NOTICE_TARGET_LINES = 2;
export const NOTICE_BOTTOM = 1032;
export const NOTICE_CENTER = 960;
export const NOTICE_SETTINGS_CENTER = 1232;
export const NOTICE_SETTINGS_MAX_WIDTH = 2 * Math.min(
  NOTICE_SETTINGS_CENTER - LAYOUT.inset,
  LAYOUT.rightEdge - NOTICE_SETTINGS_CENTER,
);

export type NoticePillLayout = {
  width: number;
  height: number;
  textWidth: number;
  textHeight: number;
  lines: number;
  textX: number;
  centerY: number;
};

const noticeMeasure = () => {
  const metrics = sdfTextMetrics(`${NOTICE_SIZE}px ${NOTICE_FONT}`);
  return (value: string) => metrics.measureText(value).width;
};

export function noticeTextLines(
  text: string,
  maxWidth: number,
  measure: (value: string) => number = noticeMeasure(),
): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    const before = lines.length;
    let line = "";
    const push = (value: string) => {
      lines.push(value);
      line = "";
    };
    for (const word of paragraph.split(/[ \u200B]+/)) {
      if (!word) continue;
      let remaining = word;
      while (remaining.length > 0) {
        if (!line) {
          if (measure(remaining) <= maxWidth) {
            line = remaining;
            remaining = "";
            continue;
          }
          let take = remaining.length;
          while (take > 1 && measure(remaining.slice(0, take)) > maxWidth) take--;
          push(remaining.slice(0, take));
          remaining = remaining.slice(take);
          continue;
        }
        const candidate = `${line} ${remaining}`;
        if (measure(candidate) <= maxWidth) {
          line = candidate;
          remaining = "";
        } else {
          push(line);
        }
      }
    }
    if (line || lines.length === before) lines.push(line);
  }
  return lines.length > 0 ? lines : [""];
}

export function noticePillX(settings: boolean, width: number): number {
  return (settings ? NOTICE_SETTINGS_CENTER : NOTICE_CENTER) - width / 2;
}

export function noticePillLayout(text: string, settings = false): NoticePillLayout {
  const measure = noticeMeasure();
  const maxWidth = settings ? NOTICE_SETTINGS_MAX_WIDTH : NOTICE_MAX_WIDTH;
  const maxTextWidth = maxWidth - NOTICE_PADDING_X * 2;
  const singleLine = !text.includes("\n") && measure(text) <= maxTextWidth;
  const lines = singleLine ? [text] : noticeTextLines(text, maxTextWidth, measure);
  const widest = Math.max(...lines.map(measure));
  const width = singleLine
    ? Math.min(maxWidth, Math.max(NOTICE_MIN_WIDTH, Math.ceil(widest + 2 + NOTICE_PADDING_X * 2)))
    : maxWidth;
  const textWidth = width - NOTICE_PADDING_X * 2;
  const textHeight = lines.length * NOTICE_LINE_HEIGHT;
  const height = textHeight + NOTICE_PADDING_Y * 2;
  return {
    width,
    height,
    textWidth,
    textHeight,
    lines: lines.length,
    textX: NOTICE_PADDING_X,
    centerY: height / 2,
  };
}
