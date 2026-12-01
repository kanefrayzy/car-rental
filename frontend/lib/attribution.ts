/**
 * Ad click and campaign parameters (gclid, gbraid, wbraid, utm_*, fbclid, msclkid) kept for the
 * visit (2026-12-01): the page an ad lands on remembers them in this tab, and every way into
 * the booking flow (a car page's Book button, /book?car=…, the hero bar, the request that opens
 * the booking page) carries them on, so the booking pages' addresses keep the ad click. GA4
 * also keeps its own record in its cookies; this is for the addresses themselves.
 */
const KEYS = ["gclid", "gbraid", "wbraid", "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "msclkid"];
const STORE_KEY = "bueno:attribution";

/** Remembers the parameters of the address the visitor is on, if it has any. */
export function rememberAttribution() {
  const params = new URLSearchParams(window.location.search);
  const found = KEYS.filter((key) => params.get(key)).map((key) => [key, params.get(key)!]);
  if (!found.length) return;
  try {
    sessionStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(found)));
  } catch {
    // Storage blocked: the parameters stay on this page's address only.
  }
}

function remembered(): Record<string, string> {
  try {
    return JSON.parse(sessionStorage.getItem(STORE_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

/** The address with the remembered parameters added (those it already has stay as they are). */
export function withAttribution(href: string): string {
  const stored = remembered();
  const keys = Object.keys(stored);
  if (!keys.length) return href;
  const url = new URL(href, window.location.origin);
  let changed = false;
  for (const key of keys) {
    if (!url.searchParams.has(key)) {
      url.searchParams.set(key, stored[key]);
      changed = true;
    }
  }
  if (!changed) return href;
  return url.origin === window.location.origin ? `${url.pathname}${url.search}${url.hash}` : url.toString();
}

/** Links that lead into the booking flow. */
export const isBookingPath = (pathname: string) => pathname === "/book" || pathname.startsWith("/book/");
