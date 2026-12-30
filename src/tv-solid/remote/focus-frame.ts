const poster = { width: 256, height: 383, step: 271.2 } as const;
const landscape = { width: 424, height: 238, step: 442.4 } as const;

export const homeCardSize = (portrait: boolean) => portrait ? poster : landscape;
