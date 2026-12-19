import { sdfLineHeight } from "../fonts";
import { sdfTextMetrics } from "./text-measure";

export const NOTICE_FONT = "Onest600";
export const NOTICE_SIZE = 22;
export const NOTICE_LINE_HEIGHT = sdfLineHeight(NOTICE_FONT, NOTICE_SIZE);
export const NOTICE_PADDING_X = 24;
export const NOTICE_PADDING_Y = 14;
export const NOTICE_MIN_WIDTH = 440;
export const NOTICE_MAX_WIDTH = 640;
export const NOTICE_WIDTH_STEP = 40;
export const NOTICE_TARGET_LINES = 2;
export const NOTICE_BOTTOM = 1032;
export const NOTICE_CENTER = 960;
export const NOTICE_SETTINGS_CENTER = 1232;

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
  const spaceWidth = measure(" ");
  for (const paragraph of text.split("\n")) {
    let line = "";
    let lineWidth = 0;
    let pushed = 0;
    const push = (value: string) => {
      lines.push(value);
      line = "";
      lineWidth = 0;
      pushed++;
    };
    for (const word of paragraph.split(/[ \u200B]+/)) {
      if (!word) continue;
      let remaining = word;
      while (remaining.length > 0) {
        const wordWidth = measure(remaining);
        if (lineWidth === 0) {
          if (wordWidth <= maxWidth) {
            if (wordWidth + spaceWidth >= maxWidth) push(remaining);
            else {
              line = remaining;
              lineWidth = wordWidth;
            }
            remaining = "";
          } else {
            let take = remaining.length;
            while (take > 1 && measure(remaining.slice(0, take)) > maxWidth) take--;
            push(remaining.slice(0, take));
            remaining = remaining.slice(take);
          }
          continue;
        }
        const total = lineWidth + spaceWidth + wordWidth;
        if (total < maxWidth) {
          line += ` ${remaining}`;
          lineWidth = total;
          remaining = "";
        } else if (total === maxWidth) {
          push(`${line} ${remaining}`);
          remaining = "";
        } else {
          push(line);
        }
      }
    }
    if (lineWidth > 0 || pushed === 0) lines.push(line);
  }
  return lines.length > 0 ? lines : [""];
}

export function noticePillX(settings: boolean, width: number): number {
  return (settings ? NOTICE_SETTINGS_CENTER : NOTICE_CENTER) - width / 2;
}

export function noticePillLayout(text: string): NoticePillLayout {
  const measure = noticeMeasure();
  let width = NOTICE_MIN_WIDTH;
  let lines = noticeTextLines(text, width - NOTICE_PADDING_X * 2, measure);
  while (lines.length > NOTICE_TARGET_LINES && width < NOTICE_MAX_WIDTH) {
    width = Math.min(NOTICE_MAX_WIDTH, width + NOTICE_WIDTH_STEP);
    lines = noticeTextLines(text, width - NOTICE_PADDING_X * 2, measure);
  }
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
