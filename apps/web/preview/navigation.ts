import { hashOf } from "./hash";

/** Stands in for next/navigation in the version without a server, where every page is already here. */
const router = { prefetch: () => {}, push: (href: string) => void (location.hash = hashOf(href)) };
export const useRouter = () => router;
