import { useEffect, useState } from "react";
import { View } from "react-native";
import type { Gateway, Passkey } from "@/gateway/gateway";
import { useWords } from "@/settings";
import { Body, Quiet, Second } from "@/ui";

/** Opening with a finger or a face. */
export function Passkeys({ passkeys }: { passkeys: NonNullable<Gateway["passkeys"]> }) {
  const { t, format } = useWords();
  const words = t.account;
  const [list, setList] = useState<Passkey[]>([]);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => void passkeys.list().then(setList, () => {}), [passkeys]);
  async function change(work: () => Promise<Passkey[]>) {
    setBusy(true);
    setFailed(false);
    await work().then(setList, () => setFailed(true));
    setBusy(false);
  }
  return (
    <View style={{ gap: 12 }}>
      <Body>{words.waysText}</Body>
      {list.map((k) => (
        <View key={k.id}>
          <Body strong>{k.name ?? "Passkey"}</Body>
          {k.createdAt && <Body soft>{words.passkeyAdded(format.date(new Date(k.createdAt)))}</Body>}
          <Quiet label={words.remove} more={k.name} onPress={() => void change(() => passkeys.remove(k.id))} />
        </View>
      ))}
      <Second icon="key" label={words.addPasskey} busy={busy} onPress={() => void change(() => passkeys.add())} />
      {failed && <Body alert>{words.passkeyFailed}</Body>}
    </View>
  );
}
