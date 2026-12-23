export const landingFixture = {
  begin: () => ({ moved: () => false, land: (place: () => void = () => {}) => { place(); }, end: () => {} }),
};
export const calendarHeaderFixture = { index: () => 1, set: (() => 1) as never };
