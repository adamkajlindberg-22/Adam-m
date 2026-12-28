import { Linking, View } from "react-native";
import Animated, { Easing, SlideInDown, SlideOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { upcomingViewings, type AgentView, type Home } from "@ljuset/domain";
import { useTheme, useWords } from "@/settings";
import { easeOut, gutter } from "@/theme";
import { Action, Body, IconButton } from "@/ui";

const ease = Easing.bezier(...easeOut).factory();
/** The next step, always under the thumb: from below the first picture until the viewing itself is on the screen. */
export function ContactBar({ home: h, agent, now, shown, onViewing }: { home: Home; agent?: AgentView; now: Date; shown: boolean; onViewing: () => void }) {
  const t = useTheme();
  const { say, format } = useWords();
  const { bottom } = useSafeAreaInsets();
  const phone = agent?.phone;
  if (!shown) return null;
  return (
    <Animated.View
      entering={SlideInDown.duration(220).easing(ease)}
      exiting={SlideOutDown.duration(160).easing(ease)}
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingLeft: gutter,
        paddingRight: 12,
        paddingTop: 10,
        paddingBottom: bottom + 10,
        backgroundColor: t.ground,
        borderTopWidth: 1,
        borderColor: t.line,
      }}
    >
      <View style={{ flex: 1 }}>
        <Body strong small lines={1}>
          {h.address}
        </Body>
        <Body small soft lines={1}>
          {h.price ? format.money(h.price) : say.status[h.status]}
        </Body>
      </View>
      {phone && <IconButton name="phone" label={say.home.viewing.callAdam} accessibilityRole="link" onPress={() => void Linking.openURL(`tel:${phone.replace(/[^\d+]/g, "")}`)} />}
      <Action label={upcomingViewings(h, now).length ? say.home.viewing.see : say.form.kinds.viewing} onPress={onViewing} />
    </Animated.View>
  );
}
