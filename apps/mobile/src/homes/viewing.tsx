import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Linking, View } from "react-native";
import { newId, upcomingViewings, type AgentView, type Home } from "@ljuset/domain";
import { gateway } from "@/gateway";
import { addToCalendar } from "@/phone/calendar";
import { Photo } from "@/pictures";
import { useTheme, useWords } from "@/settings";
import { pocket, useMe } from "@/state";
import { Action, Body, Display, Part, Quiet } from "@/ui";
import { LeadForm } from "./lead-form";
import { capital } from "./money";

const HOUR = 60 * 60_000;
export function CalendarButton({ home, start, end }: { home: Pick<Home, "address" | "city" | "slug">; start: string; end?: string }) {
  const { a } = useWords();
  const [failed, setFailed] = useState(false);
  const from = new Date(start);
  return (
    <View>
      <Quiet
        icon="calendar"
        label={a.calendar.add}
        onPress={() => {
          setFailed(false);
          void addToCalendar({ title: a.calendar.title(home.address), start: from, end: end ? new Date(end) : new Date(from.getTime() + HOUR), place: [home.address, home.city].filter(Boolean).join(", "), url: gateway.page(`/bostader/${home.slug}`) }).catch(() => setFailed(true));
        }}
      />
      {failed && <Body alert>{a.calendar.failed}</Body>}
    </View>
  );
}

/** Adam, one press away. */
export function AgentLines({ agent, about }: { agent: AgentView; about?: string }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, alignItems: "flex-end" }}>
      {agent.portrait && <Photo picture={agent.portrait} width={480} decorative style={{ width: 96, aspectRatio: 4 / 5 }} />}
      {/* The address is long, and goes under the portrait where it does not fit beside it. */}
      <View style={{ paddingTop: 12 }}>
        <Body strong>{agent.name}</Body>
        {agent.phone && <Quiet icon="phone" label={agent.phone} accessibilityRole="link" onPress={() => void Linking.openURL(`tel:${agent.phone!.replace(/[^\d+]/g, "")}`)} />}
        {agent.email && <Quiet icon="mail" label={agent.email} accessibilityRole="link" onPress={() => void Linking.openURL(`mailto:${agent.email}${about ? `?subject=${encodeURIComponent(about)}` : ""}`)} />}
      </View>
    </View>
  );
}

export function Viewing({ home: h, agent, now }: { home: Home; agent?: AgentView; now: Date }) {
  const theme = useTheme();
  const { say, format, t, a } = useWords();
  const { person, circle } = useMe();
  const v = say.home.viewing;
  const ahead = upcomingViewings(h, now);
  const byAppointment = h.viewings.some((x) => !x.start);
  const mine = (viewing: string) => circle.visits.find((x) => x.listingId === h.id && x.viewingId === viewing && !x.cancelledAt);
  return (
    <View style={{ backgroundColor: theme.ground, paddingVertical: 48 }}>
      <Part title={v.title} gap={24}>
        {ahead.length > 0 ? (
          ahead.map((x) => {
            const visit = mine(x.id);
            return (
              <View key={x.id} style={{ gap: 8, paddingBottom: 16, borderBottomWidth: 1, borderColor: theme.line }}>
                <Body lead>{capital(v.time(format.day(new Date(x.start)), format.time(new Date(x.start)), x.end && format.time(new Date(x.end))))}</Body>
                {x.note ? <Body soft>{x.note}</Body> : null}
                {visit ? (
                  <>
                    <Body strong live>
                      {visit.checkedInAt ? t.pass.checkedIn(format.date(new Date(visit.checkedInAt))) : t.pass.coming}
                    </Body>
                    {!visit.checkedInAt && (
                      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 24 }}>
                        <CalendarButton home={h} start={x.start} end={x.end} />
                        <Quiet label={t.room.cancel} more={h.address} onPress={() => pocket.do({ do: "cancel", visitId: visit.id })} />
                      </View>
                    )}
                  </>
                ) : person && x.bookable ? (
                  <>
                    <Action
                      label={t.pass.come}
                      onPress={() => {
                        pocket.do({ do: "sign-up", id: newId(), listingId: h.id, viewingId: x.id, start: x.start });
                        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                      }}
                    />
                    <Body small soft>
                      {t.pass.comeNote}
                    </Body>
                  </>
                ) : x.bookingUrl ? (
                  <Quiet label={v.book} accessibilityRole="link" onPress={() => void Linking.openURL(x.bookingUrl!)} />
                ) : null}
              </View>
            );
          })
        ) : (
          <Body lead>{byAppointment ? v.byAppointment : v.none}</Body>
        )}
        {h.status === "bidding" && (
          <View style={{ gap: 8 }}>
            <Display size={26} level={3}>
              {v.bidding.title}
            </Display>
            <Body>{v.bidding.text}</Body>
            {!h.own && <Quiet label={v.bidding.link} accessibilityRole="link" onPress={() => void Linking.openURL(h.sourceUrl)} />}
          </View>
        )}
        {agent && <AgentLines agent={agent} about={h.address} />}
        <Display size={26} level={3}>
          {a.home.ask}
        </Display>
        <LeadForm kinds={["question", "viewing"]} listingId={h.id} />
        {!h.own && <Quiet label={say.home.original} accessibilityRole="link" onPress={() => void Linking.openURL(h.sourceUrl)} />}
      </Part>
    </View>
  );
}
