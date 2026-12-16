"use client";

import { animate, stagger } from "animejs";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { NavChild, NavItem } from "@/lib/content";
import { LOCALE_COOKIE, localeMeta, localePath, locales, switchLocalePath, type Locale } from "@/lib/i18n";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { pageOf } from "@/lib/routes";

type Labels = {
  contact: string;
  cta: string;
  menu: string;
  close: string;
  language: string;
  allProducts: string;
  liveProducts: string;
  upcomingProducts: string;
};

function rememberLocale(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}

function LanguageSwitch({ locale, pathname, label }: { locale: Locale; pathname: string; label: string }) {
  return (
    <div role="group" aria-label={label} className="relative flex rounded-full border border-white/10 bg-white/[0.03] p-1 font-mono text-[0.7rem]">
      <span
        aria-hidden="true"
        className="absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-white/10 transition-transform duration-500 ease-[var(--ease-out-expo)]"
        style={{ transform: `translateX(${locales.indexOf(locale) * 100}%)` }}
      />
      {locales.map((l) => (
        <Link
          key={l}
          href={switchLocalePath(pathname, l)}
          hrefLang={l}
          lang={l}
          aria-current={l === locale ? "true" : undefined}
          onClick={() => rememberLocale(l)}
          className={`relative z-10 w-9 rounded-full py-1.5 text-center tracking-widest transition-colors ${
            l === locale ? "text-white" : "text-mist hover:text-white"
          }`}
          title={localeMeta[l].label}
        >
          {localeMeta[l].short}
        </Link>
      ))}
    </div>
  );
}

type PanelProps = {
  items: NavChild[];
  locale: Locale;
  /** internal path of the current page */
  here?: string;
  onNavigate: (e: React.MouseEvent<HTMLElement>) => void;
};

/** Icons of the launched products, after the old site's menu. */
const PRODUCT_ICONS: Record<string, IconName> = {
  "/products/airviatech-aggregator": "compress",
  "/products/airviago-charter": "handshake",
  "/products/airviatech-api": "link",
  "/products/airviatech-agent": "users",
};

/** The old site's "coming soon" speech-bubble stamp, redrawn in brand colours. */
function ComingSoonMark() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className="size-full" style={{ fontFamily: "var(--font-display)" }}>
      <path
        d="M32 13a19 19 0 1 0 12.6 33.2l5.4 2.8-1.6-6A19 19 0 0 0 32 13Z"
        fill="none"
        stroke="var(--color-coral)"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <text x="32" y="30" textAnchor="middle" fontSize="9" fontWeight="800" fill="var(--color-coral)" textLength="27" lengthAdjust="spacingAndGlyphs">
        COMING
      </text>
      <text x="32" y="40.5" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="var(--color-ink-950)" textLength="23" lengthAdjust="spacingAndGlyphs">
        SOON
      </text>
      {/* quote marks */}
      <path d="M8 27.5c0-3.2 1.4-5.3 3.8-6.5l.7 1.1c-1.3.8-2 1.8-2.1 3h1.8v3.4H8Zm5.2 0c0-3.2 1.4-5.3 3.8-6.5l.7 1.1c-1.3.8-2 1.8-2.1 3h1.8v3.4h-4.2Z" fill="var(--color-coral)" />
      <path d="M8 27.5c0-3.2 1.4-5.3 3.8-6.5l.7 1.1c-1.3.8-2 1.8-2.1 3h1.8v3.4H8Zm5.2 0c0-3.2 1.4-5.3 3.8-6.5l.7 1.1c-1.3.8-2 1.8-2.1 3h1.8v3.4h-4.2Z" fill="var(--color-ink-950)" transform="rotate(180 32 32) translate(-2 -6)" />
    </svg>
  );
}

