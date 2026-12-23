/** @jsxImportSource @solidtv/solid */
import { Show, createMemo } from "solid-js";
import { KeyedFor, TvView, textScale } from "../runtime";
import { Loading } from "./Skeleton";
import { detailCardsSkeleton, detailDescriptionSkeleton, detailListHeaderSkeleton, detailMetadataSkeleton } from "./skeleton-shapes";
import { MediaTile as Tile } from "./MediaTile";
import { TitleMetadata as Metadata } from "./TitleMetadata";
import { bottomTitleY } from "./title-layout";
import { seasonLabel } from "./seasons";
import { Button, icon, Label, palette } from "./visuals";
import { cardKey, type Card, type Detail } from "./types";
import { sdfTextMetrics } from "./text-measure";
import { BRANDING_MOTION, compactDetail, detailBodyLayout, detailBodyOffset, detailEpisodeLayout, detailHasMetadata, detailListTop, detailLogoBox } from "./hero-layout";
import { reducedMotion } from "./motion";
import { LAYOUT } from "./layout";
import { titleLogoRequest } from "./image-source";

type DetailContentProps = {
  detail?: Detail;
  loaded: boolean;
  waiting: boolean;
  choosing: boolean;
  hasEpisodes: boolean;
  episodes: Card[];
  zone: string;
  column: number;
  heroAction: number;
  seasonIndex: number;
  episodeColumn: number;
  recommendationColumn: number;
  actionLabel: string;
  progress: number;
  saved: boolean;
};

