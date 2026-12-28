"use client";
import { clientTexts } from "@ljuset/i18n/client";
import { useWords } from "@/lib/words";

export function useClientWords() {
  const words = useWords();
  return { ...words, t: clientTexts(words.locale) };
}
