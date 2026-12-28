import { createElement } from "react";
import { View } from "react-native";
import { useTheme } from "@/settings";
import { type } from "@/theme";
import { Body } from "@/ui";
import type { DateFieldProps } from "./date-field";

/** The browser's own calendar. */
export function DateField({ label, value, onChange, error }: DateFieldProps) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Body strong small>
        {label}
      </Body>
      {createElement("input", { type: "date", value, "aria-label": label, "aria-invalid": !!error, onChange: (e: { target: { value: string } }) => onChange(e.target.value), style: { minHeight: 52, boxSizing: "border-box", padding: "12px 14px", background: t.raised, color: t.ink, colorScheme: t.scheme, border: `1px solid ${error ? t.error : t.line}`, borderBottom: `2px solid ${error ? t.error : t.inkSoft}`, borderRadius: 0, font: `17px ${type.text}`, width: "100%" } })}
      {error ? (
        <Body small alert>
          {error}
        </Body>
      ) : null}
    </View>
  );
}
