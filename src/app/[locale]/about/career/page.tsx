import { CareerHero } from "@/components/career/CareerHero";
import { CareerJet } from "@/components/career/CareerJet";
import { CareerOpenings } from "@/components/career/CareerOpenings";
import { FlightPath } from "@/components/motion/FlightPath";
import { Reveal } from "@/components/motion/Reveal";
import { ScrollText } from "@/components/motion/ScrollText";
import { ContactCTA } from "@/components/sections/ContactCTA";
import { getContent, getSite } from "@/lib/content";
import { cityName, hasLocale } from "@/lib/i18n";
import { crumbs, navLabel, resolveLocale } from "@/lib/page";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/about/career">) {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  return pageMetadata(locale, "/about/career", getContent(locale, "career").meta);
}

/** Line breaks in the copy are kept as the live site sets them. */
const lines = (text: string) => text.split("\n");

export default async function CareerPage({ params }: PageProps<"/[locale]/about/career">) {
  const locale = await resolveLocale(params);
  const t = getContent(locale, "career");
  const site = getSite();
  const [lead, body, closing] = t.intro.paragraphs;
  const [statement, ...rest] = lines(closing);

  return (
    <>
      <CareerHero
        title={t.hero.title}
        slogan={t.hero.slogan}
        crumbs={crumbs(locale, { label: navLabel(locale, "/about"), href: "/about" }, { label: t.hero.label })}
      />

      <section className="tone-light panel-light section-y">
        <div className="container-x">
          <div className="grid gap-4 lg:grid-cols-[0.8fr_2fr] lg:gap-12">
            {/* the hero's jet glides in from the panel edge and keeps pace with the copy */}
            <div className="relative -mx-[clamp(1.25rem,4vw,3rem)] -mt-6 h-56 sm:h-72 lg:mx-0 lg:mt-0 lg:h-auto">
              <div className="h-full lg:sticky lg:top-[calc(var(--header-h)+2rem)] lg:h-[380px]">
                <CareerJet className="absolute inset-0 lg:-left-[clamp(1.25rem,4vw,3rem)] lg:-right-12" />
              </div>
            </div>
            <div>
              <div className="space-y-4">
                {lines(lead).map((line) => (
                  <ScrollText
                    key={line}
                    text={line}
                    className="font-display text-2xl font-medium leading-[1.45] tracking-[-0.015em] text-white sm:text-[2rem]"
                  />
                ))}
              </div>
              <Reveal className="mt-14 max-w-3xl space-y-4 text-lg leading-relaxed text-fog/80 sm:text-xl">
                {lines(body).map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </Reveal>
            </div>
          </div>

          <FlightPath
            shape="up"
            className="mt-20 text-white"
            from={{ code: site.globe.hub.code, city: cityName(site.globe.hub.name, locale) }}
            to={{ code: "DXB", city: cityName("Dubai", locale) }}
          />

          <Reveal className="mx-auto mt-16 max-w-4xl text-center">
            <p className="text-gradient font-serif text-[clamp(2.2rem,5.4vw,4.6rem)] italic leading-[1.08] tracking-[-0.01em]">
              {statement}
            </p>
            {rest.map((line) => (
              <p key={line} className="mx-auto mt-7 max-w-2xl text-lg leading-relaxed text-fog/80 sm:text-xl">
                {line}
              </p>
            ))}
          </Reveal>
        </div>
      </section>

      <CareerOpenings
        title={t.openings.title}
        text={t.openings.text}
        items={t.openings.items}
        cta={t.openings.cta}
        href={`mailto:${site.contact.careersEmail}`}
      />

      <ContactCTA locale={locale} />
    </>
  );
}
