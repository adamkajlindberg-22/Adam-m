import { DateTimePicker } from "@expo/ui/community/datetime-picker";
import { useState } from "react";
import { View } from "react-native";
import { useTheme, useWords } from "@/settings";
import { Body, Press } from "@/ui";

export interface DateFieldProps {
  label: string;
  /** A day, as 2027-01-31. */
  value: string;
  onChange: (day: string) => void;
  error?: string;
}
const two = (n: number) => String(n).padStart(2, "0");
const day = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const date = (value: string) => new Date(value ? `${value}T12:00:00` : Date.now());

/** The phone's own calendar: in place on an iPhone, and in a dialog on Android. */
export function DateField({ label, value, onChange, error }: DateFieldProps) {
  const t = useTheme();
  const { format } = useWords();
  const [open, setOpen] = useState(false);
  const shared = { value: date(value), mode: "date", accentColor: t.action, themeVariant: t.scheme, onValueChange: (_: unknown, d: Date) => (setOpen(false), onChange(day(d))) } as const;
  const ios = process.env.EXPO_OS === "ios";
  return (
    <View style={{ gap: 6 }}>
      <Body strong small>
        {label}
      </Body>
      {ios ? (
        <View accessible={false} style={{ minHeight: 52, justifyContent: "center", alignItems: "flex-start" }}>
          <DateTimePicker {...shared} display="compact" />
        </View>
      ) : (
        <>
          <Press accessibilityLabel={`${label}, ${value ? format.date(date(value)) : ""}`} onPress={() => setOpen(true)} style={{ minHeight: 52, justifyContent: "center", paddingHorizontal: 14, backgroundColor: t.raised, borderWidth: 1, borderBottomWidth: 2, borderColor: error ? t.error : t.line, borderBottomColor: error ? t.error : t.inkSoft }}>
            <Body>{value ? format.date(date(value)) : " "}</Body>
          </Press>
          {open && <DateTimePicker {...shared} presentation="dialog" onDismiss={() => setOpen(false)} />}
        </>
      )}
      {error ? (
        <Body small alert>
          {error}
        </Body>
      ) : null}
    </View>
  );
}
