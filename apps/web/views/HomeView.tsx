"use client";
import Link from "next/link";
import { useEffect } from "react";
import type { ReactNode } from "react";
import { type AgentView, type Home, type KnowledgeLayer, lendingRulesOn, newId, upcomingViewings } from "@ljuset/domain";
import { Altered } from "@/components/Altered";
import { Area } from "@/components/Area";
import { Footer } from "@/components/Footer";
import { Gallery, Zoomable } from "@/components/Gallery";
import { Header } from "@/components/Header";
import { LeadForm } from "@/components/LeadForm";
import { Long } from "@/components/Long";
import { Morph } from "@/components/Morph";
import { OpeningLight } from "@/components/OpeningLight";
import { Photo } from "@/components/Photo";
import { PortalMap } from "@/components/PortalMap";
import { SaveButton } from "@/components/SaveButton";
import { fullScreen } from "@/lib/src";
import { useMe } from "@/client/me";
import { Pass } from "@/client/Pass";
import { useClientWords } from "@/client/words";
import { jump } from "@/lib/jump";
import { chooseKind } from "@/lib/lead-kind";
import { routes as base } from "@/lib/routes";
import { AskBox } from "./home/AskBox";
import { AssociationCheck, reportOf } from "./home/AssociationCheck";
import { CopyLink } from "./home/CopyLink";
import { Film } from "./home/Film";
import { NextStep, ToViewing } from "./home/NextStep";
import { PrintButton } from "./home/PrintButton";
import { SectionLinks } from "./home/SectionLinks";
import { SunPath } from "./home/SunPath";
import { Walk } from "./home/Walk";
import { BuyCalculator } from "./know/BuyCalculator";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import { useWords } from "@/lib/words";
import css from "./HomeView.module.css";

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A home that Adam has only begun to describe has no empty sections. */
const HOUSE = ["energyClass", "tenure", "buildingType", "builtYear", "bedrooms", "elevator", "outdoorNote", "parkingNote", "otherBuildings", "heating", "ventilation", "windows", "broadband", "renovations", "areaSource", "apartmentNumber"] as const;
const hasHouse = (h: Home) => HOUSE.some((k) => h[k] !== undefined);
const hasPlace = (h: Home) => !!h.position || h.areaTexts.length > 0 || h.surroundings.length > 0;

interface Props {
  home: Home;
  next?: Pick<Home, "slug" | "address" | "hero" | "heroFocus">;
  agent?: AgentView;
  syncedAt?: string;
  /** Decided once on the server, so page and browser agree on which viewings are still ahead. */
  now: string;
  /** Rates that Adam has put above the portal's own. */
  rates?: KnowledgeLayer["rates"];
}

