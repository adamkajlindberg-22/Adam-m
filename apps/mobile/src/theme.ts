export const type = { display: "InstrumentSerif_400Regular", text: "InstrumentSans_400Regular", strong: "InstrumentSans_600SemiBold" } as const;
/** The phone's own type, for the few signs that ours do not have. */
export const system = process.env.EXPO_OS === "ios" ? "System" : process.env.EXPO_OS === "android" ? "sans-serif" : "system-ui, sans-serif";
export const gutter = 20;
/** Reading stops being pleasant on lines longer than this. */
export const measure = 640;
/** Strong at the start and calm at the end, for everything that comes in or goes out. */
export const easeOut = [0.23, 1, 0.32, 1] as const;
