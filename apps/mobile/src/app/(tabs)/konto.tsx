import { router } from "expo-router";
import { useState } from "react";
import { Linking, View } from "react-native";
import { CHANNELS, EMAIL, isPhone, NOTICES, type Channel, type Notice, type Notices } from "@ljuset/domain";
import { Passkeys } from "@/client/passkeys";
import { gateway, isDemo } from "@/gateway";
import { GoodToHave } from "@/homes/good-to-have";
import { AgentLines } from "@/homes/viewing";
import { useNotices, version } from "@/phone/notifications";
import { handOver } from "@/phone/files";
import { Screen } from "@/screen";
import { useSettings, useTheme, useWords, type Appearance } from "@/settings";
import { pocket, useApp, useMe, useTry } from "@/state";
import { Action, Body, Check, Choice, Display, Field, Icon, Part, Press, Quiet, Second, Sure } from "@/ui";

export default function Account() {
  const { a, say } = useWords();
  const { person } = useMe();
  const { portal } = useApp();
  return (
    <Screen tab gap={64}>
      <Part gap={16}>
        <Display size={56} level={1}>
          {a.tabs.account}
        </Display>
        {!person && (
          <>
            <Body lead>{a.account.closed.text}</Body>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
              <Action label={a.account.signIn} onPress={() => router.push("/logga-in")} />
              <Second label={a.account.access} onPress={() => router.push("/begar-tilltrade")} />
            </View>
          </>
        )}
        {isDemo && <Body soft>{a.account.demo}</Body>}
      </Part>
      <Look />
      {person && <Mine key={person.id} />}
      {portal?.agent && (
        <Part title={say.agentPage.contact}>
          <AgentLines agent={portal.agent} />
        </Part>
      )}
      <GoodToHave />
      <Part gap={4}>
        <Quiet label={say.footer.privacy} accessibilityRole="link" onPress={() => router.push("/integritet")} />
        <Body small soft>
          {a.account.version(version)}
        </Body>
      </Part>
      {person && (
        <Part>
          <Leave />
        </Part>
      )}
    </Screen>
  );
}

/** The light and the language. They belong to the phone, so nobody has to sign in to change them. */
function Look() {
  const { a, t } = useWords();
  const { appearance, locale, change } = useSettings();
  const { person } = useMe();
  return (
    <Part title={a.account.look} gap={20}>
      <View style={{ gap: 8 }}>
        <Choice label={a.account.light} value={appearance} onChange={(v) => change({ appearance: v })} options={(["auto", "light", "dark"] as Appearance[]).map((v) => ({ value: v, label: a.account.lights[v] }))} />
        <Body small soft>
          {a.account.lightText}
        </Body>
      </View>
      <Choice
        label={t.account.language}
        value={locale}
        onChange={(v) => {
          change({ locale: v });
          // What Adam sends follows the language the client reads in.
          if (person && person.language !== v) pocket.do({ do: "settings", name: person.name, ...(person.email ? { email: person.email } : {}), ...(person.phone ? { phone: person.phone } : {}), language: v, notices: person.notices, marketing: !!person.marketingAt });
        }}
        options={(["sv", "en"] as const).map((v) => ({ value: v, label: t.account.languages[v] }))}
      />
    </Part>
  );
}

