import { Slider } from "@expo/ui/community/slider";
import { useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Path, Rect, Text } from "react-native-svg";
import { startOfDay, sunDay, sunPosition, zonedParts } from "@ljuset/domain";
import { useTheme, useWords } from "@/settings";
import { type } from "@/theme";
import { Body } from "@/ui";

const R = 100;
/** Looking down at the house: the edge is the horizon, the middle is straight above. North is up. */
const spot = (azimuth: number, altitude: number): [number, number] => {
  const r = R * (1 - Math.max(-6, altitude) / 90);
  const a = (azimuth * Math.PI) / 180;
  return [r * Math.sin(a), -r * Math.cos(a)];
};

/** The way of the sun around a house, on any day of the year. */
export function SunPath({ position, now }: { position: { lat: number; lng: number }; now: Date }) {
  const theme = useTheme();
  const { say, format } = useWords();
  const t = say.home.place.sun;
  const [start] = useState(() => {
    const p = zonedParts(now);
    return { year: p.year, day: Math.round((Date.UTC(p.year, p.month - 1, p.day) - Date.UTC(p.year, 0, 1)) / 864e5) };
  });
  const [day, setDay] = useState(start.day);
  const [minutes, setMinutes] = useState(12 * 60);

  const noon = new Date(Date.UTC(start.year, 0, 1 + day, 11));
  const midnight = startOfDay(noon).getTime();
  const points: string[] = [];
  for (let m = 0; m < 1440; m += 15) {
    const p = sunPosition(new Date(midnight + m * 60_000), position);
    if (p.altitude > -0.8) points.push(spot(p.bearing, p.altitude).map((v) => v.toFixed(1)).join(" "));
  }
  const sun = sunDay(noon, position);
  const at = new Date(midnight + minutes * 60_000);
  const p = sunPosition(at, position);
  const [x, y] = spot(p.bearing, p.altitude);
  const up = p.altitude > -0.8;
  const slider = { minimumTrackTintColor: theme.accent, maximumTrackTintColor: theme.line, thumbTintColor: theme.ink, style: { height: 44, width: "100%" } } as const;
  return (
    <View style={{ gap: 16 }}>
      <Svg viewBox="-128 -122 256 244" accessible accessibilityRole="image" accessibilityLabel={sun.sunrise && sun.sunset ? t.text(format.time(sun.sunrise), format.time(sun.sunset)) : t.title} style={{ width: "100%", maxWidth: 380, aspectRatio: 256 / 244, alignSelf: "center" }}>
        <Circle r={R} fill="none" stroke={theme.inkSoft} strokeWidth={1} />
        <Circle r={R * (2 / 3)} fill="none" stroke={theme.line} strokeWidth={1} />
        <Circle r={R / 3} fill="none" stroke={theme.line} strokeWidth={1} />
        {t.compass.map((c, i) => (
          <Text key={c} x={[0, 114, 0, -114][i]} y={[-107, 5, 118, 5][i]} textAnchor="middle" fill={theme.inkSoft} fontFamily={type.text} fontSize={13}>
            {c}
          </Text>
        ))}
        {points.length > 0 && <Path d={`M${points.join("L")}`} fill="none" stroke={theme.accent} strokeWidth={2} />}
        {up && <Line x1={0} y1={0} x2={x} y2={y} stroke={theme.accent} strokeWidth={1} />}
        <Rect x={-6} y={-6} width={12} height={12} fill={theme.ink} />
        <Circle cx={x} cy={y} r={8} fill={up ? theme.accent : theme.ground} stroke={theme.accent} strokeWidth={1.5} />
      </Svg>
      <Body live>{up ? t.above(String(Math.max(0, Math.round(p.altitude))), t.directions[Math.round(p.bearing / 45) % 8]!) : t.below}</Body>
      <View>
        <View accessible={false} style={{ flexDirection: "row", justifyContent: "space-between", gap: 16 }}>
          <Body small>{t.time}</Body>
          <Body small>{format.time(at)}</Body>
        </View>
        <Slider {...slider} accessibilityLabel={t.time} minimumValue={0} maximumValue={1435} step={5} value={minutes} onValueChange={(v) => setMinutes(Math.round(v))} />
      </View>
      <View>
        <View accessible={false} style={{ flexDirection: "row", justifyContent: "space-between", gap: 16 }}>
          <Body small>{t.day}</Body>
          <Body small>{format.dayOfYear(noon)}</Body>
        </View>
        <Slider {...slider} accessibilityLabel={t.day} minimumValue={0} maximumValue={364} step={1} value={day} onValueChange={(v) => setDay(Math.round(v))} />
      </View>
      {sun.sunrise && sun.sunset && <Body>{t.text(format.time(sun.sunrise), format.time(sun.sunset))}</Body>}
      <Body small soft>
        {t.note}
      </Body>
    </View>
  );
}
