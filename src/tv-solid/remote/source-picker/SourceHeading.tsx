/** @jsxImportSource @solidtv/solid */
import { Label, palette } from "../visuals";
import { measureTvText } from "../../runtime";

const SUMMARY = { x: 64, y: 138, size: 24, width: 800 } as const;

export function sourceHeadingSummary(props: {
  title: string;
  checking: boolean;
  count: number;
  addons: number;
}) {
  return props.checking
    ? `${props.title} · finding sources`
    : `${props.title} · ${props.count} sources${
        props.addons
          ? ` from ${props.addons} ${props.addons === 1 ? "add-on" : "add-ons"}`
          : ""
      }`;
}

/** Extra height the heading takes when the summary needs a second line. */
export function sourceHeadingShift(props: {
  title: string;
  checking: boolean;
  count: number;
  addons: number;
}) {
  const summary = sourceHeadingSummary(props);
  const height = (maxlines: number) =>
    measureTvText({
      content: summary,
      font: "Onest",
      size: SUMMARY.size,
      maxwidth: SUMMARY.width,
      maxlines,
    }).h;
  return Math.max(0, height(2) - height(1));
}

export function SourceHeading(props: { title: string; checking: boolean; count: number; addons: number }) {
  return <>
    <Label
      x={64}
      y={72}
      size={44}
      font="Onest700"
      content="Choose a source"
    />
    <Label
      x={SUMMARY.x}
      y={SUMMARY.y}
      size={SUMMARY.size}
      color={palette.muted}
      maxwidth={SUMMARY.width}
      maxlines={2}
      content={sourceHeadingSummary(props)}
    />
  </>;
}
