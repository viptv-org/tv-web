import { createEffect, createMemo, createSignal, onCleanup, type Accessor } from "solid-js";

export function mountWindow<T>(items: Accessor<T[]>, incremental: boolean): Accessor<T[]> {
  const window = createMemo(items, undefined, {
    equals: (a, b) => a.length === b.length && a.every((item, index) => item === b[index]),
  });
  const [count, setCount] = createSignal(0);
  createEffect(() => {
    const length = window().length;
    if (!incremental) return;
    setCount(0);
    let timer: ReturnType<typeof setTimeout>;
    let mounted = 0;
    const next = () => {
      setCount(++mounted);
      if (mounted < length) timer = setTimeout(next, 16);
    };
    if (length) timer = setTimeout(next, 0);
    onCleanup(() => clearTimeout(timer));
  });
  return () => incremental ? window().slice(0, count()) : window();
}
