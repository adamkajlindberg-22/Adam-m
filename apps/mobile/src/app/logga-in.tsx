import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { EMAIL } from "@ljuset/domain";
import { Sheet } from "@/client/sheet";
import { gateway, isDemo } from "@/gateway";
import { DEMO_CODES } from "@/gateway/demo-codes";
import { codeIn } from "@/phone/links";
import { useWords } from "@/settings";
import { pocket, useTry } from "@/state";
import { Action, Body, Display, Field, Line, Quiet, Second } from "@/ui";

/** Three ways in: a link by e-mail, a passkey, or a key that Adam has given. No password in any of them. */
export default function SignIn() {
  const { t, a, say } = useWords();
  const s = t.signIn;
  const [email, setEmail] = useState("");
  const [wrong, setWrong] = useState<string>();
  const [sent, setSent] = useState<string>();
  const [pasted, setPasted] = useState<string>();
  const [staff, setStaff] = useState(false);
  const link = useTry();
  const passkey = useTry();
  const canPasskey = !!gateway.passkeys?.possible();

  async function send() {
    const to = email.trim();
    if (!EMAIL.test(to)) return setWrong(s.invalid);
    const said = await link.run(() => gateway.askForLink(to));
    if (said === "sent") setSent(to);
    if (said === "wait") setWrong(say.form.wait);
  }
  async function enter() {
    const let_in = await passkey.run(() => gateway.passkeys!.enter());
    if (!let_in) return;
    if (let_in.staff) return setStaff(true);
    await passkey.run(() => pocket.enter(let_in));
    router.dismissTo("/mitt-rum");
  }
  async function paste() {
    const code = codeIn(await Clipboard.getStringAsync().catch(() => ""));
    if (!code) return setPasted(a.key.pasted);
    router.replace({ pathname: "/nyckel/[code]", params: { code } });
  }
  return (
    <Sheet>
      <Display size={48} level={1}>
        {s.title}
      </Display>
      {staff && (
        <View style={{ gap: 8 }}>
          <Display size={28}>{a.account.studio.title}</Display>
          <Body live>{a.account.studio.text}</Body>
        </View>
      )}
      {sent ? (
        <View accessibilityLiveRegion="polite" style={{ gap: 8 }}>
          <Display size={28}>{s.sent.title}</Display>
          <Body>{s.sent.text(sent)}</Body>
          {isDemo && <Body soft>{a.account.demo}</Body>}
        </View>
      ) : (
        <>
          <Body lead>{s.text}</Body>
          <Field label={s.email} value={email} error={wrong} inputMode="email" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" autoCorrect={false} returnKeyType="send" onSubmitEditing={() => void send()} onChangeText={(v) => (setEmail(v), setWrong(undefined))} />
          <Action label={s.send} busy={link.busy} onPress={() => void send()} />
          {link.error && <Body alert>{t.key.failed}</Body>}
        </>
      )}
      {canPasskey && (
        <View style={{ gap: 8 }}>
          <Second label={s.passkey} busy={passkey.busy} onPress={() => void enter()} />
          <Body small soft>
            {s.passkeyHint}
          </Body>
          {passkey.error && <Body alert>{s.passkeyFailed}</Body>}
        </View>
      )}
      <Line />
      <View style={{ gap: 8 }}>
        <Body strong>{a.key.have}</Body>
        <Quiet icon="scan" label={a.key.scan} onPress={() => router.replace("/skanna")} />
        <Quiet icon="key" label={a.key.paste} onPress={() => void paste()} />
        {pasted && <Body alert>{pasted}</Body>}
        {isDemo && <Quiet label={DEMO_CODES.enter} onPress={() => router.replace({ pathname: "/nyckel/[code]", params: { code: DEMO_CODES.key } })} />}
      </View>
      <View style={{ gap: 4 }}>
        <Body strong>{s.noKey}</Body>
        <Quiet label={s.ask} onPress={() => router.replace("/begar-tilltrade")} />
      </View>
    </Sheet>
  );
}
