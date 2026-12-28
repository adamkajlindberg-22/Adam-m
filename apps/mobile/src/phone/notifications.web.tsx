import Constants from "expo-constants";

/** A browser is told nothing. */
export const useNotices = () => ({ state: "unknown" as "unknown" | "ask" | "on" | "off", failed: false, ask: async () => false });
export const Notifications = () => null;
export const version = Constants.expoConfig?.version ?? "";
