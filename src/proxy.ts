import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, hasLocale, LOCALE_COOKIE, type Locale } from "@/lib/i18n";
import { PRESENTATION_MODE, PRESENTATION_OPEN_PATHS } from "@/lib/presentation";
import { publicPath, resolveInternal, resolvePublic, trimSlash } from "@/lib/routes";

/** The visitor's saved choice, then Accept-Language, then English. */
function detectLocale(request: NextRequest): Locale {
  const saved = request.cookies.get(LOCALE_COOKIE)?.value;
  if (saved && hasLocale(saved)) return saved;
  const header = request.headers.get("accept-language") ?? "";
  const preferred = header
    .split(",")
    .map((part) => {
      const [tag, q] = part.trim().split(";q=");
      return { lang: tag.slice(0, 2).toLowerCase(), q: q ? Number(q) : 1 };
    })
    .sort((a, b) => b.q - a.q);
  for (const { lang } of preferred) if (hasLocale(lang)) return lang;
  return defaultLocale;
}

/** Presentation mode keeps only the home page and the listed inner pages (internal paths). */
const isOpen = (path: string) => path === "/" || PRESENTATION_OPEN_PATHS.includes(path);

/** 301 for addresses that moved for good, 307 for per-visitor or temporary hops. */
const redirect = (request: NextRequest, pathname: string, permanent = true) => {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  return NextResponse.redirect(url, permanent ? 301 : 307);
};

/**
 * Locale routing with the old site's URLs (see src/lib/routes.ts):
 * public URLs are rewritten onto the /[locale]/… app routes, app-style
 * addresses (/en/…, /tr/about, /products) are redirected to their public URL,
 * and anything else renders the localized 404.
 */
export function proxy(request: NextRequest) {
  const path = trimSlash(request.nextUrl.pathname);

  // English lives at the root; a Turkish visitor landing there is sent to the Turkish home
  if (path === "/" && detectLocale(request) === "tr") return redirect(request, publicPath("tr", "/"), false);

  const page = resolvePublic(path);
  if (page) {
    if (PRESENTATION_MODE && !isOpen(page.path)) return redirect(request, publicPath(page.locale, "/"), false);
    const url = request.nextUrl.clone();
    url.pathname = `/${page.locale}${page.path === "/" ? "" : page.path}`;
    return NextResponse.rewrite(url);
  }

  // App-style address of a known page: send it to the public URL
  const internal = resolveInternal(path) ?? resolveInternal(`/en${path}`);
  if (internal) return redirect(request, publicPath(internal.locale, internal.path));

  const [, first] = path.split("/");
  if (first === "en") return redirect(request, path.slice(3) || "/");

  // Unknown address: the catch-all route renders the 404 in the right language
  const url = request.nextUrl.clone();
  url.pathname = first === "tr" ? path : `/en${path}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Skip Next internals, API routes, metadata files and anything with a file extension
  matcher: ["/((?!_next|api|images|data|icon|apple-icon|sitemap.xml|robots.txt|.*\\..*).*)"],
};
