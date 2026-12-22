import { describe, expect, it } from "vitest";
import { wrapRokuText } from "../../src/tv-solid/platform/roku-text-wrap";

const measure = (value: string) => Array.from(value).length * 10;

function wrap(text: string, maxWidth: number, maxLines: number) {
  return wrapRokuText({ text, maxWidth, maxLines, measure });
}

describe("Roku native text wrapping", () => {
  it("keeps explicit line breaks for two speakers on two lines", () => {
    const result = wrap("I'm home.\nWho's there?", 200, 3);
    expect(result.lines).toEqual(["I'm home.", "Who's there?"]);
    expect(result.text).toBe("I'm home.\nWho's there?");
    expect(result.truncated).toBe(false);
  });

  it("wraps a long line after a short one without merging them", () => {
    const result = wrap(
      "Hi.\nThis is a long line that needs wrapping across several shorter lines.",
      200,
      5,
    );
    expect(result.lines).toEqual([
      "Hi.",
      "This is a long line",
      "that needs wrapping",
      "across several",
      "shorter lines.",
    ]);
    expect(result.truncated).toBe(false);
  });

  it("counts explicit and wrapped lines against the limit", () => {
    expect(wrap("one\ntwo\nthree\nfour", 200, 3).lines).toEqual(["one", "two", "three…"]);
    const wrapped = wrap(`Hi.\n${"word ".repeat(10).trim()}`, 60, 3);
    expect(wrapped.lines).toHaveLength(3);
    expect(wrapped.lines[0]).toBe("Hi.");
    expect(wrapped.lines[2].endsWith("…")).toBe(true);
    expect(wrapped.truncated).toBe(true);
  });

  it("fits the ellipsis inside the box", () => {
    expect(wrap("Hi.\nlongword", 60, 2).lines).toEqual(["Hi.", "longw…"]);
  });

  it("breaks a word wider than the box", () => {
    const result = wrap("Supercalifragilistic", 80, 10);
    expect(result.lines).toEqual(["Supercal", "ifragili", "stic"]);
    expect(result.lines.every(line => measure(line) <= 80)).toBe(true);
  });

  it("treats Windows line breaks as explicit breaks", () => {
    const result = wrap("first\r\nsecond\r\nthird", 200, 3);
    expect(result.lines).toEqual(["first", "second", "third"]);
    expect(result.text).not.toContain("\r");
  });

  it("preserves and counts blank lines inside a cue", () => {
    const result = wrap("first\n\nthird", 200, 5);
    expect(result.lines).toEqual(["first", "", "third"]);
    expect(result.text).toBe("first\n\nthird");
    expect(wrap("first\n\nthird\nfourth", 200, 3).lines).toEqual(["first", "", "third…"]);
  });

  it("wraps a plain single paragraph as before", () => {
    const result = wrap("The quick brown fox jumps over the lazy dog", 200, 5);
    expect(result.lines).toEqual(["The quick brown fox", "jumps over the lazy", "dog"]);
    expect(result.lines.join(" ")).toBe("The quick brown fox jumps over the lazy dog");
  });

  it("keeps explicit breaks without wrapping when the width is zero", () => {
    expect(wrap("a\nb", 0, 3).lines).toEqual(["a", "b"]);
  });
});
