import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useEffect } from "react";
import { View } from "react-native";
import type { Voice } from "@ljuset/domain";
import { gateway } from "@/gateway";
import { useTheme, useWords } from "@/settings";
import { Body, Icon, Press } from "@/ui";

/** One message from Adam's own mouth. Nothing sounds until the client asks for it. */
export function VoicePlayer({ voice }: { voice: Voice }) {
  const t = useTheme();
  const { t: c, a } = useWords();
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const total = status.duration || voice.seconds || 1;
  useEffect(() => {
    if (status.didJustFinish) void player.seekTo(0).then(() => player.pause());
  }, [status.didJustFinish, player]);
  const press = () => {
    if (status.playing) return player.pause();
    // Not fetched before it is wanted.
    if (!status.isLoaded) player.replace(gateway.file(voice.file));
    player.play();
  };
  return (
    <Press accessibilityLabel={`${status.playing ? a.voice.pause : c.room.listen}, ${c.room.seconds(Math.max(1, Math.round(voice.seconds)))}`} onPress={press} style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 48 }}>
      <View style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: t.ink }}>
        <Icon name={status.playing ? "pause" : "play"} />
      </View>
      <View style={{ flex: 1, gap: 8 }}>
        <Body>{c.room.listen}</Body>
        <View style={{ height: 2, backgroundColor: t.line }}>
          <View style={{ height: 2, backgroundColor: t.accent, width: `${Math.min(100, (status.currentTime / total) * 100)}%` }} />
        </View>
      </View>
      <Body small soft>
        {c.room.seconds(Math.max(1, Math.round(voice.seconds)))}
      </Body>
    </Press>
  );
}
