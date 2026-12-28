export const type = { display: "InstrumentSerif_400Regular", text: "InstrumentSans_400Regular", strong: "InstrumentSans_600SemiBold" } as const;
export const gutter = 20;
/** Reading stops being pleasant on lines longer than this. */
export const measure = 640;
/** Strong at the start and calm at the end, for everything that comes in or goes out. */
export const easeOut = [0.23, 1, 0.32, 1] as const;
