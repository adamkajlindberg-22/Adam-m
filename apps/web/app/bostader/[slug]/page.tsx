import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPortal } from "@/lib/data";
import { HomeView } from "@/views/HomeView";

/** Viewings pass while nobody publishes anything, so the page is rebuilt every five minutes. */
export const revalidate = 300;

interface Props {
  params: Promise<{ slug: string }>;
}

export const generateStaticParams = () => getPortal().homes.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const home = getPortal().homes.find((h) => h.slug === slug);
  return home ? { title: home.address, description: home.headline } : {};
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const { homes, agent, syncedAt } = getPortal();
  const i = homes.findIndex((h) => h.slug === slug);
  const home = homes[i];
  if (!home) notFound();
  return <HomeView home={home} next={homes.length > 1 ? homes[(i + 1) % homes.length] : undefined} agent={agent} syncedAt={syncedAt} now={new Date().toISOString()} />;
}
