/** True when a part of the site could not be fetched. It is often gone because a newer version has been put in its place. Each browser says so in its own words. */
export const notFetched = (error: unknown): boolean =>
  error instanceof Error && (error.name === "ChunkLoadError" || /dynamically imported module|importing a module script failed|unable to preload css/i.test(error.message));
