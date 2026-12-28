/** The app in a browser is only for trying it out. */
const key = (name: string) => `app.${name}`;
export async function read<T>(name: string): Promise<T | undefined> {
  try {
    const text = localStorage.getItem(key(name));
    return text ? (JSON.parse(text) as T) : undefined;
  } catch {
    return undefined;
  }
}
export async function write(name: string, value: unknown): Promise<void> {
  try {
    localStorage.setItem(key(name), JSON.stringify(value));
  } catch {
    // It lasts as long as the page does.
  }
}
export async function drop(name: string): Promise<void> {
  try {
    localStorage.removeItem(key(name));
  } catch {
    // Nothing was kept.
  }
}
