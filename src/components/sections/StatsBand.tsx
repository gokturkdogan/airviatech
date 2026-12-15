import { Counter } from "@/components/motion/Counter";
import { Reveal } from "@/components/motion/Reveal";
import { getContent, getSite, type StatKey } from "@/lib/content";
import { localeMeta, type Locale } from "@/lib/i18n";

/** A page-specific figure with its own copy (e.g. kept verbatim from the live page). */
export type StatItem = { value: number; suffix: string; unit: string; label: string; decimals?: number };

export function StatsBand({ locale, keys = [], items, className = "" }: { locale: Locale; keys?: string[]; items?: StatItem[]; className?: string }) {
  const site = getSite();
  const labels = getContent(locale, "common").stats;
  const units = labels.units as Record<string, string>;
  const rows: (StatItem & { key: string })[] =
    items?.map((s) => ({ ...s, key: s.label })) ??
    keys.flatMap((key) => {
      const stat = site.stats[key as StatKey] as Omit<StatItem, "label"> | undefined;
      return stat ? [{ ...stat, key, unit: stat.unit && units[stat.unit], label: labels[key as keyof typeof labels] as string }] : [];
    });

  return (
    <Reveal stagger={120} className={`grid divide-y divide-white/8 border-y border-white/8 sm:grid-cols-3 sm:divide-x sm:divide-y-0 ${className}`}>
      {rows.map(({ key, ...stat }) => {
        return (
          <div key={key} className="group relative px-2 py-10 sm:px-8 sm:py-12">
            <div className="flex items-baseline gap-2">
              <Counter
                value={stat.value}
                decimals={stat.decimals ?? 0}
                suffix={stat.suffix}
                locale={localeMeta[locale].tag}
                className="font-display text-6xl font-bold tracking-[-0.05em] text-white lg:text-7xl"
              />
              {stat.unit && <span className="font-display text-2xl font-semibold text-mist">{stat.unit}</span>}
            </div>
            <p className="mt-3 text-fog/65">{stat.label}</p>
            <span className="absolute inset-x-8 bottom-0 h-px origin-left scale-x-0 bg-gradient-to-r from-sky to-coral transition-transform duration-700 group-hover:scale-x-100" />
          </div>
        );
      })}
    </Reveal>
  );
}
