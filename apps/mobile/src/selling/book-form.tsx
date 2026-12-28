import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme, useWords } from "@/settings";
import { Action, Quiet } from "@/ui";

export const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" });
export const noon = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00Z`);
export const amountOf = (text: string) => Number(text.replace(/[^\d,.]/g, "").replace(",", ".")) || 0;

/** A form that opens where the new thing will stand. */
export function Form({ children, onSave, onCancel, onRemove, busy }: { children: ReactNode; onSave: () => void; onCancel?: () => void; onRemove?: () => void; busy?: boolean }) {
  const t = useTheme();
  const { w } = useWords();
  return (
    <View style={{ gap: 20, padding: 20, borderWidth: 1, borderColor: t.line }}>
      {children}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 20 }}>
        <Action label={w.book.save} busy={busy} onPress={onSave} />
        {onCancel && <Quiet label={w.book.cancel} onPress={onCancel} />}
        {onRemove && <Quiet label={w.book.remove} onPress={onRemove} />}
      </View>
    </View>
  );
}
