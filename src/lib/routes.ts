/**
 * Public URLs follow the old WordPress site exactly: English at the root,
 * Turkish under /tr with Turkish slugs, always with a trailing slash.
 * The app itself keeps its folder routes (/[locale]/about, /[locale]/news/[slug]…);
 * src/proxy.ts rewrites public URLs onto them and localePath() builds public URLs.
 * Every key below is such an internal path, without the locale.
 */
type Locale = "en" | "tr";

const PAGES: Record<string, Record<Locale, string>> = {
  "/": { en: "/", tr: "/tr" },
  "/about": { en: "/about", tr: "/tr/hakkimizda" },
  "/about/career": { en: "/about/career", tr: "/tr/hakkimizda/kariyer" },
  "/airviatech": { en: "/airviatech", tr: "/tr/airviatech-online-ucak-bileti-yazilimi" },
  "/airviatech/features": {
    en: "/airviatech/airviatech-features",
    tr: "/tr/airviatech-online-ucak-bileti-yazilimi/airviatech-ozellikleri",
  },
  "/airviatech/infrastructure": {
    en: "/airviatech/our-infrastructure",
    tr: "/tr/airviatech-online-ucak-bileti-yazilimi/altyapimiz",
  },
  "/products": { en: "/our-products", tr: "/tr/urunlerimiz" },
  "/suppliers": { en: "/suppliers", tr: "/tr/tedarikciler" },
  "/news": { en: "/news-insights", tr: "/tr/haberler" },
  "/contact": { en: "/contact-us", tr: "/tr/iletisim" },
};

/** Product slug -> Turkish slug (English keeps the app slug). Pages live under /products/ in both languages. */
const PRODUCTS_TR: Record<string, string> = {
  "airviatech-aggregator": "airviatech-havayolu-aggregator",
  "airviago-charter": "airviago-charter-sistemi",
  "airviatech-api": "airviatech-tek-api",
  "airviatech-agent": "airviatech-acenta-b2b",
  "airviatech-e-commerce": "airviatech-b2c",
  "airviatech-app": "airviatech-mobil-uygulama",
  "airviatech-enterprise": "airviatech-kurumsal",
};

/** News slug -> Turkish slug (English keeps the app slug). Posts sit at the site root, as WordPress posts did. */
const POSTS_TR: Record<string, string> = {
  "airviatech-and-wingie-enuygun-group-join-forces-in-travel-technology":
    "airviatech-ve-wingie-enuygun-grouptan-seyahat-teknolojilerinde-guc-birligi",
  "ucuzabilet-selects-airviatech-for-its-airline-content-infrastructure":
    "ucuzabilet-hava-yolu-icerik-altyapisinda-airviatechi-tercih-etti",
  "turkish-airlines-ndc-application-process-why-you-should-choose-airviatech-as-your-aggregator":
    "turkish-airlines-ndc-basvuru-sureci-ve-neden-airviatechi-secmelisiniz",
  "airviatech-becomes-the-first-iata-certified-aggregator-based-in-turkey":
    "airviatech-iata-sertifikali-ilk-turkiye-merkezli-aggregator-oldu",
  "airviatech-launches-a-fresh-perspective-backed-by-20-years-of-industry-experience":
    "airviatech-kuruldu-20-yillik-deneyimle-sektore-yepyeni-bir-bakis",
  "what-airviatech-brings-to-the-travel-industry-more-than-just-technology":
    "airviatech-seyahat-sektorune-ne-getiriyor-sadece-teknolojiden-fazlasi",
  "airviatech-enters-the-market-with-a-strong-future-focused-vision":
    "gelecegin-seyahat-teknolojisi-airviatech-ile-bugun-basliyor",
};

const invert = (map: Record<string, string>) => Object.fromEntries(Object.entries(map).map(([k, v]) => [v, k]));
const PRODUCTS_FROM_TR = invert(PRODUCTS_TR);
const POSTS_FROM_TR = invert(POSTS_TR);
const POSTS_EN = new Set(Object.keys(POSTS_TR));

const withSlash = (path: string) => (path === "/" ? "/" : `${path}/`);
export const trimSlash = (path: string) => (path.length > 1 ? path.replace(/\/+$/, "") : path);

/** Internal path -> public URL path (no locale prefix for English, trailing slash). Unknown paths pass through. */
export function publicPath(locale: Locale, internal: string): string {
  const path = trimSlash(internal);
  const page = PAGES[path];
  if (page) return withSlash(page[locale]);
  const [, section, slug, ...rest] = path.split("/");
  if (slug && rest.length === 0) {
    if (section === "products") return withSlash(`${locale === "tr" ? "/tr" : ""}/products/${locale === "tr" ? (PRODUCTS_TR[slug] ?? slug) : slug}`);
    if (section === "news") return withSlash(locale === "tr" ? `/tr/${POSTS_TR[slug] ?? slug}` : `/${slug}`);
  }
  return withSlash(locale === "tr" ? `/tr${path}` : path);
}

/** Public URL path -> its locale and internal path, or null when it is not a public URL. */
export function resolvePublic(pathname: string): { locale: Locale; path: string } | null {
  const path = trimSlash(pathname);
  for (const [internal, page] of Object.entries(PAGES)) {
    if (page.en === path) return { locale: "en", path: internal };
    if (page.tr === path) return { locale: "tr", path: internal };
  }
  const parts = path.split("/").slice(1);
  if (parts[0] === "tr") {
    if (parts.length === 3 && parts[1] === "products" && PRODUCTS_FROM_TR[parts[2]]) {
      return { locale: "tr", path: `/products/${PRODUCTS_FROM_TR[parts[2]]}` };
    }
    if (parts.length === 2 && POSTS_FROM_TR[parts[1]]) return { locale: "tr", path: `/news/${POSTS_FROM_TR[parts[1]]}` };
    return null;
  }
  if (parts.length === 2 && parts[0] === "products") return { locale: "en", path };
  if (parts.length === 1 && POSTS_EN.has(parts[0])) return { locale: "en", path: `/news/${parts[0]}` };
  return null;
}

/** App path as the router sees it ("/en/about", "/tr/products/x") -> locale and internal path, or null. */
export function resolveInternal(pathname: string): { locale: Locale; path: string } | null {
  const [, first, ...rest] = trimSlash(pathname).split("/");
  if (first !== "en" && first !== "tr") return null;
  const path = `/${rest.join("/")}`;
  const [, section, slug] = path.split("/");
  const known =
    PAGES[path] !== undefined ||
    (rest.length === 2 && section === "products" && PRODUCTS_TR[slug] !== undefined) ||
    (rest.length === 2 && section === "news" && POSTS_TR[slug] !== undefined);
  return known ? { locale: first, path } : null;
}

/** Either URL shape (public in the browser, app path while prerendering) -> locale and internal path. */
export function pageOf(pathname: string): { locale: Locale; path: string } | null {
  return resolvePublic(pathname) ?? resolveInternal(pathname);
}
