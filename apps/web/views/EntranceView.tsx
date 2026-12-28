import { Footer } from "@/components/Footer";
import { type Portal, summarize } from "@ljuset/domain";
import { AgentScene } from "./entrance/AgentScene";
import { KeyScene } from "./entrance/KeyScene";
import { Opening } from "./entrance/Opening";
import { Place } from "./entrance/Place";
import { Rooms } from "./entrance/Rooms";
import { Threshold } from "./entrance/Threshold";
import { routes } from "@/lib/routes";
import { HomesView } from "./HomesView";

export function EntranceView({ portal }: { portal: Portal }) {
  const { entrance, agent, syncedAt } = portal;
  if (!entrance) return <HomesView portal={portal} here={routes.start} />;
  return (
    <>
      <main id="innehall">
        <Opening lights={entrance.lights} />
        <Threshold threshold={entrance.threshold} />
        <Rooms rooms={entrance.rooms} home={entrance.threshold.home} />
        <Place homes={portal.homes.map(summarize)} />
        {agent && <AgentScene agent={agent} />}
        <KeyScene />
      </main>
      <Footer agent={agent} syncedAt={syncedAt} />
    </>
  );
}
