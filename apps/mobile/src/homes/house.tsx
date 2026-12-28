import { useState } from "react";
import { Linking, Text, View } from "react-native";
import { sunDay, type Home, type Rate } from "@ljuset/domain";
import { nearHome } from "@ljuset/domain/areas";
import { Labelled } from "@/pictures";
import { useTheme, useWords } from "@/settings";
import { type } from "@/theme";
import { Body, Display, Icon, Line, Part, Press, Quiet, Row } from "@/ui";
import { Long } from "./long";
import { AssociationCheck, capital } from "./money";
import { WIDEST } from "./rooms";
import { SunPath } from "./sun-path";

/** A home that Adam has only begun to describe has no empty sections. */
const HOUSE = ["energyClass", "tenure", "buildingType", "builtYear", "bedrooms", "elevator", "outdoorNote", "parkingNote", "otherBuildings", "heating", "ventilation", "windows", "broadband", "renovations", "areaSource", "apartmentNumber"] as const;
export const hasHouse = (h: Home) => HOUSE.some((k) => h[k] !== undefined);
export const hasPlace = (h: Home) => !!h.position || h.areaTexts.length > 0 || h.surroundings.length > 0;

/** What a phone shows of the facts before anyone asks for the rest. */
const FIRST = 6;
/** A long value goes below its label, since a phone has no room for it beside. */
const Fact = ({ label, value }: { label: string; value?: string | number }) => (typeof value === "string" && value.length > 28 ? <Row label={label} below={<Body select>{value}</Body>}>{" "}</Row> : <Row label={label}>{value}</Row>);

export function House({ home: h }: { home: Home }) {
  const t = useTheme();
  const { say, format } = useWords();
  const w = say.home.house;
  const [all, setAll] = useState(false);
  const yes = h.elevator === undefined ? undefined : h.elevator ? w.yes : w.no;
  const facts = (
    [
      [w.rows.tenure, h.tenure],
      [w.rows.buildingType, h.buildingType],
      [w.rows.builtYear, h.builtYear && String(h.builtYear)],
      [w.rows.bedrooms, h.bedrooms],
      [w.rows.elevator, yes],
      [w.rows.outdoorNote, h.outdoorNote],
      [w.rows.parkingNote, h.parkingNote],
      [w.rows.otherBuildings, h.otherBuildings],
      [w.rows.heating, h.heating],
      [w.rows.ventilation, h.ventilation],
      [w.rows.windows, h.windows],
      [w.rows.broadband, h.broadband],
      [w.rows.renovations, h.renovations],
      [w.rows.areaSource, h.areaSource && capital(h.areaSource)],
      [w.rows.apartmentNumber, h.apartmentNumber],
    ] as [string, string | number | undefined][]
  ).filter(([, value]) => value !== undefined && value !== "");
  return (
    <Part title={w.title}>
      {h.energyClass && (
        <View style={{ gap: 12 }}>
          <View accessible accessibilityRole="image" accessibilityLabel={w.energyScale(h.energyClass)} style={{ flexDirection: "row", gap: 2 }}>
            {["A", "B", "C", "D", "E", "F", "G"].map((c) => (
              <View key={c} style={{ flex: 1, height: 40, alignItems: "center", justifyContent: "center", backgroundColor: c === h.energyClass ? t.ink : t.raised }}>
                <Text style={{ fontFamily: c === h.energyClass ? type.strong : type.text, fontSize: 17, color: c === h.energyClass ? t.ground : t.inkSoft }}>{c}</Text>
              </View>
            ))}
          </View>
          <Body soft>{[h.energyUse && h.energyUseKind && `${w.energyUse[h.energyUseKind](format.number(h.energyUse))}.`, h.energyDeclaredAt && `${w.energyDate(format.date(new Date(h.energyDeclaredAt)))}.`].filter(Boolean).join(" ")}</Body>
        </View>
      )}
      <View>
        {(all ? facts : facts.slice(0, FIRST)).map(([label, value]) => (
          <Fact key={label} label={label} value={value} />
        ))}
        {facts.length > FIRST + 1 && <Quiet label={all ? say.home.less : w.all} accessibilityState={{ expanded: all }} aria-expanded={all} onPress={() => setAll(!all)} />}
      </View>
    </Part>
  );
}

