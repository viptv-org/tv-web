/** @jsxImportSource @solidtv/solid */
import { createEffect, createMemo, createSignal, onCleanup, onMount, Show, type Accessor, type JSX } from "solid-js";
import type { ElementNode } from "@solidtv/solid";
import { KeyedFor, TvView } from "../runtime";
import { Button, cardOutline, icon, Label, palette } from "./visuals";
import { reducedMotion } from "./motion";
import { railLayout, railStop, type RailStop } from "./rail-layout";
import { homeCardSize } from "./focus-frame";
import type { Card, Row } from "./types";
import { endsInSeeAll, rowStops } from "./home-see-all";
import { CONTENT_WIDTH, LAYOUT } from "./layout";
import { Loading } from "./Skeleton";
import { SeeAllCard } from "./SeeAllCard";
import { homeCardsSkeleton } from "./skeleton-shapes";
import { whenIdle } from "./idle";

const CARD_SLOTS = 12;

const onItsWay = (row: Row) => row.state === "Pending" && !row.cards.length;

const MOTION = {
  x: { duration: 180, easing: "ease-out" },
  y: { duration: 200, easing: "ease-out" },
};

/** Three reusable shelves under one vertical transform; rails retain card slots. */
export function HomeShelves(props: {
  rows: Row[];
  row: number;
  column: number;
  focused: boolean;
  columnForRow: (row: Row) => number;
  top: number;
  renderTile: (card: Accessor<Card>, index: Accessor<number>, x: Accessor<number>, focused: Accessor<boolean>, portrait: Accessor<boolean>, preload: Accessor<boolean>) => JSX.Element;
}) {
  // Present Home before constructing the off-screen card buffers. Use
  // idle time after a frame, leaving the native host on its own scheduler.
  const native = typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined";
  const [prepared, setPrepared] = createSignal(native ? CARD_SLOTS : 0);
  if (!native) onMount(() => {
    let alive = true;
    let frame = 0;
    const prepare = () => {
      if (!alive) return;
      whenIdle(() => {
        if (!alive) return;
        const count = setPrepared(n => n + 2);
        if (count < CARD_SLOTS) frame = requestAnimationFrame(prepare);
      });
    };
    frame = requestAnimationFrame(prepare);
    onCleanup(() => { alive = false; cancelAnimationFrame(frame); });
  });

  const [moving, setMoving] = createSignal(false);
  const motion = reducedMotion() ? undefined : MOTION;
  let priorRow = props.row;
  createEffect(() => {
    const row = props.row;
    if (row === priorRow) return;
    priorRow = row;
    setMoving(!!motion);
    const timer = setTimeout(() => setMoving(false), 220);
    onCleanup(() => clearTimeout(timer));
  });
  const emptyFocusedRow = createMemo(() => {
    const r = props.rows[props.row];
    return r && !r.cards.length && r.state !== "Failed" ? props.row : -1;
  });
  const models = createMemo(() => {
    const emptyRow = emptyFocusedRow();
    const shown = (row: Row, index: number) => row.cards.length || row.state === "Failed" || onItsWay(row) || index === emptyRow;
    let offset = 0;
    return props.rows.map((row, index) => {
      const value = { row, index, offset };
      if (shown(row, index))
        offset += (row.id === "continue" ? 237.6 : 382.8) + 156;
      return value;
    }).filter(model => shown(model.row, model.index))
      .map((model, ordinal) => ({ ...model, slot: ordinal % 3 }));
  });
  const active = createMemo(() => Math.max(0, models().findIndex(model => model.index === props.row)));
  const windowStart = createMemo(() => Math.max(0, Math.min(active() - 1, models().length - 3)));
  const window = createMemo(() => models().slice(windowStart(), windowStart() + 3));
  const origin = createMemo(() => props.top - (models()[active()]?.offset ?? 0) - 530);
  const markers = createMemo(() => {
    const count = props.rows.length, gap = Math.min(8, 220 / (count * 2));
    const unit = Math.min(6, (220 - gap * (count - 1)) / (count + 2));
    let y = (220 - (unit * (count + 2) + gap * (count - 1))) / 2;
    return props.rows.map((_, index) => {
      const height = index === props.row ? unit * 3 : unit;
      const marker = { index, y, height };y += height + gap;return marker;
    });
  });
  return <>
    <TvView x={LAYOUT.inset} y={530} w={CONTENT_WIDTH} h={550} clipping>
      <TvView y={origin()} transition={motion}>
      <KeyedFor each={window()} keyOf={model => model.slot}>
        {model => {
          // Rendering must preserve the producer indices used by previews and playback.
          const cards = createMemo(() => model().row.cards);
          const stops = createMemo(() => rowStops(model().row));
          const selected = createMemo(() => model().index === props.row);
          const portrait = createMemo(() => model().row.id !== "continue");
          const width = createMemo(() => homeCardSize(portrait()).width);
          const height = createMemo(() => homeCardSize(portrait()).height);
          const step = createMemo(() => homeCardSize(portrait()).step);
          const index = createMemo(() => selected() && props.focused ? props.column : props.columnForRow(model().row));
          const stop = createMemo<RailStop | undefined>(prior => railStop(prior, model().row.id, index(), stops()));
          const layout = createMemo(() => railLayout(stops(), index(), step(), width(), stop()!.count));
          const showsSeeAll = createMemo(() => endsInSeeAll(model().row) && layout().end > cards().length);
          const y = createMemo(() => model().offset);
          const [railNode,setRailNode] = createSignal<ElementNode>();
          const [focusNode,setFocusNode] = createSignal<ElementNode>();
          let slotId = model().row.id, alive = true;
          onCleanup(() => { alive = false; });
          createEffect(() => {
            const id = model().row.id;
            if (!motion || id === slotId) return;
            slotId = id;
            // Reset after the shared prop effects, before the next paint.
            void Promise.resolve().then(() => {
              if (!alive || model().row.id !== id) return;
              const snap = (node: ElementNode | undefined, x: number) => {
                if (node && 'animateProp' in node.lng && typeof node.lng.animateProp === 'function')
                  node.lng.animateProp('x', x, {duration:0});
              };
              snap(railNode(), -layout().offset);snap(focusNode(), layout().focus);
            });
          });
          const alpha = createMemo(() => selected() || moving() ? 1 : 0);
          const railStart = createMemo(() =>
            Math.min(layout().start, Math.max(0, cards().length - CARD_SLOTS)),
          );
          // The initial row has one Right press in reserve and its neighbours
          // are ready for Down or Up. Later presses prepare only the destination.
          // Once a card is mounted, keep its slot when the row loses focus.
          const visibleSlots = () => Math.min(CARD_SLOTS, layout().end - railStart());
          const distance = Math.abs(props.row - model().index);
          const initialSlots = distance > 1 ? 0 : Math.min(CARD_SLOTS, visibleSlots() + (distance === 0 ? 1 : 0));
          const slotCount = createMemo((count: number) => {
            if (count === CARD_SLOTS) return count;
            return Math.max(count, prepared(), selected() ? visibleSlots() : 0);
          }, initialSlots);
          const slotCache = new Map<number, { card: Card; index: number }>();
          const rendered = createMemo(() => {
            const list = cards();
            const start = railStart();
            const next: { card: Card; index: number }[] = [];
            const count = slotCount();
            for (let i = 0; i < count && start + i < list.length; i++) {
              const idx = start + i;
              const card = list[idx];
              const slot = idx % CARD_SLOTS;
              const prev = slotCache.get(slot);
              if (prev && prev.card === card && prev.index === idx) {
                next.push(prev);
              } else {
                const entry = { card, index: idx };
                slotCache.set(slot, entry);
                next.push(entry);
              }
            }
            return next;
          });
          return <>
            <TvView y={y()} alpha={alpha()}>
              <Label size={30} lineheight={1.2} font="Onest600" letterspacing={-0.3} maxwidth={1600} maxlines={1} content={model().row.title} />
              <Show when={model().row.state !== "Ready" && !onItsWay(model().row)}>
                <Show when={model().row.state === "Failed"}><Button x={0} y={96} w={260} label="Try again" focused={selected() && props.focused} /></Show>
                <Label x={model().row.state === "Failed" ? 284 : 0} y={96} size={26} maxwidth={900} color={palette.muted}
                  content={model().row.message ?? (model().row.state === "Failed" ? "Couldn’t load this row." : "No titles in this row yet.")} />
              </Show>
            </TvView>
            <TvView y={y() + 52} alpha={alpha()} atlasGroup={`shelf:${model().row.id}`}>
              <Loading when={onItsWay(model().row)} blocks={homeCardsSkeleton(portrait())}>
                <TvView nodeRef={setRailNode} x={-layout().offset} transition={motion}>
                  <KeyedFor each={rendered()} keyOf={entry => entry.index % CARD_SLOTS}>
                    {entry => {
                      const absolute = createMemo(() => entry().index);
                      const shouldPreload = createMemo(() => (selected() || moving()) && Math.abs(absolute() - index()) <= 4);
                      return props.renderTile(() => entry().card, absolute, () => absolute() * step(), () => selected() && props.focused && absolute() === props.column, portrait, shouldPreload);
                    }}
                  </KeyedFor>
                  <Show when={showsSeeAll()}>
                    <SeeAllCard title={model().row.title} x={cards().length * step()} w={width()} h={height()}
                      focused={selected() && props.focused && props.column === cards().length} />
                  </Show>
                </TvView>
              </Loading>
            </TvView>
            <TvView y={y() + 52} atlasGroup="chrome">
            <TvView nodeRef={setFocusNode} x={layout().focus} w={width()} h={height()} alpha={selected() && props.focused ? 1 : 0} transition={motion} zIndex={1}>
              <TvView w={width()} h={height()} focusRing src={cardOutline(width(), height(), true, 12)} />
              <Show when={typeof (globalThis as any).__SolidTVRokuRenderer === "undefined" && index() < cards().length}>
                <TvView shape="pill" x={(width() - 72) / 2} y={(height() - 72) / 2} w={72} h={72} color="rgba(255,255,255,.16)">
                  <TvView x={22} y={21} w={28} h={30} src={icon("play", false, 0, palette.text)} />
                </TvView>
              </Show>
            </TvView>
            </TvView>
          </>;
        }}
      </KeyedFor>
      </TvView>
    </TvView>
      <Show when={props.rows.length > 1}>
        <TvView x={1848} y={Math.min(806, props.top + 90)} w={4} h={220} transition={motion}>
          <KeyedFor each={markers()} keyOf={marker => marker.index}>
            {marker => <TvView y={marker().y} w={4} h={marker().height} color={marker().index === props.row ? palette.text : "rgba(255,255,255,.3)"} />}
          </KeyedFor>
        </TvView>
      </Show>
  </>;
}
