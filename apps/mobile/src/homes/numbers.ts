import { useSyncExternalStore } from "react";
import type { Numbers, Plan } from "@ljuset/domain";
import * as store from "../phone/store";
import { pocket, useMe } from "../state";

/** Prices of the client's own stay in the phone. The rest follows the account, as on the web. */
let kept: Numbers = { prices: {} };
const listeners = new Set<() => void>();
void store.read<Numbers>("numbers").then((n) => n && put(n));
function put(next: Numbers) {
  kept = next;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
let timer: ReturnType<typeof setTimeout> | undefined;

export function useNumbers(): { numbers: Numbers; change: (next: Partial<Numbers>) => void } {
  const mine = useSyncExternalStore(subscribe, () => kept, () => kept);
  const { circle, person } = useMe();
  const plan: Omit<Plan, "id"> = circle.plans[0] ?? { saved: [], places: [] };
  return {
    numbers: person ? { ...mine, ...plan.numbers } : mine,
    change(next) {
      const { prices, fee: _f, operating: _o, ...shared } = { ...mine, ...plan.numbers, ...next };
      put({ ...shared, prices });
      void store.write("numbers", kept);
      if (!person) return;
      // Someone who drags a finger over the sums has not made up their mind at every step.
      clearTimeout(timer);
      timer = setTimeout(() => {
        const { id: _i, ...now } = pocket.state().circle.plans[0] ?? { id: "", saved: [], places: [] };
        pocket.do({ do: "plan", plan: { ...now, numbers: shared } });
      }, 900);
    },
  };
}