export function HomeView({ home: h, next, agent, syncedAt, now, rates }: Props) {
  const { say, format, routes, locale } = useWords();
  const { circle, gateway } = useMe();
  // Counted without a name, for the one who sells the home.
  useEffect(() => gateway.saw?.(h.id), [gateway, h.id]);
  const { t: words } = useClientWords();
  /** The latest time this client stood in the home. */
  const visit = circle.visits.filter((v) => v.listingId === h.id && v.checkedInAt).sort((a, b) => b.checkedInAt!.localeCompare(a.checkedInAt!))[0];
  const t = say.home;
  const place = [...new Set([h.area, h.city, h.municipality])].filter(Boolean).join(", ");
  const pictures = [...h.walk.flatMap((r) => r.pictures), ...h.surroundings];
  const sections = [
    { id: "rummen", label: t.sections.rooms },
    ...(visit ? [{ id: "visningspass", label: words.pass.title }] : []),
    { id: "ekonomi", label: t.sections.money },
    ...(hasHouse(h) ? [{ id: "huset", label: t.sections.house }] : []),
    ...(h.association || h.documents.length ? [{ id: "foreningen", label: h.association ? t.sections.association : t.documents.title }] : []),
    ...(hasPlace(h) ? [{ id: "laget", label: t.sections.place }] : []),
    ...(h.locked ? [] : [{ id: "fraga", label: say.nav.ask }]),
    { id: "visning", label: t.sections.viewing },
  ];

  return (
    <Gallery pictures={pictures}>
      <main id="innehall">
        <div className={css.hero}>
          <Header here={base.home(h.slug)} over />
          <OpeningLight light={h.direction?.light} />
          <div className={css.picture} data-move={h.direction?.opening}>
            <Morph slug={h.slug}>
              <Photo picture={h.hero} sizes={fullScreen()} priority focus={h.heroFocus} />
            </Morph>
          </div>
          <Altered picture={h.hero} />
          <div className={css.title}>
            <p>{say.status[h.status]}</p>
            <h1 lang="sv">{h.address}</h1>
            <p>{place}</p>
            {visit && (
              <a href="#visningspass" className="action" onClick={(e) => jump(e, "visningspass")}>
                {words.room.pass}
              </a>
            )}
            {!h.locked && <Film home={h} />}
          </div>
        </div>
        {h.early !== undefined && (
          <p className={css.early}>
            <strong>{h.early ? t.early.title(format.date(new Date(h.early))) : t.early.own}</strong>
            {h.early && <span>{t.early.note}</span>}
          </p>
        )}

        <Facts home={h} />
        <div className={css.tools}>
          <SectionLinks sections={sections} />
          <div className={css.keep}>
            <SaveButton id={h.id} address={h.address} />
            {!process.env.NEXT_PUBLIC_PREVIEW && (
              <>
                <CopyLink />
                <PrintButton />
              </>
            )}
            <ToViewing home={h} now={now} className={css.go} />
          </div>
        </div>

        {t.translated.note && (
          <p className={css.translated}>
            {t.translated.note}{" "}
            <Link href={base.home(h.slug)} hrefLang="sv" prefetch={false} scroll={false}>
              {t.translated.link}
            </Link>
          </p>
        )}
        <section className={css.story}>
          {h.headline && <h2>{h.headline}</h2>}
          {h.description.length > 0 && (
            <Long kind="story" chars={h.description.join("").length} className={css.text}>
              {h.description.map((p, i) => (
                <p key={i} className={i === 0 ? "lead" : undefined}>
                  {p}
                </p>
              ))}
            </Long>
          )}
          {h.highlights.length > 0 && (
            <ul className={css.highlights}>
              {h.highlights.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
        </section>

        <Walk rooms={h.walk} plan={h.plan} short={!!h.locked} />
        {h.locked && <Ajar home={h} />}
        {visit && <Pass key={visit.id} visit={visit} />}
        <Money home={h} now={now} rates={rates} />
        {hasHouse(h) && <House home={h} />}
        {(h.association || h.documents.length > 0) && <Association home={h} now={now} rates={rates} />}
        {hasPlace(h) && <Place home={h} now={now} />}
        {!h.locked && <AskBox home={h} />}
        <Viewing home={h} agent={agent} now={now} />
        {next && (
          <Link href={routes.home(next.slug)} className={css.next}>
            <Morph slug={next.slug}>
              <Photo picture={next.hero} sizes="100vw" focus={next.heroFocus} alt="" />
            </Morph>
            <Altered picture={next.hero} />
            <span>
              {t.next}
              <strong lang="sv">{next.address}</strong>
            </span>
          </Link>
        )}
      </main>
      <Footer agent={agent} syncedAt={syncedAt} />
      <NextStep home={h} agent={agent} now={now} />
    </Gallery>
  );
}

/** A row that disappears when the source is silent. Nothing is filled in. */
const Row = ({ label, children }: { label: string; children?: ReactNode }) =>
  children ? (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  ) : null;

function Facts({ home: h }: { home: Home }) {
  const { say, format } = useWords();
  return (
    <dl id="fakta" className={css.facts}>
      <Row label={say.facts.price}>{h.price && format.money(h.price)}</Row>
      <Row label={say.facts.fee}>{h.monthlyFee && format.perMonth(h.monthlyFee)}</Row>
      <Row label={say.facts.area}>{h.livingArea && <Area value={h.livingArea} />}</Row>
      <Row label={say.facts.rooms}>{h.roomCount && format.decimal(h.roomCount)}</Row>
      <Row label={say.facts.floor}>{h.floor && say.facts.floorOf(h.floor, h.floors)}</Row>
      <Row label={say.facts.built}>{h.builtYear}</Row>
      <Row label={say.facts.energy}>{h.energyClass}</Row>
    </dl>
  );
}

function Money({ home: h, now, rates }: { home: Home; now: string; rates?: KnowledgeLayer["rates"] }) {
  const { say, format } = useWords();
  const t = say.home;
  const extras = h.mandatoryExtras.reduce((sum, e) => sum + e.monthly, 0);
  return (
    <section id="ekonomi" className={css.section}>
      <h2>{t.money.title}</h2>
      <dl className={css.rows}>
        <Row label={say.facts.price}>{h.price && format.money(h.price)}</Row>
        <Row label={say.facts.perArea}>{h.price && h.livingArea && format.money(h.price / h.livingArea)}</Row>
        <Row label={say.facts.fee}>
          {h.monthlyFee && (
            <>
              <strong>{format.perMonth(h.monthlyFee)}</strong>
              {h.feeIncludes && <p>{capital(h.feeIncludes)}</p>}
            </>
          )}
        </Row>
        <Row label={t.money.extras}>
          {extras > 0 && (
            <>
              {h.mandatoryExtras.map((e) => (
                <p key={e.label}>
                  {e.label}, {format.perMonth(e.monthly)}
                </p>
              ))}
              {h.monthlyFee && (
                <p>
                  {t.money.feeWithExtras}: <strong>{format.perMonth(h.monthlyFee + extras)}</strong>
                </p>
              )}
            </>
          )}
        </Row>
        <Row label={t.money.operating}>
          {h.operatingCost && (
            <>
              <strong>{format.perYear(h.operatingCost)}</strong>
              {h.household && <p>{capital(t.money.household(h.household))}.</p>}
              {h.operatingCostParts?.length ? <p>{h.operatingCostParts.map((p) => `${p.label} ${format.money(p.amount)}`).join(", ")}</p> : null}
              {h.operatingCostNote && <p>{h.operatingCostNote}</p>}
            </>
          )}
        </Row>
        <Row label={t.money.netDebt}>
          {h.netDebt && (
            <>
              <strong>{format.money(h.netDebt)}</strong>
              {h.livingArea && <p>{t.money.netDebtPerArea(format.money(h.netDebt / h.livingArea))}</p>}
              {h.netDebtNote && <p>{h.netDebtNote}</p>}
            </>
          )}
        </Row>
        <Row label={t.money.share}>{h.shareInAssociation && format.percent(h.shareInAssociation / 100, 3)}</Row>
      </dl>
      <BuyCalculator home={h} rules={lendingRulesOn(now.slice(0, 10), rates)} title={t.calculator.title} />
    </section>
  );
}

function House({ home: h }: { home: Home }) {
  const { say, format } = useWords();
  const t = say.home;
  const r = t.house.rows;
  return (
    <section id="huset" className={css.section}>
      <h2>{t.house.title}</h2>
      {h.energyClass && (
        <div className={css.energy}>
          <div className={css.scale} aria-label={t.house.energyScale(h.energyClass)} role="img">
            {["A", "B", "C", "D", "E", "F", "G"].map((c) => (
              <span key={c} data-on={c === h.energyClass}>
                {c}
              </span>
            ))}
          </div>
          <p>
            <strong>
              {t.house.energy} {h.energyClass}
            </strong>
            {h.energyUse && h.energyUseKind && <span>{t.house.energyUse[h.energyUseKind](format.number(h.energyUse))}</span>}
            {h.energyDeclaredAt && <span className="soft">{t.house.energyDate(format.date(new Date(h.energyDeclaredAt)))}</span>}
          </p>
        </div>
      )}
      <Long kind="list" chars={HOUSE.filter((k) => h[k] !== undefined).length > 7 ? Infinity : 0} rest={t.house.all}>
        <dl className={css.rows}>
          <Row label={r.tenure}>{h.tenure}</Row>
          <Row label={r.buildingType}>{h.buildingType}</Row>
          <Row label={r.builtYear}>{h.builtYear}</Row>
          <Row label={r.bedrooms}>{h.bedrooms}</Row>
          <Row label={r.elevator}>{h.elevator === undefined ? undefined : h.elevator ? t.house.yes : t.house.no}</Row>
          <Row label={r.outdoorNote}>{h.outdoorNote}</Row>
          <Row label={r.parkingNote}>{h.parkingNote}</Row>
          <Row label={r.otherBuildings}>{h.otherBuildings}</Row>
          <Row label={r.heating}>{h.heating}</Row>
          <Row label={r.ventilation}>{h.ventilation}</Row>
          <Row label={r.windows}>{h.windows}</Row>
          <Row label={r.broadband}>{h.broadband}</Row>
          <Row label={r.renovations}>{h.renovations}</Row>
          <Row label={r.areaSource}>{h.areaSource && capital(h.areaSource)}</Row>
          <Row label={r.apartmentNumber}>{h.apartmentNumber}</Row>
        </dl>
      </Long>
    </section>
  );
}

function Association({ home: h, now, rates }: { home: Home; now: string; rates?: KnowledgeLayer["rates"] }) {
  const { say, format } = useWords();
  const t = say.home;
  const a = h.association ?? {};
  const w = t.association;
  const texts = (["about", "renovations", "sharedSpaces", "parking", "feeInformation", "insurance", "broadband", "other"] as const).filter((k) => a[k]);
  return (
    <section id="foreningen" className={css.section}>
      <h2>{h.association ? (a.name ?? w.title) : t.documents.title}</h2>
      {a.taxStatus && <p className={`lead ${css.status}`}>{a.taxStatus === "genuine" ? w.genuine : w.nonGenuine}</p>}
      <dl className={css.rows}>
        <Row label={w.homes}>{a.homes}</Row>
        <Row label={w.rentals}>{a.rentals}</Row>
        <Row label={w.premises}>{a.premises}</Row>
        <Row label={w.ownsLand}>{a.ownsLand}</Row>
        <Row label={w.transferFee}>{a.transferFee && format.money(a.transferFee)}</Row>
        <Row label={w.pledgeFee}>{a.pledgeFee && format.money(a.pledgeFee)}</Row>
        <Row label={w.acceptsLegalEntity}>{a.acceptsLegalEntity}</Row>
        <Row label={w.acceptsSharedOwnership}>{a.acceptsSharedOwnership}</Row>
        <Row label={w.orgNumber}>{a.orgNumber}</Row>
        <Row label={w.website}>
          {a.website && (
            <a href={a.website} target="_blank" rel="noopener noreferrer">
              {a.website.replace(/^https?:\/\/(www\.)?|\/$/g, "")}
            </a>
          )}
        </Row>
      </dl>
      {reportOf(h) && <AssociationCheck home={h} today={now.slice(0, 10)} rates={rates} />}
      {texts.length > 0 && (
        <div className={css.folds}>
          {texts.map((k) => (
            <details key={k}>
              <summary>{w.texts[k]}</summary>
              <p>{a[k]}</p>
            </details>
          ))}
        </div>
      )}
      {h.documents.length > 0 && (
        <div className={css.documents}>
          {h.association && <h3>{t.documents.title}</h3>}
          <ul>
            {h.documents.map((d) => (
              <li key={d.id}>
                <a href={d.url} target="_blank" rel="noopener noreferrer">
                  {d.name}
                </a>
                <span className="soft">{d.changedAt ? t.documents.updated(format.date(new Date(d.changedAt))) : d.own ? "" : t.documents.opens}</span>
              </li>
            ))}
          </ul>
          {h.documents.some((d) => !d.own) && <p className="soft">{t.documents.opens}.</p>}
        </div>
      )}
    </section>
  );
}

function Place({ home: h, now }: { home: Home; now: string }) {
  const { say } = useWords();
  const t = say.home;
  return (
    <section id="laget" className={`${css.section} ${css.place}`}>
      <h2>{t.place.title}</h2>
      {h.position && <PortalMap points={[{ id: h.id, label: h.address, ...h.position }]} active={h.id} interactive className={css.map} />}
      {h.areaTexts.length > 0 && (
        <div className={css.areas}>
          {h.areaTexts.map((a) => (
            <div key={a.kind}>
              <h3>{t.place.texts[a.kind]}</h3>
              <Long kind="area" chars={a.text.length}>
                <p>{a.text}</p>
              </Long>
            </div>
          ))}
        </div>
      )}
      {h.surroundings.length > 0 && (
        <div className={css.surroundings} role="group" aria-label={t.place.surroundings}>
          {h.surroundings.map((p) => (
            <Zoomable key={p.id} picture={p} sizes="(min-width: 48rem) 33vw, 80vw" />
          ))}
        </div>
      )}
      {h.position && <SunPath position={h.position} now={now} />}
    </section>
  );
}

/** Where the short version ends. The door is not shut: it says what is inside and how to get there. */
function Ajar({ home: h }: { home: Home }) {
  const { say, routes } = useWords();
  const t = say.home.locked;
  const { pictures, plan, documents } = h.locked!;
  const kinds = [...new Set(documents)].map((k) => t.kinds[k]!);
  const inside = [pictures > 0 && t.pictures(pictures), plan && t.plan, kinds.length > 0 && t.documents(kinds.join(", ")), t.pass].filter((x): x is string => !!x);
  return (
    <section id="nyckel" className={css.ajar} data-light="night" aria-labelledby="ajar">
      <div className={css.gap} aria-hidden="true">
        <Photo picture={h.hero} sizes="(min-width: 60rem) 40vw, 100vw" focus={h.heroFocus} alt="" />
      </div>
      <div>
        <h2 id="ajar">{t.title}</h2>
        <p className="lead">{t.text}</p>
        <ul>
          {inside.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p className={css.ways}>
          <Link href={routes.key} className="action" onClick={() => chooseKind("access")}>
            {t.ask}
          </Link>
          <Link href={routes.signIn} className="quiet">
            {t.have}
          </Link>
        </p>
        {!h.own && (
          <p>
            <a href={h.sourceUrl} className="quiet" target="_blank" rel="noopener noreferrer">
              {t.whole}
            </a>
          </p>
        )}
      </div>
    </section>
  );
}

function Viewing({ home: h, agent, now }: { home: Home; agent?: AgentView; now: string }) {
  const { say, format } = useWords();
  const { person, circle, send, busy } = useMe();
  const { t: words } = useClientWords();
  const coming = (viewing: string) => circle.visits.some((x) => x.listingId === h.id && x.viewingId === viewing && !x.cancelledAt);
  const t = say.home;
  const ahead = upcomingViewings(h, new Date(now));
  const byAppointment = h.viewings.some((v) => !v.start);
  const v = t.viewing;
  return (
    <section id="visning" className={css.viewing} data-light="night">
      <div className={css.meet}>
        <h2>{v.title}</h2>
        {ahead.length > 0 ? (
          <ul className={css.times}>
            {ahead.map((x) => (
              <li key={x.id}>
                <span className="lead">{capital(v.time(format.day(new Date(x.start)), format.time(new Date(x.start)), x.end && format.time(new Date(x.end))))}</span>
                {x.note && <span className="soft">{x.note}</span>}
                {person && x.bookable ? (
                  coming(x.id) ? (
                    <strong role="status">{words.pass.coming}</strong>
                  ) : (
                    <button type="button" className="quiet" disabled={busy} onClick={() => send({ do: "sign-up", id: newId(), listingId: h.id, viewingId: x.id, start: x.start })}>
                      {words.pass.come}
                    </button>
                  )
                ) : x.bookingUrl && (
                  <a href={x.bookingUrl} className="quiet" target="_blank" rel="noopener noreferrer">
                    {v.book}
                  </a>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="lead">{byAppointment ? v.byAppointment : v.none}</p>
        )}
        {h.status === "bidding" && (
          <div className={css.bidding}>
            <h3>{v.bidding.title}</h3>
            <p>{v.bidding.text}</p>
            {!h.own && (
              <a href={h.sourceUrl} className="quiet" target="_blank" rel="noopener noreferrer">
                {v.bidding.link}
              </a>
            )}
          </div>
        )}
        {agent && (
          <div className={css.agent}>
            {agent.portrait && <Photo picture={agent.portrait} sizes="7rem" alt="" />}
            <address>
              <strong>{agent.name}</strong>
              {agent.phone && <a href={`tel:${agent.phone.replace(/[^\d+]/g, "")}`}>{agent.phone}</a>}
              {agent.email && <a href={`mailto:${agent.email}?subject=${encodeURIComponent(h.address)}`}>{agent.email}</a>}
            </address>
          </div>
        )}
        {!h.own && (
          <a href={h.sourceUrl} className="quiet" target="_blank" rel="noopener noreferrer">
            {t.original}
          </a>
        )}
      </div>
      <LeadForm kinds={["viewing", "question"]} listingId={h.id} />
    </section>
  );
}
