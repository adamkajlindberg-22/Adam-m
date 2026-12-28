import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { AREA_KEYS, AREA_NAMES, fits, MOST_WISHES, newId, type AreaKey, type Home, type Wish } from "@ljuset/domain";
import { useTheme, useWords } from "@/settings";
import { pocket, useMe } from "@/state";
import { Body, Check, Display, Field, Quiet, Second } from "@/ui";

const NUMBERS = ["rooms", "livingArea", "price", "fee"] as const;
const EMPTY = { areas: [] as AreaKey[], rooms: "", livingArea: "", price: "", fee: "", elevator: false, outdoor: false };
export const digits = (s: string) => Number(s.replace(/\D/g, "").slice(0, 9)) || undefined;

/** What a client is looking for, and what fits today. */
export function Wishes({ homes }: { homes: Home[] }) {
  const theme = useTheme();
  const { k, format } = useWords();
  const t = k.wish;
  const { circle } = useMe();
  const [open, setOpen] = useState(false);
  const [told, setTold] = useState(EMPTY);
  const [saved, setSaved] = useState(false);
  const says = (w: Wish) =>
    [
      w.areas.length ? w.areas.map((a) => AREA_NAMES[a]).join(", ") : t.anywhere,
      w.rooms && t.says.rooms(format.decimal(w.rooms)),
      w.livingArea && t.says.area(format.number(w.livingArea)),
      w.price && t.says.price(format.money(w.price)),
      w.fee && t.says.fee(format.money(w.fee)),
      w.elevator && t.says.elevator,
      w.outdoor && t.says.outdoor,
    ]
      .filter(Boolean)
      .join(", ");
  function save() {
    const numbers = Object.fromEntries(NUMBERS.flatMap((n) => (digits(told[n]) ? [[n, digits(told[n])]] : [])));
    pocket.do({ do: "wish", wish: { id: newId(), areas: told.areas, ...numbers, ...(told.elevator ? { elevator: true } : {}), ...(told.outdoor ? { outdoor: true } : {}) } });
    setTold(EMPTY);
    setOpen(false);
    setSaved(true);
  }
  return (
    <View style={{ gap: 16 }}>
      <Display size={34}>{t.title}</Display>
      <Body>{t.text}</Body>
      {circle.wishes.map((w) => {
        const now = homes.filter((h) => fits({ ...h, roomCount: h.roomCount }, w));
        return (
          <View key={w.id} style={{ gap: 4, paddingVertical: 12, borderBottomWidth: 1, borderColor: theme.line }}>
            <Body strong>{says(w)}</Body>
            <Body soft>{t.fits(now.length)}</Body>
            {now.slice(0, 4).map((h) => (
              <Quiet key={h.id} label={h.address} accessibilityRole="link" onPress={() => router.push({ pathname: "/bostader/[slug]", params: { slug: h.slug } })} />
            ))}
            <Quiet label={t.remove} more={says(w)} onPress={() => pocket.do({ do: "drop-wish", id: w.id })} />
          </View>
        );
      })}
      {!circle.wishes.length && !open && <Body soft>{t.none}</Body>}
      {open ? (
        <View style={{ gap: 16 }}>
          <View>
            <Body strong small>
              {t.areas}
            </Body>
            {AREA_KEYS.map((a) => (
              <Check key={a} label={AREA_NAMES[a]} value={told.areas.includes(a)} onChange={(on) => setTold({ ...told, areas: on ? [...told.areas, a] : told.areas.filter((x) => x !== a) })} />
            ))}
          </View>
          {NUMBERS.map((n) => (
            <Field key={n} label={t[n]} inputMode="numeric" value={told[n]} onChangeText={(v) => setTold({ ...told, [n]: digits(v) ? format.number(digits(v)!) : "" })} />
          ))}
          {(["elevator", "outdoor"] as const).map((x) => (
            <Check key={x} label={t[x]} value={told[x]} onChange={(on) => setTold({ ...told, [x]: on })} />
          ))}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
            <Second label={t.save} onPress={save} />
            <Quiet label={t.cancel} onPress={() => setOpen(false)} />
          </View>
        </View>
      ) : (
        circle.wishes.length < MOST_WISHES && <Second label={t.new} onPress={() => (setOpen(true), setSaved(false))} />
      )}
      {saved && <Body live>{t.saved}</Body>}
    </View>
  );
}
