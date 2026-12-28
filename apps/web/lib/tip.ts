const KEY = "ljuset.tip.v1";
/** Whose link brought the visitor here. It lasts as long as the tab does, and is only told if they send a form. */
export function tipFrom(search?: string): string | undefined {
  try {
    const code = search && new URLSearchParams(search).get("tips");
    if (code && /^[a-z0-9]{10}$/.test(code)) sessionStorage.setItem(KEY, code);
    return sessionStorage.getItem(KEY) ?? undefined;
  } catch {
    return undefined;
  }
}
