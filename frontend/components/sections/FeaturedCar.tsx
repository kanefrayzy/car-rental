import Link from "next/link";
import { ArrowRightIcon } from "@/components/ui/icons";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { carPath } from "@/config/cars";
import { getCars, getFeaturedCar, getSiteSettings } from "@/lib/catalog";
import { CarShowcase } from "./CarShowcase";

/**
 * "The Car" on the area and service pages, which are written about the Hellcat: its gallery,
 * price and specs, and below it the other cars of the fleet (2026-12-01).
 */
export async function FeaturedCar({ title = "The Car" }: { title?: string }) {
  const [car, fleet, { depositMode }] = await Promise.all([getFeaturedCar(), getCars(), getSiteSettings()]);
  if (!car) return null;
  const others = fleet.filter((item) => item.slug !== car.slug);

  return (
    <section id="the-car" aria-labelledby="the-car-title" className="container-site pt-9 xl:pt-[1.875rem]">
      <SectionHeading id="the-car-title">{title}</SectionHeading>
      <div className="mt-4 xl:mt-3">
        <CarShowcase car={car} depositMode={depositMode} />
      </div>
      {others.length > 0 && (
        <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
          Also in the fleet:
          {others.map((other) => (
            <Link key={other.slug} href={carPath(other)} className="inline-flex items-center gap-1 font-medium text-brand-deep hover:underline">
              {other.name}, ${other.pricePerDay}/day
              <ArrowRightIcon className="text-xs" />
            </Link>
          ))}
        </p>
      )}
    </section>
  );
}
