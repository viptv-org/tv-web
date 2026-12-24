/** Pixel offsets keep the focus anchored until the last complete viewport. */
export function railLayout(count: number, selected: number, step: number, width: number, reached = count, viewport = 1728, buffer = 2) {
  const index = Math.max(0, Math.min(Math.max(0, count - 1), selected));
  const maximum = Math.max(0, (Math.min(count, reached) - 1) * step + width - viewport);
  const offset = Math.min(index * step, maximum);
  return {
    offset,
    focus: index * step - offset,
    start: Math.max(0, Math.floor(offset / step) - buffer),
    end: Math.min(count, Math.ceil((offset + viewport) / step) + buffer),
  };
}

export interface RailStop { row: string; index: number; count: number }

export const railStop = (prior: RailStop | undefined, row: string, index: number, count: number): RailStop =>
  prior && prior.row === row && prior.index === index && prior.count <= count ? prior : { row, index, count };
