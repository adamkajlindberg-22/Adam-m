import { useState } from "react";
import { View } from "react-native";
import { CONSENT_VERSION, lastConsent, newId, previewIsOn } from "@ljuset/domain";
import { useWords } from "@/settings";
import { pocket, useMe, useNow } from "@/state";
import { Body, Display, Second } from "@/ui";
import { Sign } from "./sign";

/** The written yes or no to showing the home to a few before everyone else. */
export function ApprovePreview({ listingId }: { listingId: string }) {
  const { t, format, locale } = useWords();
  const w = t.room.sell;
  const { circle } = useMe();
  const now = useNow().toISOString();
  const last = lastConsent(circle, listingId);
  const [changing, setChanging] = useState(false);
  const days = circle.rules.preview?.days;
  const running = circle.previews.find((p) => p.listingId === listingId && previewIsOn(p, now));
  const answer = (says: "yes" | "no") => (name: string) => {
    pocket.do({ do: "consent", id: newId(), listingId, says, name, text: w.terms(days!), version: `${CONSENT_VERSION} ${locale}` });
    setChanging(false);
  };
  return (
    <View style={{ gap: 16 }}>
      <Display size={32} level={3}>
        {w.consent}
      </Display>
      {running && <Body>{w.running(format.date(new Date(running.until)))}</Body>}
      {!days ? (
        <Body soft>{w.off}</Body>
      ) : last && !changing ? (
        <>
          <Body live>{(last.says === "yes" ? w.saidYes : w.saidNo)(format.date(new Date(last.at)))}</Body>
          <Second label={w.change} onPress={() => setChanging(true)} />
        </>
      ) : (
        <>
          <Body>{w.explain}</Body>
          {/* Two answers of the same weight: neither of them is the right one. */}
          <Sign
            agreed
            words={w.terms(days)}
            buttons={(sign) => (
              <>
                <Second label={w.yes} onPress={sign(answer("yes"))} />
                <Second label={w.no} onPress={sign(answer("no"))} />
              </>
            )}
          />
        </>
      )}
    </View>
  );
}
