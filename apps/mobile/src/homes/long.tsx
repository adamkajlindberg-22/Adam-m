import { useState } from "react";
import { View } from "react-native";
import { useWords } from "@/settings";
import { Body, Quiet } from "@/ui";

/** About what a phone shows at once. A text that is only a little longer is not worth a press. */
const FITS = 420;
const LINES = 9;

/** A long text shows how it begins, and the rest is one press away. */
export function Long({ children: texts, lead, about, fits = FITS }: { children: string[]; lead?: boolean; /** What the text is about, for whoever hears the button and not the text. */ about: string; fits?: number }) {
  const { say } = useWords();
  const [open, setOpen] = useState(false);
  const long = texts.reduce((n, x) => n + x.length, 0) > fits * 1.25;
  let left = fits;
  const shown = open || !long ? texts : texts.filter((x) => left > 0 && ((left -= x.length), true));
  return (
    <View style={{ gap: 12 }}>
      {shown.map((x, i) => (
        <Body key={i} lead={lead && i === 0} lines={long && !open && i === shown.length - 1 ? LINES : undefined}>
          {x}
        </Body>
      ))}
      {long && <Quiet label={open ? say.home.less : say.home.whole} more={about} accessibilityState={{ expanded: open }} aria-expanded={open} onPress={() => setOpen(!open)} />}
    </View>
  );
}
