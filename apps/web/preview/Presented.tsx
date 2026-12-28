import type { Cards } from "@ljuset/domain";
import { nearHome } from "@ljuset/domain/areas";
import { useMe } from "@/client/me";
import { PresentationView } from "@/client/selling/PresentationView";

export default function Presented({ portal, now }: { portal: Cards; now: string }) {
  const { circle } = useMe();
  return <PresentationView portal={portal} near={Object.fromEntries(circle.intakes.flatMap((i) => (i.position ? [[i.id, nearHome(i.position)]] : [])))} now={now} />;
}