/** Plain list after the old site's sub-menus: near-white, divided, no descriptions. */
function PanelGroup({ items, locale, here, onNavigate }: PanelProps) {
  return (
    <ul className="w-[245px] overflow-hidden rounded-2xl bg-snow shadow-[0_24px_60px_-24px_rgb(4_6_20/0.55)]">
      {items.map((child) => {
        const href = localePath(locale, child.href);
        const current = here === child.href;
        return (
          <li key={child.href} className="border-t border-ink-950/[0.07] first:border-t-0">
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={current ? "page" : undefined}
              className={`block px-[34px] py-[18px] font-display text-[0.95rem] font-medium transition-colors hover:bg-sky/[0.1] hover:text-coral ${
                current ? "text-coral" : "text-indigo-600"
              }`}
            >
              {child.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Products follow the old site's mega menu: launched products with icons on an
 * indigo column, upcoming ones with a "coming soon" stamp on a white column.
 */
function ProductsPanel({ items, locale, here, onNavigate, labels }: PanelProps & { labels: Labels }) {
  const heading = "pb-4 font-display text-[1.05rem] font-semibold";
  return (
    <div className="grid w-[780px] grid-cols-2 overflow-hidden rounded-2xl shadow-[0_24px_60px_-24px_rgb(4_6_20/0.55)]">
      <div className="bg-indigo-500 px-7 pb-5 pt-6">
        <p className={`${heading} border-b border-white/15 text-white`}>{labels.liveProducts}</p>
        <ul className="mt-2">
          {items
            .filter((c) => !c.upcoming)
            .map((child) => {
              const href = localePath(locale, child.href);
              return (
                <li key={child.href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={here === child.href ? "page" : undefined}
                    className="group/item flex items-start gap-4 py-3"
                  >
                    <Icon
                      name={PRODUCT_ICONS[child.href] ?? "plane"}
                      strokeWidth={1.8}
                      className="mt-0.5 size-8 shrink-0 text-fog/80 transition-colors duration-300 group-hover/item:text-sky-soft"
                    />
                    <span className="min-w-0">
                      <span className="block font-display text-[1.15rem] font-semibold leading-tight text-white transition-colors duration-300 group-hover/item:text-sky-soft group-aria-[current=page]/item:text-sky-soft">
                        {child.label}
                      </span>
                      {child.desc && <span className="mt-1.5 block text-[0.8rem] leading-snug text-white/65">{child.desc}</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
        </ul>
      </div>
      <div className="bg-white px-7 pb-5 pt-6">
        <p className={`${heading} border-b border-ink-950/10 text-ink-950`}>{labels.upcomingProducts}</p>
        <ul className="mt-3">
          {items
            .filter((c) => c.upcoming)
            .map((child) => {
              const href = localePath(locale, child.href);
              return (
                <li key={child.href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={here === child.href ? "page" : undefined}
                    className="group/item flex items-center gap-3.5 py-2"
                  >
                    <span className="size-[60px] shrink-0 rounded-lg bg-snow p-0.5 transition-transform duration-300 group-hover/item:scale-105">
                      <ComingSoonMark />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-display text-[1.1rem] font-semibold leading-tight text-indigo-600 transition-colors duration-300 group-hover/item:text-coral group-aria-[current=page]/item:text-coral">
                        {child.label}
                      </span>
                      {child.desc && <span className="mt-1 block text-[0.8rem] leading-snug text-mist">{child.desc}</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
        </ul>
      </div>
    </div>
  );
}

/**
 * Dropdown, opened by hover (or keyboard focus). A short close delay lets the
 * pointer travel from the trigger. `quiet` keeps it shut after a menu link was
 * clicked.
 */
function NavPanel({
  item,
  locale,
  here,
  quiet,
  labels,
  onNavigate,
}: {
  item: NavItem;
  locale: Locale;
  here?: string;
  quiet: boolean;
  labels: Labels;
  onNavigate: (e: React.MouseEvent<HTMLElement>) => void;
}) {
  const children = item.children ?? [];
  const shared = { items: children, locale, here, onNavigate };
  const products = children.some((c) => c.upcoming);
  // the wide products menu is centred under its trigger, plain lists hang from its left edge
  const place = products
    ? "left-1/2 [translate:-50%_6px] group-has-[:focus-visible]/nav:[translate:-50%_0] group-hover/nav:[translate:-50%_0]"
    : "left-0 [translate:0_6px] group-has-[:focus-visible]/nav:[translate:0_0] group-hover/nav:[translate:0_0]";
  return (
    <div
      className={`invisible absolute top-full z-20 pt-3 opacity-0 transition-[opacity,visibility,translate] delay-150 duration-300 ease-[var(--ease-out-expo)] group-has-[:focus-visible]/nav:visible group-has-[:focus-visible]/nav:opacity-100 group-has-[:focus-visible]/nav:delay-0 group-hover/nav:visible group-hover/nav:opacity-100 group-hover/nav:delay-0 ${place} ${quiet ? "pointer-events-none invisible! opacity-0! delay-0!" : ""}`}
    >
      {products ? <ProductsPanel {...shared} labels={labels} /> : <PanelGroup {...shared} />}
    </div>
  );
}

export function Header({ locale, nav, labels }: { locale: Locale; nav: NavItem[]; labels: Labels }) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  // The menu belongs to the page it was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  // The mobile menu only exists below Tailwind's `lg` (64rem); crossing into
  // desktop drops it so the scroll lock is released and it doesn't reappear.
  const isDesktop = useMediaQuery("(min-width: 64rem)");
  if (isDesktop && openOn !== null) setOpenOn(null);
  const open = openOn === pathname;
  const setOpen = (value: boolean | ((o: boolean) => boolean)) =>
    setOpenOn(() => ((typeof value === "function" ? value(open) : value) ? pathname : null));
  const [openSub, setOpenSub] = useState<string | null>(null);
  // However the menu closes, it reopens with its sub-lists collapsed.
  if (!open && openSub !== null) setOpenSub(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // Desktop panels: a click on a menu link closes the open panel, and it stays
  // shut until the pointer comes back onto that menu's trigger, so it never
  // follows the user onto the new page. (Hiding the panel itself fires a
  // pointerleave, so leaving can't be what reopens it.)
  const [quiet, setQuiet] = useState<string | null>(null);
  const navigate = (href: string) => (e: React.MouseEvent<HTMLElement>) => {
    setQuiet(href);
    e.currentTarget.blur();
  };

  // compare app paths: product and news pages sit outside their list page's public URL
  const here = pageOf(pathname)?.path;
  const isActive = (href: string) => here !== undefined && (here === href || here.startsWith(`${href}/`));


  // Header state follows scroll direction
  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 24);
      setHidden(y > 480 && y > lastY + 2 ? true : y < lastY - 2 ? false : (h) => h);
      lastY = y;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    window.__lenis?.stop();
    document.documentElement.style.overflow = "hidden";
    const anim = animate(panel.querySelectorAll("[data-menu-item]"), {
      opacity: [0, 1],
      y: [40, 0],
      delay: stagger(60, { start: 150 }),
      duration: 900,
      ease: "out(4)",
    });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    window.addEventListener("keydown", onKey);
    return () => {
      anim.revert();
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
      window.__lenis?.start();
    };
  }, [open]);

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-transform duration-500 ease-[var(--ease-out-expo)] ${
          hidden && !open ? "-translate-y-full" : "translate-y-0"
        }`}
      >
        <div className="container-x pt-3">
          <div
            className={`flex h-[60px] items-center justify-between gap-6 rounded-2xl pl-4 pr-2 transition-[background,border-color,box-shadow] duration-500 ${
              scrolled || open
                ? "glass shadow-[0_20px_60px_-30px_rgb(0_0_0/0.8)]"
                : "border border-transparent bg-transparent"
            }`}
          >
            <Link href={localePath(locale)} className="relative z-10 flex shrink-0 items-center" aria-label="AirviaTech">
              <Image
                src="/images/brand/logo-light.png"
                alt="AirviaTech, Wings of Technology"
                width={2787}
                height={795}
                loading="eager"
                fetchPriority="high"
                className="h-[34px] w-auto"
              />
            </Link>

            <nav aria-label="Main" className="hidden lg:block">
              <ul className="flex items-center gap-1">
                {nav.map((item) => (
                  <li key={item.href} className="group/nav relative">
                    <Link
                      href={localePath(locale, item.href)}
                      onClick={navigate(item.href)}
                      onPointerEnter={() => setQuiet((q) => (q === item.href ? null : q))}
                      className={`flex items-center gap-1 rounded-full px-3.5 py-2 text-[0.9rem] font-medium transition-colors group-hover/nav:bg-white/[0.07] group-hover/nav:text-white ${
                        isActive(item.href) ? "text-white" : "text-fog/75"
                      }`}
                    >
                      {item.label}
                      {item.children && (
                        <Icon name="chevronDown" className="size-3.5 opacity-60 transition-transform duration-300 group-hover/nav:rotate-180" />
                      )}
                      {isActive(item.href) && (
                        <span className="absolute inset-x-3.5 -bottom-0.5 h-px bg-gradient-to-r from-sky to-coral" />
                      )}
                    </Link>
                    {item.children && (
                      <NavPanel
                        item={item}
                        locale={locale}
                        here={here}
                        quiet={quiet === item.href}
                        labels={labels}
                        onNavigate={navigate(item.href)}
                      />
                    )}
                  </li>
                ))}
              </ul>
            </nav>

            <div className="flex items-center gap-2">
              <div className="hidden sm:block">
                <LanguageSwitch locale={locale} pathname={pathname} label={labels.language} />
              </div>
              <Link
                href={localePath(locale, "/contact")}
                className="magnetic hidden h-10 items-center gap-2 rounded-full bg-white px-5 font-display text-[0.875rem] font-semibold text-ink-950 transition-colors hover:bg-snow md:inline-flex"
              >
                {labels.cta}
                <Icon name="arrowUpRight" className="size-4" />
              </Link>
              <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                aria-expanded={open}
                aria-controls="mobile-menu"
                aria-label={open ? labels.close : labels.menu}
                className="grid size-10 place-items-center rounded-full border border-white/10 text-white lg:hidden"
              >
                <Icon name={open ? "close" : "menu"} className="size-5" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile menu */}
      <div
        id="mobile-menu"
        ref={panelRef}
        data-lenis-prevent
        className={`fixed inset-0 z-40 overflow-y-auto bg-ink-950/96 backdrop-blur-xl transition-[opacity,visibility] duration-500 lg:hidden ${
          open ? "visible opacity-100" : "invisible opacity-0"
        }`}
      >
        <div className="pointer-events-none absolute -right-40 top-20 size-[420px] rounded-full bg-coral/20 blur-[120px]" />
        <div className="pointer-events-none absolute -left-40 bottom-0 size-[420px] rounded-full bg-sky/20 blur-[120px]" />
        <nav aria-label="Mobile" className="container-x relative pb-16 pt-28">
          <ul className="divide-y divide-white/8 border-y border-white/8">
            {nav.map((item) => (
              <li key={item.href} data-menu-item>
                <div className="flex items-center justify-between">
                  <Link
                    href={localePath(locale, item.href)}
                    onClick={() => setOpen(false)}
                    className="flex items-baseline gap-4 py-5 font-display text-3xl font-semibold tracking-tight text-white"
                  >
                    {item.label}
                  </Link>
                  {item.children && (
                    <button
                      type="button"
                      aria-label={item.label}
                      aria-expanded={openSub === item.href}
                      onClick={() => setOpenSub((s) => (s === item.href ? null : item.href))}
                      className="grid size-10 place-items-center rounded-full border border-white/10"
                    >
                      <Icon name="plus" className={`size-4 transition-transform duration-300 ${openSub === item.href ? "rotate-45" : ""}`} />
                    </button>
                  )}
                </div>
                {item.children && (
                  <div
                    className={`grid transition-[grid-template-rows] duration-500 ease-[var(--ease-out-expo)] ${
                      openSub === item.href ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                    }`}
                  >
                    <div className="overflow-hidden">
                      {(item.children.some((c) => c.upcoming)
                        ? [
                            { key: "live", label: labels.liveProducts, list: item.children.filter((c) => !c.upcoming) },
                            { key: "soon", label: labels.upcomingProducts, list: item.children.filter((c) => c.upcoming) },
                          ]
                        : [{ key: "all", label: "", list: item.children }]
                      ).map((group) => (
                        <div key={group.key} className="pb-1">
                          {group.label && (
                            <p
                              className={`pb-1 pl-9 pt-2 font-mono text-[0.66rem] uppercase tracking-[0.18em] ${
                                group.key === "soon" ? "text-coral-soft" : "text-mist"
                              }`}
                            >
                              {group.label}
                            </p>
                          )}
                          <ul>
                            {group.list.map((child) => (
                              <li key={child.href}>
                                <Link
                                  href={localePath(locale, child.href)}
                                  onClick={() => setOpen(false)}
                                  className={`block py-2.5 pl-9 text-lg hover:text-white ${child.upcoming ? "text-fog/60" : "text-fog/80"}`}
                                >
                                  {child.label}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                      <div className="h-3" />
                    </div>
                  </div>
                )}
              </li>
            ))}
            <li data-menu-item>
              <Link
                href={localePath(locale, "/contact")}
                onClick={() => setOpen(false)}
                className="flex items-baseline gap-4 py-5 font-display text-3xl font-semibold tracking-tight text-coral"
              >
                {labels.contact}
              </Link>
            </li>
          </ul>
          <div data-menu-item className="mt-10 flex items-center justify-between">
            <LanguageSwitch locale={locale} pathname={pathname} label={labels.language} />
            <span lang="en" className="eyebrow">
              Wings of Technology
            </span>
          </div>
        </nav>
      </div>
    </>
  );
}
