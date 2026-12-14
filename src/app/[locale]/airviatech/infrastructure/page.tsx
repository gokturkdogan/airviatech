import { InfraHero } from "@/components/infrastructure/InfraHero";
import { InfraTech } from "@/components/infrastructure/InfraTech";
import { Counter } from "@/components/motion/Counter";
import { Reveal } from "@/components/motion/Reveal";
import { SplitHeading } from "@/components/motion/SplitHeading";
import { ContactCTA } from "@/components/sections/ContactCTA";
import { InfraStream } from "@/components/three/scenes";
import { Rich } from "@/components/ui/Rich";
import { getContent, getSite, type StatKey } from "@/lib/content";
import { hasLocale, localeMeta } from "@/lib/i18n";
import { crumbs, navLabel, resolveLocale } from "@/lib/page";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/airviatech/infrastructure">) {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  return pageMetadata(locale, "/airviatech/infrastructure", getContent(locale, "infrastructure").meta);
}

export default async function InfrastructurePage({ params }: PageProps<"/[locale]/airviatech/infrastructure">) {
  const locale = await resolveLocale(params);
  const t = getContent(locale, "infrastructure");
  const site = getSite();

  return (
    <>
      <InfraHero
        title={t.hero.title}
        slogan={t.hero.slogan}
        crumbs={crumbs(locale, { label: navLabel(locale, "/airviatech"), href: "/airviatech" }, { label: t.hero.label })}
      />

      {/* Intro + the three pillars under a stream of queries */}
      <section className="tone-light panel-light section-y">
        <div className="container-x">
          <Reveal className="max-w-5xl">
            <p className="font-display text-2xl font-medium leading-[1.45] tracking-[-0.015em] text-white/80 sm:text-[2rem]">
              <Rich text={t.hero.text} />
            </p>
          </Reveal>

          <SplitHeading className="display-md mt-24 max-w-3xl sm:mt-32">{t.pillars.title}</SplitHeading>

          {/* Istanbul's routes on a holographic map, over the three pillars */}
          <div className="relative mt-12 h-56 overflow-hidden rounded-[2rem] bg-[radial-gradient(ellipse_at_50%_50%,#2a3470_0%,#1b2044_60%,#12152c_100%)] shadow-[0_40px_90px_-50px_rgb(27_32_68/0.8)] sm:h-72">
            <InfraStream className="absolute inset-0" />
          </div>

          <Reveal stagger={110} className="mt-4 grid gap-4 lg:grid-cols-3">
            {t.pillars.items.map((p) => {
              const stat = p.stat ? (site.stats[p.stat as StatKey] as { value: number; suffix: string }) : null;
              return (
                <div key={p.title} className="spotlight surface flex flex-col gap-8 rounded-3xl p-8">
                  <div className="flex items-baseline justify-between gap-4">
                    {stat ? (
                      <Counter
                        value={stat.value}
                        suffix={stat.suffix.endsWith("+") ? stat.suffix : `${stat.suffix}+`}
                        locale={localeMeta[locale].tag}
                        className="font-display text-5xl font-bold tracking-[-0.05em] text-white sm:text-6xl"
                      />
                    ) : (
                      <p className="font-display text-4xl font-bold leading-[1.1] tracking-[-0.05em] text-white sm:text-5xl">
                        IATA<span className="text-white/30"> / </span>Non-IATA
                      </p>
                    )}
                    <span className="relative flex size-2.5 shrink-0">
                      <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/60" />
                      <span className="relative size-2.5 rounded-full bg-emerald-400" />
                    </span>
                  </div>
                  <div>
                    <h3 className="font-display text-2xl font-semibold text-white">{p.title}</h3>
                    <p className="mt-3 leading-relaxed text-fog/75">
                      <Rich text={p.text} />
                    </p>
                  </div>
                </div>
              );
            })}
          </Reveal>

          <Reveal className="mx-auto mt-16 max-w-4xl text-center">
            <h4 className="text-gradient font-serif text-[clamp(1.8rem,4vw,3.2rem)] italic leading-[1.12] tracking-[-0.01em]">
              {t.pillars.tagline}
            </h4>
          </Reveal>
        </div>
      </section>

      {/* Technology: a live data centre answers each advantage */}
      {/* overflow-x-clip, not hidden: a hidden overflow would stop the data centre from sticking */}
      <section className="relative overflow-x-clip py-24 sm:py-32">
        <div className="pointer-events-none absolute left-[-20%] top-20 -z-10 h-[680px] w-[680px] rounded-full bg-[radial-gradient(circle,rgb(103_186_213/0.12),transparent_65%)]" />
        <InfraTech
          eyebrow={t.technology.eyebrow}
          title={t.technology.title}
          text={t.technology.text}
          lead={t.technology.lead}
          items={t.technology.items}
        />
      </section>

      <ContactCTA locale={locale} title={t.closing.title} />
    </>
  );
}
