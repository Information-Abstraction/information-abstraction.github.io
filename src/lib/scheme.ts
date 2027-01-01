export type SchemeId = "paper";
export type SiteLocale = "zh" | "en";

export const schemes: Record<
  SchemeId,
  { id: SchemeId; prefix: string; nameZh: string; nameEn: string }
> = {
  paper: { id: "paper", prefix: "", nameZh: "刊页", nameEn: "Folio" },
};

export function schemeHome(scheme: SchemeId, locale: SiteLocale): string {
  const prefix = schemes[scheme].prefix;
  if (locale === "en") return `${prefix}/en` || "/en";
  return prefix || "/";
}

export function schemeHref(scheme: SchemeId, locale: SiteLocale, path: string): string {
  const prefix = schemes[scheme].prefix;
  const localePrefix = locale === "en" ? "/en" : "";
  if (path === "/" || path === "") return schemeHome(scheme, locale);
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${prefix}${localePrefix}${clean}`;
}

export function prefixSiteLinks(html: string, scheme: SchemeId): string {
  const prefix = schemes[scheme].prefix;
  if (!prefix) return html;
  return html.replace(/href="(\/[^"]*)"/g, (_full, href: string) => {
    if (href === "/") return `href="${prefix}"`;
    if (href.startsWith(prefix + "/") || href === prefix) return `href="${href}"`;
    return `href="${prefix}${href}"`;
  });
}
