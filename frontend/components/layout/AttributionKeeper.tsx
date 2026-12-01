"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { isBookingPath, rememberAttribution, withAttribution } from "@/lib/attribution";

/**
 * Keeps an ad click's parameters on the way into the booking flow (lib/attribution.ts): any link
 * to /book or /book/<car> opens with them added. Links are rewritten as they are clicked, so
 * every one of them is covered, whichever component draws it.
 */
export function AttributionKeeper() {
  const router = useRouter();

  useEffect(() => {
    rememberAttribution();
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.origin !== window.location.origin || !isBookingPath(link.pathname)) return;
      const href = `${link.pathname}${link.search}${link.hash}`;
      const next = withAttribution(href);
      if (next === href) return;
      // A new tab or window: the browser opens the link's own address, so change that.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target === "_blank") {
        link.href = next;
        return;
      }
      // Next's <Link> navigates from its own props; stop it and open the address with the
      // parameters instead.
      event.preventDefault();
      router.push(next);
    };
    // Capture: before Next's link handler.
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [router]);

  return null;
}
