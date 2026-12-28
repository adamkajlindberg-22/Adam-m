"use client";
import { useEffect, useRef } from "react";
import type { ClientCommand, Person, Plan } from "@ljuset/domain";
import { kept } from "./kept";
import { numbers } from "./numbers-store";
import { places } from "./places-store";
import { saved } from "./saved-store";

/** Whose list lies in this browser. Without it, what was saved before signing in is added to the account once. */
const owner = kept<string>("ljuset.plan-of.v1", "", (v) => (typeof v === "string" ? v : undefined));

const planNow = (): Omit<Plan, "id"> => {
  const { down, interest, buyers } = numbers.get();
  const told = { ...(down !== undefined ? { down } : {}), ...(interest !== undefined ? { interest } : {}), ...(buyers !== undefined ? { buyers } : {}) };
  return { saved: saved.get().slice(0, 60), ...(Object.keys(told).length ? { numbers: told } : {}), places: places.get() };
};

/** Saved homes, figures and places follow a client from one device to the next. Notes stay where they were written. */
export function usePlanKeeper(person: Person | undefined, plan: Plan | undefined, send: (command: ClientCommand) => Promise<boolean>) {
  const ready = useRef<string>(undefined);
  const id = person?.id;
  useEffect(() => {
    if (!id) return;
    if (ready.current !== id) {
      ready.current = id;
      const first = owner.get() !== id;
      const stranger = first && owner.get() !== "";
      // Someone else's list in a shared browser is not taken along.
      const here = stranger ? { saved: [], places: [] } : { saved: saved.get(), places: places.get() };
      if (plan || stranger) {
        const ids = [...new Set([...(plan?.saved ?? []), ...(first ? here.saved : [])])];
        const spots = [...(plan?.places ?? []), ...(first ? here.places.filter((p) => !plan?.places.some((x) => x.name === p.name)) : [])].slice(0, 5);
        saved.set(ids);
        places.set(spots);
        const { down: _d, interest: _i, buyers: _b, ...rest } = numbers.get();
        if (plan?.numbers || stranger) numbers.set({ ...rest, ...plan?.numbers });
      }
      owner.set(id);
    }
    let last = JSON.stringify(plan ? { saved: plan.saved, numbers: plan.numbers, places: plan.places } : planNow());
    let timer: ReturnType<typeof setTimeout> | undefined;
    const keep = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const next = planNow();
        const text = JSON.stringify({ saved: next.saved, numbers: next.numbers, places: next.places });
        if (text === last) return;
        last = text;
        void send({ do: "plan", plan: next });
      }, 900);
    };
    const stops = [saved, numbers, places].map((s) => s.subscribe(keep));
    keep();
    return () => {
      clearTimeout(timer);
      stops.forEach((stop) => stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the plan is read once, when the person is known
  }, [id, send]);
}
