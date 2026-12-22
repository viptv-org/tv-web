import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  NOTICE_BOTTOM,
  NOTICE_FONT,
  NOTICE_LINE_HEIGHT,
  NOTICE_MAX_WIDTH,
  NOTICE_MIN_WIDTH,
  NOTICE_PADDING_X,
  NOTICE_PADDING_Y,
  NOTICE_SETTINGS_MAX_WIDTH,
  NOTICE_SIZE,
  NOTICE_TARGET_LINES,
  noticePillLayout,
  noticePillX,
  noticeTextLines,
} from "../../src/tv-solid/remote/notice-pill-layout";
import { sdfTextMetrics } from "../../src/tv-solid/remote/text-measure";
import { LAYOUT } from "../../src/tv-solid/remote/layout";
import { NOT_READY_FALLBACK_NOTICE } from "../../src/tv-solid/remote/stand-in-clip";
import { ACCOUNT_SESSION_REQUIRED, OWNER_REQUIRED, PARENT_PIN_REQUIRED, NOT_AVAILABLE, refusalMessage } from "../../src/tv-solid/remote/refusals";
import { ADDON_ORDER_FAILED } from "../../src/tv-solid/remote/settings/addons";
import { surfaceRadius } from "../../src/tv-solid/surface-shape";

const root = resolve(__dirname, "../..");
const remoteRoot = join(root, "src/tv-solid/remote");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? sourceFiles(path) : /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

