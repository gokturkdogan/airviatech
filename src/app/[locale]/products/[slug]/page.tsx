import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/sections/PageSkeleton";
import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { Reveal } from "@/components/motion/Reveal";
import { SplitHeading } from "@/components/motion/SplitHeading";
import { CodeWindow } from "@/components/products/CodeWindow";
import { ContactCTA } from "@/components/sections/ContactCTA";
import { ProductScene } from "@/components/three/scenes";
import { PageHero } from "@/components/sections/PageHero";
import { Eyebrow } from "@/components/sections/SectionHeading";
import { Figure } from "@/components/ui/Figure";
import { Icon, type IconName } from "@/components/ui/Icon";
import { plain, Rich } from "@/components/ui/Rich";
import { getContent, getProduct, getProducts, type Product } from "@/lib/content";
import { defaultLocale, hasLocale, localePath, type Locale } from "@/lib/i18n";
import { crumbs, navLabel } from "@/lib/page";
import { pageMetadata } from "@/lib/seo";

export function generateStaticParams() {
  return getProducts(defaultLocale).map((p) => ({ slug: p.slug }));
}

async function load(params: Promise<{ locale: string; slug: string }>) {
  const { locale, slug } = await params;
  if (!hasLocale(locale)) notFound();
  const product = getProduct(locale, slug);
  if (!product) notFound();
  return { locale, product };
}

export async function generateMetadata({ params }: PageProps<"/[locale]/products/[slug]">) {
  const { locale, slug } = await params;
  if (!hasLocale(locale)) return {};
  const p = getProduct(locale, slug);
  if (!p) return {};
  return pageMetadata(locale, `/products/${slug}`, {
    title: p.name,
    description: `${p.headline}. ${plain(p.intro[0])}`,
    image: p.image,
  });
}

type Section = Product["sections"][number];

