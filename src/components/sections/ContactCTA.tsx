import { ButtonLink } from "@/components/ui/Button";
import Image from "next/image";
import type { ReactNode } from "react";
import { Reveal } from "@/components/motion/Reveal";
import { SplitHeading } from "@/components/motion/SplitHeading";
import { getContent } from "@/lib/content";
import { localePath, type Locale } from "@/lib/i18n";
import { Eyebrow } from "./SectionHeading";

export function ContactCTA({
  locale,
  title,
  text,
  primary,
  secondary,
  light = false,
}: {
  locale: Locale;
  title?: string;
  text?: ReactNode;
  /** label of the contact button, when a page words it differently */
  primary?: string;
  /** replaces the default "products" button */
  secondary?: { label: string; href: string };
  /** sets the (still dark) card on a light panel, to break up a run of dark sections */
  light?: boolean;
}) {
  const { cta } = getContent(locale, "common");
  return (
    <section className={light ? "tone-light panel-light section-y" : "section-y"}>
      <div className="container-x">
        <div
          className={`relative overflow-hidden rounded-[2rem] border border-white/8 bg-ink-900 px-6 py-20 sm:px-14 lg:py-28 ${light ? "tone-dark" : ""}`}
        >
          <div className="pointer-events-none absolute inset-0">
            <Image src="/images/photos/jumbo-sky.jpg" alt="" fill sizes="(min-width: 1360px) 1360px, 100vw" className="animate-kenburns object-cover object-[60%_40%]" />
            <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(20_24_52/0.96)_0%,rgb(20_24_52/0.82)_45%,rgb(20_24_52/0.25)_100%)]" />
          </div>
          <div className="relative max-w-3xl">
            <Eyebrow>{cta.eyebrow}</Eyebrow>
            <SplitHeading className="display-lg mt-6">{title ?? cta.title}</SplitHeading>
            <Reveal delay={200}>
              <p className="mt-6 max-w-xl text-lg text-fog/75">{text ?? cta.text}</p>
              <div className="mt-10 flex flex-wrap gap-3">
                <ButtonLink href={localePath(locale, "/contact")}>{primary ?? cta.primary}</ButtonLink>
                <ButtonLink href={localePath(locale, secondary?.href ?? "/products")} variant="ghost">
                  {secondary?.label ?? cta.secondary}
                </ButtonLink>
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
