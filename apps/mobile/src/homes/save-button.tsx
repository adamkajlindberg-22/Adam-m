import * as Haptics from "expo-haptics";
import { useWords } from "@/settings";
import { pocket, useApp } from "@/state";
import { IconButton } from "@/ui";

/** Kept in the phone at once, and in the account when there is one. */
export function SaveButton({ home }: { home: { id: string; address: string } }) {
  const { a } = useWords();
  const on = useApp().saved.includes(home.id);
  return (
    <IconButton
      name={on ? "hearted" : "heart"}
      label={on ? a.homes.unsave(home.address) : a.homes.save(home.address)}
      accessibilityState={{ selected: on }}
      color="#fff"
      style={{ backgroundColor: "#10201CB3" }}
      onPress={() => {
        pocket.toggleSaved(home.id);
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }}
    />
  );
}
