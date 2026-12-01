import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { FleetTermsTable } from "@/components/sections/CarTerms";
import { CtaBanner } from "@/components/sections/CtaBanner";
import { Faq } from "@/components/sections/Faq";
import { FleetCard } from "@/components/sections/FleetCard";
import { Requirements } from "@/components/sections/Requirements";
import { JsonLd } from "@/components/seo/JsonLd";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { carPath, cars as configCars } from "@/config/cars";
import { site } from "@/config/site";
import { getCars, getSiteSettings } from "@/lib/catalog";
import { absoluteUrl, carJsonLd, pageMetadata } from "@/lib/seo";

const names = configCars.map((car) => car.name).join(" and ");

export const metadata: Metadata = pageMetadata({
  title: `Our Cars: Rental Fleet in ${site.location.city}`,
  description: `The ${site.name} fleet in ${site.location.city}, Long Island: the ${names}. Compare price, miles and deposit, then book online.`,
  path: "/fleet",
});

/**
 * The fleet (2026-12-01): every car the owner shows, with its price, miles and deposit, and the
 * terms side by side. Linked from the header ("Fleet") and the home page's "Our Cars".
 */
export default async function FleetPage() {
  const [cars, { depositMode }] = await Promise.all([getCars(), getSiteSettings()]);

  return (
    <main id="top" className="flex-1">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: `${site.name} fleet`,
          itemListElement: cars.map((car, index) => ({
            "@type": "ListItem",
            position: index + 1,
            url: absoluteUrl(carPath(car)),
            item: carJsonLd(car),
          })),
        }}
      />

      <div className="bg-surface/50">
        <div className="container-site pt-6 pb-10 xl:pt-10 xl:pb-14">
          <Breadcrumbs trail={[{ label: "Fleet", href: "/fleet" }]} />
          <div className="mt-4 max-w-[44rem] xl:mt-5">
            <p className="text-eyebrow font-semibold text-brand-deep uppercase">The fleet</p>
            <h1 className="mt-2 text-title font-bold xl:text-[2.5rem] xl:leading-[1.15]">Our Cars</h1>
            <p className="mt-3 text-[0.9375rem] leading-relaxed text-muted xl:text-base">
              Pick your car up in {site.location.city} or have it delivered on {site.location.region}. Each car has its
              own price, miles and refundable hold, all below, and you see the total with tax before you send a request.
            </p>
          </div>

          <div className="mt-6 grid gap-5 md:grid-cols-2 xl:mt-8 xl:gap-6">
            {cars.map((car) => (
              <FleetCard key={car.slug} car={car} depositMode={depositMode} headingLevel="h2" />
            ))}
          </div>
        </div>
      </div>

      {cars.length > 0 && (
        <section aria-labelledby="compare-title" className="container-site pt-10 pb-2 xl:pt-14">
          <SectionHeading id="compare-title">Compare the cars</SectionHeading>
          <p className="mt-3 max-w-[40rem] text-sm leading-relaxed text-muted">
            Tax, fuel, cleaning, tolls and cancellation work the same for every car. The full rules are in the{" "}
            <Link href="/rental-terms" className="font-medium text-brand-deep hover:underline">
              Rental Terms
            </Link>
            .
          </p>
          <div className="mt-5">
            <FleetTermsTable cars={cars} depositMode={depositMode} />
          </div>
        </section>
      )}

      <Requirements />
      <Faq
        questions={[
          "What are the rental requirements?",
          "What does it cost in total?",
          "Is there a mileage limit?",
          "Can I pick up or get delivery?",
        ]}
      />
      <div className="pb-4">
        <CtaBanner />
      </div>
    </main>
  );
}
