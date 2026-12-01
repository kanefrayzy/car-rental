import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { getCars, getSiteSettings } from "@/lib/catalog";
import { BookingPage } from "./BookingPage";

/**
 * The booking page's content for /book/<car> and /book?car=<car> (2026-12-01): the fleet and
 * the deposit mode from the API, the car from the address. /book/<car> with an unknown car is a
 * 404; /book with none (or an unknown one) starts on the first car.
 */
export async function BookContent({ slug, urlStyle }: { slug?: string; urlStyle: "path" | "query" }) {
  const [cars, { depositMode }] = await Promise.all([getCars(), getSiteSettings()]);
  const named = cars.find((item) => item.slug === slug);
  if (urlStyle === "path" && !named) notFound();
  const car = named ?? cars[0];
  if (!car) notFound();

  return (
    <div className="container-site pt-6 pb-12 xl:pt-10 xl:pb-16">
      <Breadcrumbs
        trail={[
          { label: "Fleet", href: "/fleet" },
          { label: "Book", href: urlStyle === "path" ? `/book/${car.slug}` : "/book" },
        ]}
      />
      <BookingPage
        cars={cars}
        initialSlug={car.slug}
        carFromUrl={!!named}
        urlStyle={urlStyle}
        depositMode={depositMode}
      />
    </div>
  );
}
