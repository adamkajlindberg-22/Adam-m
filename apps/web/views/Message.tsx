import type { ReactNode } from "react";
import { Header } from "@/components/Header";
import { routes } from "@/lib/routes";
import css from "./Message.module.css";

/** Used when a page is missing or has failed. */
export function Message({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className={css.page}>
      <Header here={routes.start} />
      <main id="innehall" className={css.words}>
        <h1>{title}</h1>
        <p className="lead">{text}</p>
        {children}
      </main>
    </div>
  );
}