function notifyCalls(source: string): string[] {
  const calls: string[] = [];
  const pattern = /\bnotify\s*\(/g;
  for (let match = pattern.exec(source); match; match = pattern.exec(source)) {
    let depth = 1;
    let quote = "";
    let index = match.index + match[0].length;
    const start = index;
    while (index < source.length && depth > 0) {
      const char = source[index];
      if (quote) {
        if (char === "\\") index++;
        else if (char === quote) quote = "";
      } else if (char === '"' || char === "'" || char === "`") quote = char;
      else if (char === "(") depth++;
      else if (char === ")") depth--;
      index++;
    }
    calls.push(source.slice(start, index - 1));
  }
  return calls;
}

function stringLiterals(expression: string): string[] {
  const literals: string[] = [];
  for (const match of expression.matchAll(/(["'])((?:\\.|(?!\1).)*)\1/gs)) {
    literals.push(match[2].replace(/\\(["'\\])/g, "$1"));
  }
  for (const match of expression.matchAll(/`([^`]*)`/gs)) {
    const value = match[1];
    if (!value.includes("${")) literals.push(value);
  }
  return literals;
}

function allNoticeMessages(): string[] {
  const messages = new Set<string>([
    ACCOUNT_SESSION_REQUIRED,
    OWNER_REQUIRED,
    PARENT_PIN_REQUIRED,
    NOT_AVAILABLE,
    ADDON_ORDER_FAILED,
    refusalMessage(0, ""),
    refusalMessage(401, ""),
    refusalMessage(403, "account_session_required"),
    refusalMessage(403, "owner_required"),
    refusalMessage(403, "parent_required"),
    refusalMessage(403, "other"),
    refusalMessage(404, "metadata_not_found"),
    refusalMessage(409, "conflict"),
    refusalMessage(422, "calendar_unavailable"),
    refusalMessage(429, "rate_limited"),
    "Sync started for Fixture living room connection.",
    "Subtitles synced (−1:23)",
    NOT_READY_FALLBACK_NOTICE,
  ]);
  for (const file of sourceFiles(remoteRoot)) {
    const source = readFileSync(file, "utf8");
    for (const call of notifyCalls(source))
      for (const literal of stringLiterals(call))
        if (literal.trim()) messages.add(literal);
  }
  return [...messages];
}

describe("notice pill layout", () => {
  it("keeps every notify message inside the pill on one or two lines", () => {
    const messages = allNoticeMessages();
    expect(messages).toContain(ACCOUNT_SESSION_REQUIRED);
    expect(messages).toContain(OWNER_REQUIRED);
    expect(messages).toContain(ADDON_ORDER_FAILED);
    expect(messages).toContain("Couldn’t save this source choice on this device.");
    for (const message of messages) {
      for (const settings of [false, true]) {
        const layout = noticePillLayout(message, settings);
        const maxWidth = settings ? NOTICE_SETTINGS_MAX_WIDTH : NOTICE_MAX_WIDTH;
        expect(layout.width, message).toBeGreaterThanOrEqual(NOTICE_MIN_WIDTH);
        expect(layout.width, message).toBeLessThanOrEqual(maxWidth);
        expect(layout.lines, message).toBeLessThanOrEqual(NOTICE_TARGET_LINES);
        expect(layout.textWidth, message).toBe(layout.width - NOTICE_PADDING_X * 2);
        expect(layout.height, message).toBe(layout.textHeight + NOTICE_PADDING_Y * 2);
        expect(layout.textHeight, message).toBe(layout.lines * NOTICE_LINE_HEIGHT);
        expect(NOTICE_BOTTOM - layout.height, message).toBeGreaterThanOrEqual(0);
        expect(layout.centerY, message).toBe(layout.height / 2);
        const x = noticePillX(settings, layout.width);
        expect(x, message).toBeGreaterThanOrEqual(LAYOUT.inset);
        expect(x + layout.width, message).toBeLessThanOrEqual(LAYOUT.rightEdge);
      }
    }
  });

  it("fits the longest existing notice on one line inside the safe area", () => {
    const measure = sdfTextMetrics(`${NOTICE_SIZE}px ${NOTICE_FONT}`);
    const longest = allNoticeMessages()
      .filter(message => !message.includes("\n"))
      .sort((left, right) => measure.measureText(right).width - measure.measureText(left).width)[0];
    const layout = noticePillLayout(longest);
    expect(layout.lines, longest).toBe(1);
    expect(layout.width, longest).toBeLessThanOrEqual(NOTICE_MAX_WIDTH);
    expect(noticePillX(false, layout.width), longest).toBeGreaterThanOrEqual(LAYOUT.inset);
    expect(noticePillX(false, layout.width) + layout.width, longest).toBeLessThanOrEqual(LAYOUT.rightEdge);
    expect(noticePillLayout(NOT_READY_FALLBACK_NOTICE).lines).toBe(1);
  });

  it("widens the pill for the long household refusals up to the safe area", () => {
    for (const message of [ACCOUNT_SESSION_REQUIRED, OWNER_REQUIRED]) {
      const layout = noticePillLayout(message);
      expect(layout.width).toBeGreaterThan(NOTICE_MIN_WIDTH);
      expect(layout.width).toBeLessThanOrEqual(NOTICE_MAX_WIDTH);
      expect(layout.lines).toBeLessThanOrEqual(NOTICE_TARGET_LINES);
      expect(noticeTextLines(message, layout.textWidth).length).toBe(layout.lines);
      const x = noticePillX(false, layout.width);
      expect(x).toBeGreaterThanOrEqual(LAYOUT.inset);
      expect(x + layout.width).toBeLessThanOrEqual(LAYOUT.rightEdge);
    }
  });

  it("keeps a short notice on its original one-line pill", () => {
    expect(noticePillLayout("Added to My List")).toEqual({
      width: NOTICE_MIN_WIDTH,
      height: NOTICE_LINE_HEIGHT + NOTICE_PADDING_Y * 2,
      textWidth: NOTICE_MIN_WIDTH - NOTICE_PADDING_X * 2,
      textHeight: NOTICE_LINE_HEIGHT,
      lines: 1,
      textX: NOTICE_PADDING_X,
      centerY: (NOTICE_LINE_HEIGHT + NOTICE_PADDING_Y * 2) / 2,
    });
    expect(noticePillLayout("Couldn’t save the add-on order. Try again.").lines).toBe(1);
  });

  it("sizes a notice with a line break to its widest line instead of the full safe area", () => {
    const metrics = sdfTextMetrics(`${NOTICE_SIZE}px ${NOTICE_FONT}`);
    for (const message of ["First line\nSecond line", "The longer first line of the notice\nSecond line"]) {
      const layout = noticePillLayout(message);
      const widest = Math.max(...message.split("\n").map(line => metrics.measureText(line).width));
      expect(layout.width).toBe(Math.min(NOTICE_MAX_WIDTH, Math.max(NOTICE_MIN_WIDTH, Math.ceil(widest + 2 + NOTICE_PADDING_X * 2))));
      expect(layout.width).toBeLessThan(NOTICE_MAX_WIDTH);
      expect(layout.lines).toBe(2);
      expect(layout.height).toBe(NOTICE_LINE_HEIGHT * 2 + NOTICE_PADDING_Y * 2);
    }
  });

  it("keeps growing vertically for a message longer than two full-width lines", () => {
    const message = Array.from({ length: 30 }, (_, index) => `Refusal sentence ${index + 1}`).join(" ");
    const layout = noticePillLayout(message);
    expect(layout.width).toBeLessThanOrEqual(NOTICE_MAX_WIDTH);
    expect(layout.width).toBeGreaterThanOrEqual(NOTICE_MIN_WIDTH);
    expect(layout.lines).toBeGreaterThan(NOTICE_TARGET_LINES);
    expect(layout.textHeight).toBe(layout.lines * NOTICE_LINE_HEIGHT);
    expect(layout.height).toBe(layout.textHeight + NOTICE_PADDING_Y * 2);
  });

  it("keeps the pill radius for every height the notice grows to", () => {
    expect(surfaceRadius("pill", 440, 56)).toBe(28);
    expect(surfaceRadius("pill", 600, 84)).toBe(42);
    expect(surfaceRadius("pill", 440, 112)).toBe(56);
  });

  it("centres a wider pill on the same page anchor", () => {
    expect(noticePillX(false, 440)).toBe(740);
    expect(noticePillX(true, 440)).toBe(1012);
    expect(noticePillX(false, 600) + 300).toBe(960);
    expect(noticePillX(true, 600) + 300).toBe(1232);
  });
});