export function DetailContent(props: DetailContentProps) {
  const actionWidth = createMemo(() => Math.min(520, Math.max(props.actionLabel.startsWith("Resume") ? 360 : 260,
    Math.ceil(sdfTextMetrics(`${26 * textScale()}px Onest700`).measureText(props.actionLabel).width) + 96)));
  const compact = () => compactDetail(props.zone);
  const logoBox = () => detailLogoBox(props.hasEpisodes, compact());
  const pending = () => props.waiting && !props.loaded;
  const recommendationsPending = () => props.waiting && !props.choosing && !props.detail?.recommendations.length;
  const headerPending = () => props.hasEpisodes ? pending() : recommendationsPending();
  const cardsPending = () => props.hasEpisodes ? pending() || (props.waiting && props.choosing) : recommendationsPending();
  const hasMetadata = () => detailHasMetadata(props.detail?.item);
  const hasSeasons = () => !!props.detail?.seasons.length || (props.hasEpisodes && pending());
  const cardsY = () => hasSeasons() ? props.zone === "hero" ? 72 : 82 : 52;
  const body = createMemo(() => detailBodyLayout({
    hasEpisodes: props.hasEpisodes,
    hasMetadata: hasMetadata(),
    description: props.detail?.item.description,
    pending: pending(),
  }));
  const motion = reducedMotion() ? undefined : BRANDING_MOTION;
  return <>
    <Show when={props.detail}>
      {(value) => (
        <>
          <Show when={!titleLogoRequest(value().item)}>
            <TvView x={LAYOUT.inset} y={logoBox().y + (compact() ? 0 : bottomTitleY(value().item.title, 56, 640, logoBox().height))} transition={motion}>
              <Label size={56} font="Onest700" lineheight={1.2}
                maxwidth={compact() ? 760 : 850} maxlines={compact() ? 1 : 2} content={value().item.title} />
            </TvView>
          </Show>
          <TvView
            show={!props.hasEpisodes || !compact()}
            x={LAYOUT.inset}
            y={detailBodyOffset(props.hasEpisodes, compact())}
            transition={motion}
          >
            <Show when={body().metadataY !== undefined}>
              <Loading when={pending() && !hasMetadata()} blocks={detailMetadataSkeleton(body().metadataY!)}>
                <Metadata
                  card={value().item}
                  y={body().metadataY!}
                  detail
                />
              </Loading>
            </Show>
            <Show when={body().descriptionY !== undefined}>
              <Loading when={pending() && !value().item.description?.trim()} blocks={detailDescriptionSkeleton(body().descriptionY!)}>
                <Label
                  y={body().descriptionY!}
                  size={26}
                  lineheight={1.45}
                  maxwidth={800}
                  maxlines={3}
                  color={palette.body}
                  content={value().item.description ?? ""}
                />
              </Loading>
            </Show>
            <Button
              x={0}
              y={body().actionY}
              w={actionWidth()}
              icon="play"
              label={props.actionLabel}
              focused={props.zone === "hero" && props.heroAction === 0}
            />
            <Show when={props.progress > 0}>
              <TvView
                x={0}
                y={body().progressY}
                w={actionWidth()}
                h={4}
                color="rgba(244,242,238,.2)"
              />
              <TvView
                x={0}
                y={body().progressY}
                w={
                  actionWidth() *
                  Math.max(
                    0,
                    Math.min(
                      1,
                      props.progress,
                    ),
                  )
                }
                h={4}
                color={palette.text}
              />
            </Show>
            <Button
              x={actionWidth() + 20}
              y={body().actionY}
              icon={props.saved ? "check" : "plus"}
              focused={props.zone === "hero" && props.heroAction === 1}
            />
    
          </TvView>
          <TvView
            x={LAYOUT.inset}
            y={detailListTop(props.hasEpisodes, hasSeasons(), compact())}
            transition={motion}
            w={LAYOUT.rightSpan}
            h={props.hasEpisodes ? 500 : 850}
            clipping={true}
            atlasGroup="detail-cards"
          >
            <Loading when={headerPending()} blocks={detailListHeaderSkeleton(props.hasEpisodes)}>
              <Show when={!value().seasons.length && (props.hasEpisodes || value().recommendations.length > 0)}>
                <Label
                  size={30}
                  font="Onest600"
                  content={props.hasEpisodes ? "Episodes" : "More Like This"}
                />
              </Show>
              <Show when={value().seasons.length}>
                <Label x={0} centerY={26} size={30} font="Onest600" content="Episodes" />
                <TvView x={192}>
                  <Button x={0} y={0} w={260} h={52}
                    label={seasonLabel(value().seasons[props.seasonIndex]?.season)}
                    focused={props.zone === "seasons"} />
                  <TvView x={220} y={14} w={24} h={24} src={icon("down", props.zone === "seasons")} />
                </TvView>
                <Label x={480} centerY={26} size={22} color={palette.muted}
                  content={`${value().seasons[props.seasonIndex]?.episode_count ?? 0} episodes`} />
              </Show>
            </Loading>
            <Loading when={cardsPending()} blocks={detailCardsSkeleton(props.hasEpisodes, cardsY())}>
              <Show when={props.loaded && props.hasEpisodes && !props.episodes.length}>
                <Label y={96} size={26} color={palette.muted} content="No episodes in this season yet." />
              </Show>
              <KeyedFor
                each={(props.hasEpisodes
                  ? props.episodes
                  : value().recommendations
                ).slice(
                  Math.floor(props.episodeColumn / (props.hasEpisodes ? detailEpisodeLayout.columns : 7)) * (props.hasEpisodes ? detailEpisodeLayout.columns : 7),
                  Math.floor(props.episodeColumn / (props.hasEpisodes ? detailEpisodeLayout.columns : 7)) * (props.hasEpisodes ? detailEpisodeLayout.columns : 7) + 8,
                )}
                keyOf={cardKey}
              >
                {(card, i) => (
                  <Tile
                    card={card()}
                    x={i() * (props.hasEpisodes ? detailEpisodeLayout.step : 248)}
                    y={cardsY()}
                    w={props.hasEpisodes ? detailEpisodeLayout.width : 232}
                    h={props.hasEpisodes ? detailEpisodeLayout.height : 348}
                    poster={!props.hasEpisodes}
                    fallbackArtwork={props.hasEpisodes ? value().item.landscape : undefined}
                    focused={
                      props.zone === "episodes" &&
                      i() ===
                        props.column % (props.hasEpisodes ? detailEpisodeLayout.columns : 7)
                    }
                  />
                )}
              </KeyedFor>
            </Loading>
          </TvView>
          <Show
            when={
              props.hasEpisodes &&
              (value().recommendations.length > 0 || recommendationsPending())
            }
          >
            <TvView
              x={LAYOUT.inset}
              y={detailListTop(true, hasSeasons(), compact()) + 522}
              alpha={compact() ? 1 : 0}
              transition={motion}
              w={LAYOUT.rightSpan}
              h={404}
              clipping
              atlasGroup="detail-cards"
            >
              <Loading when={recommendationsPending()} blocks={[...detailListHeaderSkeleton(false), ...detailCardsSkeleton(false, 52)]}>
                <Label
                  size={30}
                  font="Onest600"
                  content="More Like This"
                />
                <KeyedFor
                  each={value().recommendations.slice(
                    Math.floor(props.recommendationColumn / 7) * 7,
                    Math.floor(props.recommendationColumn / 7) * 7 + 8,
                  )}
                  keyOf={cardKey}
                >
                  {(card, i) => (
                    <Tile
                      card={card()}
                      x={i() * 248}
                      y={52}
                      w={232}
                      h={348}
                      poster
                      focused={
                        props.zone === "recommendations" &&
                        props.column % 7 === i()
                      }
                    />
                  )}
                </KeyedFor>
              </Loading>
            </TvView>
          </Show>
        </>
      )}
    </Show>
  </>;
}
