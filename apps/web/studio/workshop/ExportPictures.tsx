"use client";
import { useState } from "react";
import { workshopTexts } from "@ljuset/i18n/workshop";
import { useStudio, useStudioWords } from "../context";
import css from "../Studio.module.css";

/** Takes the pictures out, for the advertisement or for print. The labels go with them. */
export function ExportPictures({ homeId }: { homeId: string }) {
  const { gateway } = useStudio();
  const { locale, t } = useStudioWords();
  const { exports: w } = workshopTexts(locale);
  const [state, setState] = useState<"" | "busy" | "failed">("");
  async function get() {
    setState("busy");
    try {
      const { name, blob } = gateway.exportPictures ? await gateway.exportPictures(homeId) : await fetched(gateway.exportUrl!(homeId));
      const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      setState("");
    } catch {
      setState("failed");
    }
  }
  return (
    <div className={css.stackTight}>
      <h3>{w.title}</h3>
      <p className="soft">{w.text}</p>
      <button type="button" className={css.second} disabled={state === "busy"} onClick={() => void get()}>
        {state === "busy" ? w.getting : w.get}
      </button>
      {state === "failed" && (
        <p role="alert" className={css.error}>
          {t.errors.load}
        </p>
      )}
    </div>
  );
}
async function fetched(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(String(res.status));
  return { name: /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "bilder.zip", blob: await res.blob() };
}
