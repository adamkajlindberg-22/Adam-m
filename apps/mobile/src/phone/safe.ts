import * as SecureStore from "expo-secure-store";
import * as store from "./store";

/** The word that says who is signed in. It lies in the phone's own safe, on this phone only, and never in a backup. */
const NAME = "session";
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export async function readWord(): Promise<string | undefined> {
  // An iPhone keeps the safe when the app is taken away. Whoever installs it again begins from the beginning.
  if (!(await store.read<boolean>("installed"))) {
    await SecureStore.deleteItemAsync(NAME, options).catch(() => {});
    await store.write("installed", true);
    return undefined;
  }
  return (await SecureStore.getItemAsync(NAME, options).catch(() => null)) ?? undefined;
}
export const keepWord = (word: string) => SecureStore.setItemAsync(NAME, word, options);
export const dropWord = () => SecureStore.deleteItemAsync(NAME, options).catch(() => {});
