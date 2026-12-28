import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { AppState, Linking, View } from "react-native";
import { CHECKS, type Interest, type Visit } from "@ljuset/domain";
import { photograph, pickPhotos, type Taken } from "@/phone/camera";
import { ownSource } from "@/pictures";
import { useTheme, useWords } from "@/settings";
import { pocket, useMe } from "@/state";
import { Action, Body, Check, Choice, Display, Field, Line, Quiet, Second } from "@/ui";

const PAUSE = 900;
/** What the client writes down while looking around. It lies in the phone at once, and reaches the portal when there is signal. */
export function Notes({ visit }: { visit: Visit }) {
  const { t, a } = useWords();
  const theme = useTheme();
  const { circle } = useMe();
  const diary = circle.diaries.find((d) => d.id === visit.id);
  const [notes, setNotes] = useState(diary?.notes ?? "");
  const [adding, setAdding] = useState(false);
  const [denied, setDenied] = useState(false);
  const written = useRef({ from: notes, to: notes });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const keep = useRef(() => {});
  keep.current = () => {
    clearTimeout(timer.current);
    const { from, to } = written.current;
    if (from === to) return;
    written.current = { from: to, to };
    pocket.do({ do: "diary-change", visitId: visit.id, notes: { from, to } });
  };
  const write = (to: string) => {
    setNotes(to);
    written.current = { ...written.current, to };
    clearTimeout(timer.current);
    timer.current = setTimeout(() => keep.current(), PAUSE);
  };
  useEffect(() => {
    // The phone may be put away in the middle of a word.
    const away = AppState.addEventListener("change", (s) => s !== "active" && keep.current());
    return () => {
      away.remove();
      keep.current();
    };
  }, []);

  async function add(take: () => Promise<Taken[] | "denied">) {
    setAdding(true);
    setDenied(false);
    try {
      const taken = await take();
      if (taken === "denied") return setDenied(true);
      for (const { picture, file } of taken) pocket.do({ do: "diary-change", visitId: visit.id, add: [picture] }, [file]);
    } finally {
      setAdding(false);
    }
  }
  const checks = diary?.checks ?? [];
  const pictures = diary?.pictures ?? [];
  return (
    <View style={{ gap: 40 }}>
      <View style={{ gap: 12 }}>
        <Field label={t.pass.notes} hint={t.pass.notesHint} multiline maxLength={10_000} value={notes} onChangeText={write} onBlur={() => keep.current()} style={{ minHeight: 160 }} />
        <Body small soft live>
          {notes && diary?.notes === notes ? a.pass.kept : ""}
        </Body>
      </View>
      <View style={{ gap: 12 }}>
        <Display size={28} level={3}>
          {t.pass.pictures}
        </Display>
        {pictures.length > 0 && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            {pictures.map((p, i) => (
              <View key={p.file} style={{ width: "47%", gap: 2 }}>
                <Image source={ownSource(p.file)} accessible accessibilityLabel={t.pass.picture(i + 1)} alt={t.pass.picture(i + 1)} contentFit="cover" style={{ width: "100%", aspectRatio: 1, backgroundColor: theme.raised }} />
                <Quiet label={t.pass.removePicture} more={String(i + 1)} onPress={() => pocket.do({ do: "diary-change", visitId: visit.id, remove: [p.file] })} />
              </View>
            ))}
          </View>
        )}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          <Second icon="camera" label={a.pass.camera} busy={adding} onPress={() => void add(() => photograph("picture"))} />
          <Second icon="pictures" label={a.pass.library} disabled={adding} onPress={() => void add(() => pickPhotos("picture"))} />
        </View>
        {denied && (
          <View>
            <Body alert>{a.pass.denied}</Body>
            <Quiet label={a.scan.denied.go} onPress={() => void Linking.openSettings()} />
          </View>
        )}
      </View>
      <View>
        <Display size={28} level={3}>
          {t.pass.checks}
        </Display>
        <Body soft live>
          {t.pass.done(checks.length, CHECKS.length)}
        </Body>
        <View style={{ paddingTop: 8 }}>
          {CHECKS.map((c) => (
            <Check
              key={c}
              label={t.pass.check[c]}
              value={checks.includes(c)}
              onChange={(on) => {
                void Haptics.selectionAsync();
                pocket.do({ do: "diary-change", visitId: visit.id, checks: { [c]: on } });
              }}
            />
          ))}
        </View>
      </View>
      {visit.checkedInAt ? (
        <>
          <Line />
          <Tell visit={visit} />
        </>
      ) : (
        <Body soft>{a.pass.before}</Body>
      )}
    </View>
  );
}

const INTERESTS = ["yes", "maybe", "no"] as const;
/** The one thing on the pass that Adam sees. */
function Tell({ visit }: { visit: Visit }) {
  const { t } = useWords();
  const { circle } = useMe();
  const told = circle.feedback.find((f) => f.id === visit.id);
  const [interest, setInterest] = useState<Interest | undefined>(told?.interest);
  const [text, setText] = useState(told?.text ?? "");
  const [open, setOpen] = useState(!told);
  return (
    <View style={{ gap: 16 }}>
      <Display size={28} level={3}>
        {t.pass.feedback}
      </Display>
      {!open && interest ? (
        <>
          <Body live>{`${t.pass.sent} ${t.pass.interest[interest]}.`}</Body>
          <Quiet label={t.pass.changeAnswer} onPress={() => setOpen(true)} />
        </>
      ) : (
        <>
          <Body soft>{t.pass.feedbackText}</Body>
          <Choice hidden label={t.pass.feedback} value={interest} onChange={setInterest} options={INTERESTS.map((x) => ({ value: x, label: t.pass.interest[x] }))} />
          <Field label={t.pass.say} multiline maxLength={4000} value={text} onChangeText={setText} />
          <Action
            label={t.pass.send}
            disabled={!interest}
            onPress={() => {
              pocket.do({ do: "feedback", visitId: visit.id, interest: interest!, ...(text.trim() ? { text: text.trim() } : {}) });
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              setOpen(false);
            }}
          />
        </>
      )}
    </View>
  );
}
