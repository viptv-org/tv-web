export const landingFixture = {
  waiting: () => false,
  begin: () => ({ moved: () => false, land: (place: () => void = () => {}) => { place(); }, end: () => {} }),
};
export const titleFixture = {
  detail: () => undefined, selected: () => undefined, title: () => undefined, setTitle: (() => undefined) as never,
  nearby: () => [], covered: () => false,
};
export const calendarHeaderFixture = { index: () => 1, set: (() => 1) as never };

const anything: any = new Proxy(() => anything, { get: (_, key) => (key === "then" ? undefined : anything) });
/** Options for a scene of which a test only cares about a few. */
export const stubs = <T>(given: object) =>
  new Proxy(given, { get: (target, key) => (key in target ? target[key as keyof typeof target] : anything) }) as T;
