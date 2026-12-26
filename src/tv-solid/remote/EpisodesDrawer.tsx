/** @jsxImportSource @solidtv/solid */
import { createSignal, For, Show } from "solid-js";
import { TvView } from "../runtime";
import { icon, Label, palette } from "./visuals";
import { imageSource } from "./image-source";
import { ClosePanel } from "./TracksDrawer";
import type { Overlay } from "./app-types";
import {
  EPISODE_CLOSE, EPISODE_HEADER_CLOSE, EPISODE_HEADER_SEASON, EPISODE_PANEL, EPISODE_ROW_HEIGHT, EPISODE_WINDOW,
  type PlayerEpisodeRow,
} from "./player/episode-picker";

export function EpisodesDrawer(props: { dialog: Extract<Overlay, { kind: "episodes" }>; selected: number }) {
  const first = () => Math.max(0, Math.min(props.dialog.rows.length - EPISODE_WINDOW, props.selected - EPISODE_WINDOW + 1));
  const listTop = () => props.dialog.hasSeasons ? 220 : 158;
  return <TvView {...EPISODE_PANEL} color={palette.surface} shape="row">
    <Label x={32} y={28} size={37} font="Onest700" content="Episodes" />
    <Label x={32} y={81} size={24} color={palette.muted} maxwidth={574} maxlines={1} content={props.dialog.series} />
    <ClosePanel {...EPISODE_CLOSE} focused={props.selected === EPISODE_HEADER_CLOSE} />
    <TvView x={32} y={124} w={656} h={1} color="#383638" />
    <Show when={props.dialog.hasSeasons}>
      <TvView x={32} y={145} w={242} h={56} shape="row" color={props.selected === EPISODE_HEADER_SEASON ? palette.text : "#2C292C"}>
        <Label centerY={28} x={16} size={22} color={props.selected === EPISODE_HEADER_SEASON ? "#111113" : palette.text} content="‹" />
        <Label centerY={28} x={24} w={194} align="center" size={22} font="Onest600"
          color={props.selected === EPISODE_HEADER_SEASON ? "#111113" : palette.text}
          content={props.dialog.season === 0 ? "Specials" : `Season ${props.dialog.season}`} />
        <Label centerY={28} x={215} size={22} color={props.selected === EPISODE_HEADER_SEASON ? "#111113" : palette.text} content="›" />
      </TvView>
    </Show>
    <Show when={props.dialog.loadStatus === "loading"}>
      <For each={[0, 1, 2, 3, 4]}>
        {index => <TvView x={32} y={listTop() + index * EPISODE_ROW_HEIGHT} w={656} h={128} shape="row" color="#242226">
          <TvView x={12} y={10} w={192} h={108} shape="row" color="#323034" />
          <TvView x={228} y={32} w={92} h={16} shape="row" color="#353236" />
          <TvView x={228} y={70} w={286} h={20} shape="row" color="#353236" />
        </TvView>}
      </For>
    </Show>
    <Show when={props.dialog.loadStatus === "empty"}>
      <Label x={32} y={listTop() + 24} size={26} color={palette.muted} content="No episodes available" />
    </Show>
    <Show when={props.dialog.loadStatus === "failed"}>
      <Label x={32} y={listTop() + 12} size={24} color={palette.muted} content="Couldn't load episodes. Try again." />
      <TvView x={32} y={listTop() + 60} w={222} h={64} shape="row" color={props.selected === 0 ? palette.text : "#2C292C"}>
        <Label x={20} centerY={32} size={23} font="Onest600" color={props.selected === 0 ? "#111113" : palette.text} content="Try again" />
      </TvView>
    </Show>
    <For each={props.dialog.rows.slice(first(), first() + EPISODE_WINDOW)}>
      {(row, index) => <EpisodeRow row={row} y={listTop() + index() * EPISODE_ROW_HEIGHT} focused={first() + index() === props.selected} />}
    </For>
    <Show when={props.dialog.rows.length > EPISODE_WINDOW}>
      <TvView x={692} y={listTop()} w={3} h={EPISODE_WINDOW * EPISODE_ROW_HEIGHT - 8} color="#383638" />
      <TvView x={692} y={listTop() + first() * (EPISODE_WINDOW * EPISODE_ROW_HEIGHT - 8) / props.dialog.rows.length}
        w={3} h={(EPISODE_WINDOW * EPISODE_ROW_HEIGHT - 8) * EPISODE_WINDOW / props.dialog.rows.length} color="#918D90" />
    </Show>
  </TvView>;
}

function EpisodeRow(props: { row: PlayerEpisodeRow; y: number; focused: boolean }) {
  const [broken, setBroken] = createSignal(false);
  const thumbnail = () => !broken() && imageSource(props.row.card.landscape ?? props.row.card.view?.preview?.background, 192, 108);
  const tag = () => props.row.card.badges.find(badge => /^(filler|mixed)$/i.test(badge));
  const status = () => props.row.playing ? "Playing" : props.row.pending ? "Opening…" : props.row.upcoming ? "Upcoming" : props.row.watched ? "Watched" : "";
  const quiet = () => props.focused ? "#4A4549" : palette.muted;
  return <TvView x={32} y={props.y} w={656} h={128} color={props.focused ? palette.text : props.row.playing ? "#2B292C" : "#222023"} shape="row">
    <TvView x={12} y={10} w={192} h={108} shape="catalogArt" color="#39363C">
      <Show when={thumbnail()} fallback={<TvView x={76} y={34} w={40} h={40} alpha={0.5} src={icon("episodes")} />}>
        <TvView w={192} h={108} shape="catalogArt" fit="cover" src={thumbnail() || ""} onError={() => setBroken(true)} />
      </Show>
      <Show when={tag()}>
        <TvView x={108} y={6} w={78} h={27} shape="tag" color="rgba(0,0,0,.75)">
          <Label x={0} w={78} align="center" centerY={14} size={16} font="Onest600" color={palette.muted} content={tag()!} />
        </TvView>
      </Show>
      <Show when={props.row.progress !== null}>
        <TvView y={104} w={192} h={4} color="#3D393E" />
        <TvView y={104} w={192 * (props.row.progress ?? 0)} h={4} color={palette.accent} />
      </Show>
    </TvView>
    <Label x={228} centerY={33} size={22} color={quiet()} content={props.row.coordinates} />
    <Show when={status()}>
      <Label x={466} centerY={33} w={168} size={20} align="right" font="Onest600" color={quiet()} content={status()} />
    </Show>
    <Label x={228} centerY={props.row.error ? 65 : 78} size={26} maxwidth={406} maxlines={1} font="Onest700"
      color={props.focused ? "#111113" : props.row.upcoming ? palette.muted : palette.text} content={props.row.card.title} />
    <Show when={props.row.error}>
      <Label x={228} centerY={96} size={18} maxwidth={406} maxlines={1} color={props.focused ? "#4A4549" : "#FFB2A8"} content={props.row.error!} />
    </Show>
  </TvView>;
}
