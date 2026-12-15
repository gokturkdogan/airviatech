import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { Reveal } from "@/components/motion/Reveal";
import { SplitHeading } from "@/components/motion/SplitHeading";
import { Eyebrow } from "@/components/sections/SectionHeading";
import { StatsBand } from "@/components/sections/StatsBand";
import { EcosystemMap } from "@/components/suppliers/EcosystemMap";
import { SupplierShowcase } from "@/components/suppliers/SupplierShowcase";
import { SuppliersHero } from "@/components/suppliers/SuppliersHero";
import { Rich } from "@/components/ui/Rich";
import { getContent, getSite } from "@/lib/content";
import { hasLocale } from "@/lib/i18n";
import { crumbs, resolveLocale } from "@/lib/page";
import { pageMetadata } from "@/lib/seo";

const COLORS: Record<string, string> = {
  gds: "#67bad5",
  ndc: "#ff5a5f",
  xml: "#c9a6d9",
  ota: "#f2b880",
  charter: "#7fd1b9",
};

/** Supplier spellings that differ from the shared logo list. */
const ALIASES: Record<string, string> = {
  thy: "turkishairlines",
  singapore: "singaporeairlines",
  flybagdat: "flybaghdad",
  travelportgalileo: "travelport",
};
const key = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Each supplier's logo, or null when there is none: the supplier logos first,
 * then the shared airline and GDS lists (all 320px tall, white on transparent).
 */
function logoFinder() {
  const site = getSite();
  const map = new Map<string, { src: string; width: number }>([
    ...[...site.airlines, ...site.gds].map((l) => [key(l.name), { src: l.logo, width: 520 }] as const),
    ...site.supplierLogos.map((l) => [key(l.name), { src: l.logo, width: l.width }] as const),
  ]);
  return (name: string) => {
    const k = key(name);
    return map.get(ALIASES[k] ?? k) ?? null;
  };
}

export async function generateMetadata({ params }: PageProps<"/[locale]/suppliers">) {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  return pageMetadata(locale, "/suppliers", getContent(locale, "suppliers").meta);
}

export default async function SuppliersPage({ params }: PageProps<"/[locale]/suppliers">) {
  const locale = await resolveLocale(params);
  const t = getContent(locale, "suppliers");
  const logoOf = logoFinder();
  const categories = t.categories.map((c) => ({ ...c, color: COLORS[c.id], logos: c.items.map(logoOf) }));

  return (
    <>
      <SuppliersHero
        title={t.hero.title}
        subtitle={t.hero.subtitle}
        slogan={t.hero.slogan}
        crumbs={crumbs(locale, { label: t.hero.label })}
        categories={categories}
      />

      {/* Intro, photo and figures, as on the live page */}
      <section className="tone-light panel-light section-y">
        <div className="container-x">
          <div className="grid items-center gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-12">
            <Reveal>
              <p className="whitespace-pre-line font-display text-xl font-medium leading-[1.45] tracking-[-0.015em] text-white/80 sm:text-[1.6rem]">
                <Rich text={t.hero.text} />
              </p>
            </Reveal>
            <ParallaxImage src={t.hero.image} alt="" className="aspect-[3/2] w-full" strength={6} />
          </div>
          <StatsBand locale={locale} items={t.stats} className="mt-10" />
        </div>
      </section>

      {/* Ecosystem map */}
      <section className="relative overflow-x-clip section-y">
        <div className="pointer-events-none absolute left-1/2 top-24 -z-10 h-[620px] w-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgb(103_186_213/0.12),transparent_65%)]" />
        <div className="container-x">
          <Eyebrow>{t.network.eyebrow}</Eyebrow>
          <SplitHeading className="display-md mt-5 max-w-4xl">{t.network.title}</SplitHeading>
          <div className="mt-8 lg:mt-10">
            <EcosystemMap src={t.network.map} alt={`${t.network.eyebrow} ${t.network.title}`} width={1897} height={1250} />
          </div>
        </div>
      </section>

      {/* Every supplier by category, in alternating light and dark bands */}
      <SupplierShowcase categories={categories} />
    </>
  );
}
