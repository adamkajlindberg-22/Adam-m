import { Component, type ReactNode } from "react";
import { notFetched } from "@/lib/not-fetched";
import { ErrorPage } from "@/views/ErrorPage";

const LAST = "ljuset.fetched-again.v1";
/** Once a minute at most, so that a part that is gone for good never reloads the page over and over. */
function mayReload(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem(LAST)) < 60_000) return false;
    sessionStorage.setItem(LAST, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

/** The page is fetched in parts. One that is missing, since a new version has just been put out, is fetched by loading the page again. */
export class Fetched extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    if (notFetched(error) && navigator.onLine && mayReload()) return location.reload();
    // The pages are what listens for a new address, and they are gone.
    addEventListener("hashchange", () => location.reload(), { once: true });
  }
  render() {
    const { error } = this.state;
    return error ? <ErrorPage error={error} reset={() => location.reload()} /> : this.props.children;
  }
}
