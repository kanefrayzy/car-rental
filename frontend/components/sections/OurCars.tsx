import Link from "next/link";
import { ArrowRightIcon } from "@/components/ui/icons";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { getCars, getSiteSettings } from "@/lib/catalog";
import { FleetCard } from "./FleetCard";

/**
 * "Our Cars" on the home page (2026-12-01, a fleet instead of one car): a card per car, in the
 * admin panel's order. The id stays "the-car": old links, ads and the breadcrumbs of earlier
 * pages point at /#the-car. The galleries are on the cars' own pages (/<car>/rental).
 */
export async function OurCars() {
  const [cars, { depositMode }] = await Promise.all([getCars(), getSiteSettings()]);

  return (
    <section id="the-car" aria-labelledby="our-cars-title" className="container-site pt-9 xl:pt-[1.875rem]">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <SectionHeading id="our-cars-title">Our Cars</SectionHeading>
        <Link href="/fleet" className="inline-flex items-center gap-1.5 pb-1 text-sm font-medium text-brand-deep hover:underline">
          Compare the fleet
          <ArrowRightIcon className="text-sm" />
        </Link>
      </div>

      <div className="mt-4 grid gap-5 md:grid-cols-2 xl:mt-5 xl:gap-6">
        {cars.map((car) => (
          <FleetCard key={car.slug} car={car} depositMode={depositMode} />
        ))}
      </div>
    </section>
  );
}