function Mine() {
  const { t, a, k } = useWords();
  const words = t.account;
  const { circle, person } = useMe();
  const { online } = useApp();
  const me = person!;
  const phone = useNotices();
  const [told, setTold] = useState(() => ({ name: me.name, email: me.email ?? "", phone: me.phone ?? "", notices: me.notices, marketing: !!me.marketingAt }));
  const [wrong, setWrong] = useState<"name" | "email" | "phone">();
  const [saved, setSaved] = useState(false);
  const [sure, setSure] = useState<"talks" | "all">();
  const [gone, setGone] = useState(false);
  const data = useTry();
  const change = (next: Partial<typeof told>) => {
    setTold({ ...told, ...next });
    setWrong(undefined);
    setSaved(false);
  };
  function save(now = told) {
    const [name, email, number] = [now.name.trim(), now.email.trim(), now.phone.trim()];
    const bad = !name ? "name" : email && !EMAIL.test(email) ? "email" : number && !isPhone(number) ? "phone" : undefined;
    setWrong(bad);
    if (bad) return;
    pocket.do({ do: "settings", name, ...(email ? { email } : {}), ...(number ? { phone: number } : {}), language: me.language, notices: now.notices, marketing: now.marketing });
    setSaved(true);
  }
  function tick(n: Notice, c: Channel, on: boolean) {
    const had = told.notices[n] ?? [];
    change({ notices: { ...told.notices, [n]: on ? [...had, c] : had.filter((x) => x !== c) } as Notices });
    if (on && c === "push" && phone.state === "ask") void phone.ask();
  }
  const field = (name: "name" | "email" | "phone") => ({ label: words[name], value: told[name], error: wrong === name ? words.wrong[name] : undefined, onChangeText: (v: string) => change({ [name]: v }) });
  const seller = me.homes.some((h) => h.as === "seller");
  return (
    <>
      <Part title={words.you} gap={20}>
        <Field {...field("name")} autoComplete="name" textContentType="name" autoCapitalize="words" />
        <Field {...field("email")} inputMode="email" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" autoCorrect={false} />
        <Field {...field("phone")} inputMode="tel" autoComplete="tel" textContentType="telephoneNumber" />
      </Part>
      <Part title={words.notices} gap={20}>
        <Body soft>{words.noticesText}</Body>
        {phone.state === "off" && (
          <View>
            <Body>{a.notices.off}</Body>
            <Quiet label={a.notices.settings} onPress={() => void Linking.openSettings()} />
          </View>
        )}
        {phone.failed && <Body alert>{a.notices.failed}</Body>}
        {NOTICES.filter((n) => (n !== "sale" || seller) && (n !== "reminder" || circle.books.length > 0)).map((n) => (
          <View key={n} style={{ gap: 8 }}>
            <Body>{words.notice[n]}</Body>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {CHANNELS.map((c) => (
                <Tick key={c} label={words.channel[c]} about={words.notice[n]} on={!!told.notices[n]?.includes(c)} onChange={(on) => tick(n, c, on)} />
              ))}
            </View>
          </View>
        ))}
        <Check label={words.marketing} note={words.marketingText} value={told.marketing} onChange={(marketing) => change({ marketing })} />
        <Action label={words.save} onPress={() => save()} />
        <Body live>{saved ? words.saved : ""}</Body>
      </Part>
      <Part title={k.ask.account}>
        <Check label={k.ask.consent.on} note={k.ask.consent.text} value={!!me.aiAt} onChange={(yes) => pocket.do({ do: "ai", yes })} />
        <Body soft>{k.ask.consent.onText}</Body>
        {circle.talks.length > 0 &&
          (sure === "talks" ? (
            <Sure
              text={k.ask.talk.sure}
              yes={k.ask.talk.yes}
              no={k.ask.talk.no}
              onNo={() => setSure(undefined)}
              onYes={() => {
                pocket.do({ do: "forget-talk" });
                setSure(undefined);
                setGone(true);
              }}
            />
          ) : (
            <>
              <Body>{k.ask.accountText}</Body>
              <Quiet label={k.ask.removeAll} onPress={() => setSure("talks")} />
            </>
          ))}
        {gone && !circle.talks.length && <Body live>{k.ask.removedAll}</Body>}
      </Part>
      {gateway.passkeys?.possible() && (
        <Part title={words.ways}>
          <Passkeys passkeys={gateway.passkeys} />
        </Part>
      )}
      <Part title={words.data}>
        <Second label={words.export} busy={data.busy && sure !== "all"} onPress={() => void data.run(async () => handOver("ljuset-hemma.json", await gateway.exportAll(), "application/json"))} />
        <Body soft>{words.exportHint}</Body>
        {sure === "all" ? (
          <Sure
            text={[words.deleteText, seller && words.deleteSeller].filter(Boolean).join(" ")}
            yes={words.deleteYes}
            no={words.deleteNo}
            busy={data.busy}
            onNo={() => setSure(undefined)}
            onYes={() => void data.run(() => pocket.removeAll())}
          />
        ) : (
          <Quiet label={words.delete} onPress={() => setSure("all")} />
        )}
        {data.error && <Body alert>{data.error === "network" || online === false ? a.account.needsSignal : words.failed}</Body>}
      </Part>
    </>
  );
}

function Tick({ label, about, on, onChange }: { label: string; about: string; on: boolean; onChange: (on: boolean) => void }) {
  const t = useTheme();
  return (
    <Press accessibilityRole="checkbox" accessibilityLabel={`${about}, ${label}`} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange(!on)} style={{ minHeight: 44, minWidth: 92, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, borderWidth: 1, borderColor: on ? t.ink : t.inkSoft }}>
      <View style={{ width: 18, height: 18, borderWidth: 1.5, borderColor: t.ink, backgroundColor: on ? t.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{on && <Icon name="check" size={13} color={t.ground} />}</View>
      <Body small>{label}</Body>
    </Press>
  );
}

function Leave() {
  const { t, a } = useWords();
  const { waiting } = useApp();
  const [sure, setSure] = useState(false);
  const { busy, run } = useTry();
  const leave = () => void run(() => pocket.leave());
  return sure && waiting ? (
    <Sure text={a.account.unsent(waiting)} yes={a.account.leaveAnyway} no={a.account.stay} busy={busy} onYes={leave} onNo={() => setSure(false)} />
  ) : (
    <Second label={t.account.leave} busy={busy} onPress={() => (waiting ? setSure(true) : leave())} />
  );
}
