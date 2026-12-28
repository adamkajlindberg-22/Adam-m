/** Stands in for next/navigation in the version without a server, where every page is already here. */
const router = { prefetch: () => {} };
export const useRouter = () => router;
