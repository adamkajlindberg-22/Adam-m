import * as store from "./store";

/** A browser has no safe. The app in a browser is only for trying it out, with made-up clients. */
export const readWord = () => store.read<string>("word");
export const keepWord = (word: string) => store.write("word", word);
export const dropWord = () => store.drop("word");
