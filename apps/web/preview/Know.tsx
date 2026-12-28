import { lendingRulesOn, saleRulesOn, type Cards, type KnowledgeLayer } from "@ljuset/domain";
import { AREA_FACTS, COUNTRY, isCompulsory, knownPlaces, PLACE_SOURCE, SCHOOL_SOURCE } from "@ljuset/domain/areas";
import { AREA_IDS, type AreaId } from "@/lib/areas";
import { AreasView, type AreaFigures } from "@/views/AreasView";
import { AreaView } from "@/views/AreaView";
import { AskView } from "@/views/ask/AskView";
import { CalculatorsView } from "@/views/CalculatorsView";
import { SavedView } from "@/views/SavedView";

const today = () => new Date().toISOString().slice(0, 10);
/** The pages that lean on what the portal knows. They bring much with them, so they are fetched when they are opened. */
export default function Know({ page, portal, guide, locale }: { page: string; portal: Cards; guide?: KnowledgeLayer; locale: "sv" | "en" }) {
  if (page === "fraga") return <AskView portal={portal} />;
  if (page === "kalkyler") return <CalculatorsView portal={portal} lending={lendingRulesOn(today(), guide?.rates)} sale={saleRulesOn(today(), guide?.rates)} />;
  if (page === "sparade") return <SavedView portal={portal} rules={lendingRulesOn(today(), guide?.rates)} known={knownPlaces()} />;
  if (page === "omraden") return <AreasView portal={portal} figures={Object.fromEntries(AREA_IDS.map((id) => [id, AREA_FACTS[id].metrics])) as AreaFigures} />;
  const id = page as AreaId;
  const facts = AREA_FACTS[id];
  return <AreaView key={id} portal={portal} page={{ id, facts: { ...facts, schools: facts.schools.filter(isCompulsory) }, country: COUNTRY, schoolSource: SCHOOL_SOURCE, placeSource: PLACE_SOURCE, words: guide?.areas[id]?.[locale] }} />;
}
