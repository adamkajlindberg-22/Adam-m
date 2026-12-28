import { useRef, useState, type ComponentRef } from "react";
import { TextInput, View } from "react-native";
import { newId, validateLead, type LeadErrors, type LeadKind } from "@ljuset/domain";
import { gateway } from "@/gateway";
import { useWords } from "@/settings";
import { pocket, useApp, useMe, useTry } from "@/state";
import { Action, Body, Check, Choice, Display, Field } from "@/ui";

/** To Adam from someone without an account, or, for whoever has one, a question that is answered in their own room. */
export function LeadForm({ kinds, listingId }: { kinds: LeadKind[]; listingId?: string }) {
  const { say, t } = useWords();
  const { person } = useMe();
  const { online } = useApp();
  const { busy, error, run } = useTry();
  const [kind, setKind] = useState(kinds[0]!);
  const [told, setTold] = useState({ name: "", contact: "", message: "", marketing: false });
  const [errors, setErrors] = useState<LeadErrors>({});
  const [result, setResult] = useState<"delivered" | "not-sent" | "wait">();
  const first = useRef<ComponentRef<typeof TextInput>>(null);
  const second = useRef<ComponentRef<typeof TextInput>>(null);
  const own = !!person && !!listingId;
  const change = (next: Partial<typeof told>) => setTold({ ...told, ...next });

  async function send() {
    const message = told.message.trim();
    if (own) {
      pocket.do({ do: "ask", id: newId(), kind: kind === "viewing" ? "viewing" : "question", text: message || say.form.kinds[kind], listingId: listingId! });
      return setResult("delivered");
    }
    const found = validateLead(told);
    setErrors(found);
    if (found.name) return first.current?.focus();
    if (found.contact) return second.current?.focus();
    const sent = await run(() => gateway.sendForm({ kind, name: told.name.trim(), contact: told.contact.trim(), ...(message ? { message } : {}), ...(listingId ? { listingId } : {}), marketingConsent: told.marketing }));
    if (sent) setResult(sent);
  }
  if (result === "delivered" || result === "not-sent") {
    const words = result === "delivered" ? say.form.delivered : say.form.notSent;
    return (
      <View accessibilityLiveRegion="polite" style={{ gap: 8 }}>
        <Display size={30} level={3}>
          {words.title}
        </Display>
        <Body>{own ? t.room.waiting : words.text}</Body>
      </View>
    );
  }
  const wrong = (field: "name" | "contact") => errors[field] && say.form.errors[field][errors[field]];
  return (
    <View style={{ gap: 20 }}>
      {kinds.length > 1 && <Choice label={say.form.choose} value={kind} onChange={setKind} options={kinds.map((k) => ({ value: k, label: say.form.kinds[k] }))} />}
      {!own && (
        <>
          <Field ref={first} label={say.form.name} value={told.name} error={wrong("name")} autoComplete="name" textContentType="name" autoCapitalize="words" returnKeyType="next" onSubmitEditing={() => second.current?.focus()} onChangeText={(name) => (change({ name }), setErrors({ ...errors, name: undefined }))} />
          <Field ref={second} label={say.form.contact} value={told.contact} error={wrong("contact")} autoComplete="email" textContentType="emailAddress" autoCapitalize="none" autoCorrect={false} onChangeText={(contact) => (change({ contact }), setErrors({ ...errors, contact: undefined }))} />
        </>
      )}
      <Field label={say.form.message} multiline maxLength={4000} value={told.message} onChangeText={(message) => change({ message })} />
      {!own && <Check label={say.form.marketing} note={say.form.marketingNote} value={told.marketing} onChange={(marketing) => change({ marketing })} />}
      <Action label={say.form.submit[kind]} busy={busy} onPress={() => void send()} />
      {(error || result === "wait") && <Body alert>{result === "wait" || error === "wait" ? say.form.wait : say.form.failed}</Body>}
      {!own && online === false && !error && <Body soft>{say.app.offline.title}.</Body>}
    </View>
  );
}
