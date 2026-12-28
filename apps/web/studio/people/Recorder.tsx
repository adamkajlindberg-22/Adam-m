"use client";
import type { Voice } from "@ljuset/domain";
import { VoicePlayer } from "@/client/Voice";
import { useStudio, useStudioWords } from "../context";
import { useRecording } from "../useRecording";
import css from "../Studio.module.css";

const MOST = 180;

/** Records a message to one client. The microphone is only on while the red mark shows. */
export function Recorder({ client, voice, onChange }: { client: string; voice?: Voice; onChange: (voice?: Voice) => void }) {
  const { voice: keep, gateway, busy } = useStudio();
  const { p } = useStudioWords();
  const words = p.voice;
  const { seconds, take, problem, start, stop, drop } = useRecording(MOST);
  if (seconds !== undefined) {
    return (
      <div className={css.recorder} data-on="">
        <p role="status">{words.recording(seconds)}</p>
        <button type="button" className={css.second} onClick={stop}>
          {words.stop}
        </button>
      </div>
    );
  }
  return (
    <div className={css.recorder}>
      {take ? (
        <>
          <VoicePlayer src={take.url} seconds={take.seconds} label={words.listen} length={words.seconds} />
          <button
            type="button"
            className={css.second}
            disabled={busy}
            onClick={async () => {
              const file = await keep(client, take.blob);
              if (file) (onChange({ file, seconds: take.seconds }), drop());
            }}
          >
            {words.keep}
          </button>
          <button type="button" className={css.small} onClick={drop}>
            {words.drop}
          </button>
        </>
      ) : (
        <>
          {voice && <VoicePlayer src={gateway.file(voice.file)} seconds={voice.seconds} label={words.listen} length={words.seconds} />}
          <button type="button" className={css.second} onClick={() => void start()}>
            {voice ? words.again : words.record}
          </button>
          {voice ? (
            <button type="button" className={css.small} onClick={() => onChange(undefined)}>
              {words.drop}
            </button>
          ) : (
            <span className="soft">{words.most}</span>
          )}
        </>
      )}
      {problem && (
        <p className={css.error} role="alert">
          {words[problem]}
        </p>
      )}
    </div>
  );
}