/** Something long that is opened by those who want to read it. */
export function Fold({ title, children }: { title: string; children: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Press wide onPress={() => setOpen(!open)} accessibilityState={{ expanded: open }} aria-expanded={open} style={{ minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <Body strong>{title}</Body>
        <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}>
          <Icon name="down" />
        </View>
      </Press>
      {open && <Body style={{ paddingBottom: 16 }}>{children}</Body>}
      <Line />
    </View>
  );
}

export function Association({ home: h, today, rates }: { home: Home; today: string; rates?: Rate[] }) {
  const { say, format, a: app } = useWords();
  const w = say.home.association;
  const a = h.association ?? {};
  const d = say.home.documents;
  const texts = (["about", "renovations", "sharedSpaces", "parking", "feeInformation", "insurance", "broadband", "other"] as const).filter((k) => a[k]);
  return (
    <View style={{ gap: 40 }}>
      {h.association && (
        <Part title={a.name ?? w.title}>
          {a.taxStatus && <Body lead>{a.taxStatus === "genuine" ? w.genuine : w.nonGenuine}</Body>}
          <View>
            <Fact label={w.homes} value={a.homes} />
            <Fact label={w.rentals} value={a.rentals} />
            <Fact label={w.premises} value={a.premises} />
            <Fact label={w.ownsLand} value={a.ownsLand} />
            <Fact label={w.transferFee} value={a.transferFee && format.money(a.transferFee)} />
            <Fact label={w.pledgeFee} value={a.pledgeFee && format.money(a.pledgeFee)} />
            <Fact label={w.acceptsLegalEntity} value={a.acceptsLegalEntity} />
            <Fact label={w.acceptsSharedOwnership} value={a.acceptsSharedOwnership} />
            <Fact label={w.orgNumber} value={a.orgNumber} />
          </View>
          {a.website && <Quiet label={w.website} accessibilityRole="link" onPress={() => void Linking.openURL(a.website!)} />}
        </Part>
      )}
      <AssociationCheck home={h} today={today} rates={rates} />
      {texts.length > 0 && (
        <Part gap={0}>
          {texts.map((k) => (
            <Fold key={k} title={w.texts[k]}>
              {a[k]!}
            </Fold>
          ))}
        </Part>
      )}
      {h.documents.length > 0 && (
        <Part title={d.title} size={30} gap={8}>
          {h.documents.map((x) => (
            <View key={x.id}>
              <Quiet icon="file" label={x.name} accessibilityRole="link" onPress={() => void Linking.openURL(x.url)} />
              <Body small soft style={{ paddingLeft: 28 }}>
                {x.changedAt ? d.updated(format.date(new Date(x.changedAt))) : x.own ? "" : d.opens}
              </Body>
            </View>
          ))}
          <Body small soft>
            {app.home.documents}
          </Body>
        </Part>
      )}
    </View>
  );
}

/** Opens the phone's own map with the way there. */
export const routeTo = ({ lat, lng }: { lat: number; lng: number }) => void Linking.openURL(process.env.EXPO_OS === "ios" ? `https://maps.apple.com/?daddr=${lat},${lng}` : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`);

export function Place({ home: h, now, near, onOpen }: { home: Home; now: Date; near: boolean; onOpen: (p: Home["hero"]) => void }) {
  const t = useTheme();
  const { say, w, a, format } = useWords();
  const p = say.home.place;
  const n = w.nearest;
  const around = h.position && nearHome(h.position);
  const sun = h.position && sunDay(now, h.position);
  return (
    <View style={{ gap: 32 }}>
      <Part title={p.title}>
        <Body lead>{[h.address, h.city].filter(Boolean).join(", ")}</Body>
        {h.position && <Quiet icon="route" label={a.home.route} accessibilityRole="link" onPress={() => routeTo(h.position!)} />}
        {h.areaTexts.map((x) => (
          <View key={x.kind} style={{ gap: 6 }}>
            <Display size={24} level={3}>
              {p.texts[x.kind]}
            </Display>
            <Long about={p.texts[x.kind]} fits={260}>
              {[x.text]}
            </Long>
          </View>
        ))}
        {around && (
          <View style={{ gap: 20 }}>
            {(["stations", "schools"] as const).map(
              (kind) =>
                around[kind].length > 0 && (
                  <View key={kind}>
                    <Display size={24} level={3}>
                      {n[kind]}
                    </Display>
                    {around[kind].map((x) => (
                      <Row key={x.name} label={x.name}>
                        {n.km(format.decimal(x.km))}
                      </Row>
                    ))}
                  </View>
                ),
            )}
            <Body small soft>
              {n.note}
            </Body>
          </View>
        )}
        {sun?.sunrise && sun.sunset && (
          <View style={{ gap: 12 }}>
            <Display size={24} level={3}>
              {p.sun.title}
            </Display>
            <SunPath position={h.position!} now={now} />
          </View>
        )}
      </Part>
      {h.surroundings.length > 0 && (
        <View style={{ gap: 12, width: "100%", maxWidth: WIDEST, alignSelf: "center" }}>
          {h.surroundings.map((x) => (near ? <Labelled key={x.id} picture={x} width={960} onOpen={() => onOpen(x)} /> : <View key={x.id} style={{ width: "100%", aspectRatio: x.width / x.height, backgroundColor: t.raised }} />))}
        </View>
      )}
    </View>
  );
}
