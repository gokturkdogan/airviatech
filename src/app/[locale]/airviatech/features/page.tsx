import { Ancillaries } from "@/components/features/Ancillaries";
import { FareBoard } from "@/components/features/FareBoard";
import { FeatureDeck } from "@/components/features/FeatureDeck";
import { FeaturesHero } from "@/components/features/FeaturesHero";
import { FlightPath } from "@/components/motion/FlightPath";
import { Reveal } from "@/components/motion/Reveal";
import { SplitHeading } from "@/components/motion/SplitHeading";
import { ContactCTA } from "@/components/sections/ContactCTA";
import { Eyebrow } from "@/components/sections/SectionHeading";
import { FeaturesHub } from "@/components/three/scenes";
import { Rich } from "@/components/ui/Rich";
import { getContent, getSite } from "@/lib/content";
import { cityName, hasLocale } from "@/lib/i18n";
import { crumbs, navLabel, resolveLocale } from "@/lib/page";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/airviatech/features">) {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  return pageMetadata(locale, "/airviatech/features", getContent(locale, "features").meta);
}

export default async function FeaturesPage({ params }: PageProps<"/[locale]/airviatech/features">) {
  const locale = await resolveLocale(params);
  const t = getContent(locale, "features");
  const site = getSite();
  const hub = { code: site.globe.hub.code, city: cityName(site.globe.hub.name, locale) };

  return (
    <>
      <FeaturesHero
        title={t.hero.title}
        slogan={t.hero.slogan}
        crumbs={crumbs(locale, { label: navLabel(locale, "/airviatech"), href: "/airviatech" }, { label: t.hero.label })}
      />

      {/* Intro + advanced features, each staged by the card deck */}
      <section className="tone-light panel-light section-y">
        <div className="container-x">
          <Reveal className="max-w-5xl">
            <p className="font-display text-2xl font-medium leading-[1.45] tracking-[-0.015em] text-white/80 sm:text-[2rem]">
              <Rich text={t.hero.text} />
            </p>
          </Reveal>
          <FeatureDeck eyebrow={t.advanced.eyebrow} title={t.advanced.title} items={t.advanced.items} />
        </div>
      </section>

      <FareBoard title={t.fareTypes.title} intro={t.fareTypes.intro} items={t.fareTypes.items} />

      {/* Value-added services: hover or pick one to stage it in the cabin */}
      <section className="tone-light panel-light section-y">
        <Ancillaries title={t.ancillaries.title} intro={t.ancillaries.intro} items={t.ancillaries.items} />
      </section>

      {/* Agency tools around one IATA account */}
      <section className="relative overflow-hidden py-24 sm:py-32">
        <div className="pointer-events-none absolute right-[-20%] top-0 -z-10 h-[680px] w-[680px] rounded-full bg-[radial-gradient(circle,rgb(103_186_213/0.14),transparent_65%)]" />
        <div className="container-x grid items-center gap-10 lg:grid-cols-[1fr_1.05fr] lg:gap-16">
          <div className="relative mx-auto aspect-square w-full max-w-[540px] max-lg:max-w-[400px] lg:order-2">
            <FeaturesHub className="absolute inset-0" />
          </div>
          <div>
            <SplitHeading as="h3" className="display-md max-w-2xl">
              {t.agencyTools.title}
            </SplitHeading>
            <Reveal stagger={110} as="ol" className="mt-12 divide-y divide-white/8 border-y border-white/8">
              {t.agencyTools.items.map((it) => (
                <li key={it} className="flex gap-5 py-6 sm:gap-6">
                  <span aria-hidden="true" className="mt-3 size-1.5 shrink-0 rounded-full bg-coral" />
                  <p className="text-lg leading-relaxed text-fog/80">
                    <Rich text={it} />
                  </p>
                </li>
              ))}
            </Reveal>
          </div>
        </div>
      </section>

      {/* Revenue */}
      <section className="tone-light panel-light section-y">
        <div className="container-x">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
            <div>
              <Eyebrow>{t.revenue.eyebrow}</Eyebrow>
              <SplitHeading className="display-md mt-6">{t.revenue.title}</SplitHeading>
            </div>
            <Reveal>
              <p className="font-display text-xl leading-relaxed text-fog/85 sm:text-2xl">
                <Rich text={t.revenue.text} />
              </p>
            </Reveal>
          </div>
          <FlightPath shape="wave" className="mt-16 text-white" from={hub} to={{ code: "JFK", city: cityName("New York", locale) }} />
        </div>
      </section>

      <ContactCTA locale={locale} title={t.closing.title} text={<Rich text={t.closing.text} />} />
    </>
  );
}
