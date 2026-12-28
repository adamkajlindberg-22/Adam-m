import type { Gateway } from "./gateway";
import { serverGateway } from "./server";

/** The version to try without a phone brings its own portal, with a made-up client. No other build has it in it. */
export const isDemo = process.env.EXPO_PUBLIC_DEMO === "1";
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a plain import would put it in every build
export const gateway: Gateway = process.env.EXPO_PUBLIC_DEMO === "1" ? (require("./demo") as typeof import("./demo")).demoGateway : serverGateway;
