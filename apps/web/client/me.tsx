"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { addTurn, emptyCircle, type Circle, type ClientCommand, type Person, type TalkTurn } from "@ljuset/domain";
import { usePlanKeeper } from "@/lib/plan-keeper";
import { tipFrom } from "@/lib/tip";
import { ClientError, type ClientGateway, type Who } from "./gateway";
import { serverGateway } from "./server";

export interface MeState {
  who: Who;
  /** Whoever is signed in, once the answer has come. */
  person?: Person;
  /** Everything about them, and nothing about anyone else. */
  circle: Circle;
  gateway: ClientGateway;
  busy: boolean;
  error?: ClientError["code"];
  /** Resolves to true when it is saved. */
  send(command: ClientCommand): Promise<boolean>;
  run<T>(work: () => Promise<T>): Promise<T | undefined>;
  /** Puts an answer that has already been kept into what the page shows. */
  answered(talkId: string, turn: TalkTurn): void;
}
const nothing = emptyCircle();
const Context = createContext<MeState>({ who: "none", circle: nothing, gateway: serverGateway, busy: false, send: async () => false, run: async () => undefined, answered: () => {} });
export const useMe = () => useContext(Context);

/** Pages made for one person bring what is known about them. The others ask when the header knows that someone is signed in. */
export function Me({ gateway = serverGateway, initial, children }: { gateway?: ClientGateway; initial?: Circle; children: ReactNode }) {
  const who = useSyncExternalStore(gateway.subscribe, gateway.who, () => "none" as const);
  const [circle, setCircle] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ClientError["code"]>();
  const line = useRef<Promise<unknown>>(Promise.resolve());

  // Whichever page a friend's link opens, it is remembered there.
  useEffect(() => void tipFrom(location.search), []);

  const known = !!initial;
  useEffect(() => {
    if (known) return;
    let here = true;
    if (who === "client") void gateway.me().then((found) => here && setCircle(found));
    return () => void (here = false);
  }, [who, gateway, known]);

  const run = useCallback(<T,>(work: () => Promise<T>): Promise<T | undefined> => {
    const next = line.current.then(async () => {
      setBusy(true);
      setError(undefined);
      try {
        return await work();
      } catch (e) {
        setError(e instanceof ClientError ? e.code : "network");
        return undefined;
      } finally {
        setBusy(false);
      }
    });
    line.current = next;
    return next;
  }, []);
  const send = useCallback(
    async (command: ClientCommand) =>
      !!(await run(async () => {
        setCircle(await gateway.send(command));
        return true;
      })),
    [run, gateway],
  );
  const answered = useCallback((talkId: string, turn: TalkTurn) => setCircle((c) => (c?.people[0] ? addTurn(c, c.people[0].id, talkId, turn) : c)), []);
  const seen = known || who === "client" ? circle : undefined;
  usePlanKeeper(seen?.people[0], seen?.plans[0], send);
  const value = useMemo<MeState>(() => ({ who: known && who === "none" ? "client" : who, person: seen?.people[0], circle: seen ?? nothing, gateway, busy, error, send, run, answered }), [who, known, seen, gateway, busy, error, send, run, answered]);
  return <Context value={value}>{children}</Context>;
}
