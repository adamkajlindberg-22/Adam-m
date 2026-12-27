import { ViewTransition, type ReactNode } from "react";

/** The same picture in the list and on the home's page. The browser carries it from one to the other. */
export function Morph({ slug, children }: { slug: string; children: ReactNode }) {
  return (
    <ViewTransition name={`home-${slug}`} share="morph" default="none">
      {children}
    </ViewTransition>
  );
}
