"use client";

import { useEffect, useState } from "react";
import { DepositBadge } from "@/components/ui/DepositBadge";
import type { Car } from "@/config/cars";
import { site } from "@/config/site";
import { usd, type DepositMode } from "@/config/terms";
import { setPageContext } from "@/lib/analytics";
import { BookingForm } from "./BookingForm";

/**
 * The booking page's title and form for the car chosen on it (2026-12-01). The car comes from
 * the address (/book/<car> or /book?car=<car>) and can be switched in the form; the title, the
 * price, the miles, the deposit and the availability check follow, and so does the address, so
 * a reload or a shared link keeps the car. Every analytics event of the page names the car.
 */
export function BookingPage({
  cars,
  initialSlug,
  carFromUrl,
  urlStyle,
  depositMode,
}: {
  cars: Car[];
  initialSlug: string;
  carFromUrl: boolean;
  /** "path": /book/<car> (the older addresses ads point at); "query": /book?car=<car>. */
  urlStyle: "path" | "query";
  depositMode: DepositMode;
}) {
  const [slug, setSlug] = useState(initialSlug);
  const car = cars.find((item) => item.slug === slug) ?? cars[0];

  // GA4's own form_start of the booking form, and every event after it, carry the car.
  useEffect(() => {
    setPageContext({ car: car.slug });
    return () => setPageContext({ car: null });
  }, [car.slug]);

  const choose = (next: string) => {
    setSlug(next);
    const url = new URL(window.location.href);
    if (urlStyle === "path") url.pathname = `/book/${next}`;
    else url.searchParams.set("car", next);
    // Next keeps its router in step with replaceState (no navigation, no new page view).
    window.history.replaceState(window.history.state, "", url);
  };

  return (
    <>
      <div className="mt-4 max-w-[44rem] xl:mt-5">
        <h1 className="text-title font-bold">Book the {car.name}</h1>
        <p className="mt-2.5 text-[0.9375rem] leading-relaxed text-muted xl:text-base">
          {car.fullName}, {usd(car.pricePerDay)} a day. Pick up in {site.location.city} or have it delivered on Long
          Island. Send a request and we confirm by email, usually the same day.
        </p>
        {depositMode === "hold" && <DepositBadge amountUsd={car.depositUsd} className="mt-3" />}
      </div>

      <div className="mt-6 xl:mt-8">
        <BookingForm car={car} cars={cars} onCarChange={choose} carFromUrl={carFromUrl} depositMode={depositMode} />
      </div>
    </>
  );
}