/** `light` puts the section on a light panel, so dark and light bands alternate down the page. */
function SectionBlock({ section, light = false }: { section: Section; light?: boolean }) {
  return (
    <section className={light ? "tone-light panel-light py-20 sm:py-24" : "py-16 sm:py-20"}>
      <div className="container-x grid gap-10 lg:grid-cols-[0.85fr_1.6fr]">
        <div className="lg:sticky lg:top-[calc(var(--header-h)+3rem)] lg:self-start">
          {"eyebrow" in section && section.eyebrow && <Eyebrow className="mb-5">{section.eyebrow}</Eyebrow>}
          <SplitHeading className="display-md !text-3xl sm:!text-[2.6rem]">{section.title}</SplitHeading>
          {"intro" in section && section.intro && (
            <Reveal>
              <p className="mt-5 text-lg leading-relaxed text-fog/70">
                <Rich text={section.intro} />
              </p>
            </Reveal>
          )}
        </div>

        {section.layout === "grid" && (
          <Reveal stagger={80} className="grid gap-4 sm:grid-cols-2">
            {section.items.map((it, i) => (
              <div key={i} className="spotlight surface rounded-3xl p-7">
                {"title" in it && it.title && <h3 className="font-display text-xl font-semibold text-white">{it.title}</h3>}
                {"text" in it && (
                  <p className="mt-2.5 leading-relaxed text-fog/70">
                    <Rich text={it.text} />
                  </p>
                )}
              </div>
            ))}
          </Reveal>
        )}

        {/* titled groups of points, one card each; an odd last card takes the full row */}
        {section.layout === "groups" && (
          <Reveal stagger={90} className="grid gap-4 sm:grid-cols-2">
            {section.items.map((it, i) => (
              <div
                key={i}
                className={`spotlight surface rounded-3xl p-7 ${
                  i === section.items.length - 1 && section.items.length % 2 === 1 ? "sm:col-span-2" : ""
                }`}
              >
                <div className="flex items-center gap-4">
                  {"icon" in it && it.icon && (
                    <span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-white/10 bg-gradient-to-br from-sky/20 to-coral/15 text-sky-soft">
                      <Icon name={it.icon as IconName} className="size-5" />
                    </span>
                  )}
                  {"title" in it && it.title && <h3 className="font-display text-xl font-semibold leading-snug text-white">{it.title}</h3>}
                </div>
                {"points" in it && it.points && (
                  <ul className="mt-6 space-y-3.5">
                    {it.points.map((point) => (
                      <li key={point} className="flex gap-3 leading-relaxed text-fog/70">
                        <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-coral" />
                        <span>
                          <Rich text={point} />
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </Reveal>
        )}

        {section.layout === "list" && (
          <Reveal stagger={70} as="ul" className="divide-y divide-white/8 border-y border-white/8">
            {section.items.map((it, i) => (
              <li key={i} className="flex items-start gap-5 py-5 text-lg text-white/90">
                <span className="mt-1 grid size-7 shrink-0 place-items-center rounded-full bg-sky/12 text-sky">
                  <Icon name="check" className="size-4" />
                </span>
                {"text" in it && <Rich text={it.text} />}
              </li>
            ))}
          </Reveal>
        )}

        {section.layout === "steps" && (
          <Reveal stagger={110} as="ol" className="relative grid gap-4 sm:grid-cols-2">
            {section.items.map((it, i) => (
              <li key={i} className="spotlight surface relative overflow-hidden rounded-3xl p-7">
                {"title" in it && it.title && <h3 className="font-display text-xl font-semibold text-white">{it.title}</h3>}
                {"text" in it && <p className="mt-2.5 leading-relaxed text-fog/70">{it.text}</p>}
              </li>
            ))}
          </Reveal>
        )}
      </div>
    </section>
  );
}

function OtherProducts({ locale, current, light = false }: { locale: Locale; current: string; light?: boolean }) {
  const ui = getContent(locale, "common").ui;
  const all = getProducts(locale);
  const idx = all.findIndex((p) => p.slug === current);
  const next = all[(idx + 1) % all.length];
  const others = all.filter((p) => p.slug !== current && p.slug !== next.slug);

  return (
    <section className={light ? "tone-light panel-light py-16 sm:py-20" : "pb-8 pt-16"}>
      <div className="container-x">
        <Link
          href={localePath(locale, `/products/${next.slug}`)}
          className="spotlight group relative grid overflow-hidden rounded-[2rem] border border-white/8 bg-ink-900 lg:grid-cols-[1.3fr_1fr]"
        >
          <div className="p-8 sm:p-14">
            <p className="eyebrow">{ui.nextProduct}</p>
            <h2 className="display-lg mt-5 transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:translate-x-3">{next.name}</h2>
            <p className="mt-4 text-lg text-fog/70">{next.tagline}</p>
            <span className="mt-10 inline-grid size-14 place-items-center rounded-full border border-white/15 text-white transition-all duration-500 group-hover:rotate-45 group-hover:border-coral group-hover:bg-coral">
              <Icon name="arrowUpRight" className="size-6" />
            </span>
          </div>
          <div className="grid place-items-center border-t border-white/8 bg-ink-850 p-8 lg:border-l lg:border-t-0">
            <div className="w-full max-w-xs">
              <Figure name={next.figure} play intensity={0.7} />
            </div>
          </div>
        </Link>

        <div className="mt-10 flex items-center justify-between">
          <p className="eyebrow">{ui.otherProducts}</p>
          <Link href={localePath(locale, "/products")} className="text-sm font-semibold text-white hover:text-sky-soft">
            {ui.backToProducts} →
          </Link>
        </div>
        <ul className="no-scrollbar mt-5 flex snap-x gap-3 overflow-x-auto pb-2">
          {others.map((p) => (
            <li key={p.slug} className="snap-start">
              <Link
                href={localePath(locale, `/products/${p.slug}`)}
                className="spotlight surface flex w-64 items-center gap-4 rounded-2xl p-3 pr-5 transition-colors hover:border-white/15"
              >
                <span className="w-16 shrink-0 overflow-hidden rounded-xl bg-ink-850">
                  <Figure name={p.figure} intensity={0.5} />
                </span>
                <span>
                  <span className="block font-display text-[0.95rem] font-semibold leading-tight text-white">{p.name}</span>
                  <span className="mt-1 block text-xs text-mist">{p.category}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

async function ProductPageContent({ params }: PageProps<"/[locale]/products/[slug]">) {
  const { locale, product: p } = await load(params);

  return (
    <>
      <PageHero
        eyebrow={p.category}
        title={p.name}
        text={p.headline}
        crumbs={crumbs(locale, { label: navLabel(locale, "/products"), href: "/products" }, { label: p.name })}
        jet={false}
        compact
        aside={
          // no frame: the scene floats in the hero sky over a soft glow
          <div className="relative">
            <div className="pointer-events-none absolute inset-[12%] rounded-full bg-[radial-gradient(circle,rgb(103_186_213/0.22),transparent_70%)] blur-2xl" />
            {/* absolute, so the canvas can bleed past the column without feeding back into the grid width */}
            <div className="relative aspect-[5/4] w-full">
              <ProductScene slug={p.slug} className="absolute -inset-[9%]" />
            </div>
            <p className="relative mt-2 text-center font-mono text-[0.68rem] uppercase tracking-[0.24em] text-fog/60">{p.tagline}</p>
          </div>
        }
      />

      {/* Intro */}
      <section className="tone-light panel-light section-y">
        <div className="container-x">
        <div className="grid gap-12 lg:grid-cols-2 lg:items-center">
          <div>
            <SplitHeading className="display-md">{p.subheadline}</SplitHeading>
            <Reveal stagger={100} className="mt-8 space-y-5 text-lg leading-relaxed text-fog/75">
              {p.intro.map((para) => (
                <p key={para}>
                  <Rich text={para} />
                </p>
              ))}
            </Reveal>
          </div>
          {"code" in p && p.code ? (
            <Reveal>
              <CodeWindow title={p.code.title} lines={p.code.lines} />
            </Reveal>
          ) : (
            <ParallaxImage src={p.image} alt={p.name} className="aspect-[5/4] w-full" priority />
          )}
        </div>
        </div>
      </section>

      {/* the intro is light, so the sections start dark and alternate */}
      {p.sections.map((s, i) => (
        <SectionBlock key={s.title} section={s} light={i % 2 === 1} />
      ))}

      <OtherProducts locale={locale} current={p.slug} light={p.sections.length % 2 === 1} />
      <ContactCTA
        locale={locale}
        title={p.closing.title}
        text={<Rich text={p.closing.text} />}
        primary={"primary" in p.closing ? p.closing.primary : undefined}
        secondary={"secondary" in p.closing ? p.closing.secondary : undefined}
        light={p.sections.length % 2 === 0}
      />
    </>
  );
}

// The slug is URL data: keep it behind Suspense so client navigations can show
// the shell instantly (each slug is still fully prerendered for direct visits).
export default function ProductPage(props: PageProps<"/[locale]/products/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProductPageContent {...props} />
    </Suspense>
  );
}
