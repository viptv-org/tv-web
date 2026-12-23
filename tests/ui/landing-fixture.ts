export const landingFixture = {
  begin: () => ({ moved: () => false, land: (place: () => void = () => {}) => { place(); }, end: () => {} }),
  reset: () => {},
};
export const calendarHeaderFixture = { index: () => 1, set: (() => 1) as never };
