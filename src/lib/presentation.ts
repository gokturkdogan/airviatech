/**
 * TEMPORARY — presentation mode.
 * While true, every page except the home page and PRESENTATION_OPEN_PATHS
 * redirects to the home page of the same language (see src/proxy.ts).
 * Set to false to restore the full site.
 */
export const PRESENTATION_MODE = true;

/** Inner pages that stay reachable in presentation mode (paths without the locale). */
export const PRESENTATION_OPEN_PATHS = ["/about/career", "/airviatech/features", "/airviatech/infrastructure", "/suppliers"];
