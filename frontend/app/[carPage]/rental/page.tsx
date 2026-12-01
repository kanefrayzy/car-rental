import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { CarShowcase } from "@/components/sections/CarShowcase";
import { CarTerms } from "@/components/sections/CarTerms";
import { Faq } from "@/components/sections/Faq";
import { FleetCard } from "@/components/sections/FleetCard";
import { HowItWorks } from "@/components/sections/HowItWorks";
import { JsonLd } from "@/components/seo/JsonLd";
import { buttonClasses } from "@/components/ui/Button";
import { ArrowRightIcon, CheckIcon } from "@/components/ui/icons";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { bookPath, carPath, cars as configCars, type Car } from "@/config/cars";
import { site } from "@/config/site";
import { usd } from "@/config/terms";
import { getCarByPage, getCars, getSiteSettings } from "@/lib/catalog";
import { carJsonLd, pageMetadata, photoPreview } from "@/lib/seo";

// The cars the site knows at build time are prerendered; a car added in the admin panel later
// is rendered on its first visit (the visitor waits for the whole page, so an unknown address
// gets a real 404, as on the blog) and cached like the rest.
export const ensureStatic = "navigation";

export function generateStaticParams() {
  return configCars.map((car) => ({ carPage: car.pageSlug }));
}

/**
 * "BMW 330i xDrive Rental Long Island | From $125/Day" (user, 2026-12-01: the ads' wording): the
 * whole title, without the site name, which would push it past 60 characters.
 */
function titleFor(car: Car) {
  const full = `${car.name} Rental ${site.location.region} | From ${usd(car.pricePerDay)}/Day`;
  return full.length <= 60 ? full : `${car.name} Rental | From ${usd(car.pricePerDay)}/Day`;
}

/**
 * Up to 155 characters, the full model name first (the Hellcat's carries "Hellcat"): with the
 * pickup sentence if it fits, else without it, else with the short name.
 */
function descriptionFor(car: Car) {
  const base = (name: string) =>
    `Rent the ${name} on ${site.location.region}: ${usd(car.pricePerDay)}/day plus tax, ${car.milesPerDay} miles a day, a ${usd(car.depositUsd)} refundable hold.`;
  const pickup = ` Pickup in ${site.location.city} or delivery.`;
  const options = [base(car.fullName) + pickup, base(car.fullName), base(car.name) + pickup, base(car.name)];
  return options.find((text) => text.length <= 155) ?? options[options.length - 1];
}

export async function generateMetadata({ params }: PageProps<"/[carPage]/rental">): Promise<Metadata> {
  const car = await getCarByPage((await params).carPage);
  if (!car) return {};
  const photo = car.gallery[0] && photoPreview(car.gallery[0].src, car.gallery[0].alt);

  return pageMetadata({
    title: car.name,
    fullTitle: titleFor(car),
    description: descriptionFor(car),
    path: carPath(car),
    ...(photo ? { image: photo } : {}),
  });
}

/**
 * A car's own page (2026-12-01), in the style of the home page's car block: the gallery, the
 * price and specs, what stands out, the facts, this car's terms, then how booking works and
 * the questions. The Hellcat's is /hellcat/rental, the BMW's /bmw-330i/rental; a car added in
 * the admin panel gets its own from its "Page address".
 */
export default async function CarPage({ params }: PageProps<"/[carPage]/rental">) {
  return (
    <main id="top" className="flex-1">
      <CarContent params={params} />
      <HowItWorks />
      <Faq
        questions={[
          "What does it cost in total?",
          "How does the security deposit work?",
          "Is there a mileage limit?",
          "Can I pick up or get delivery?",
          "What is the cancellation policy?",
          "What if I return the car late or with less fuel?",
        ]}
      />
    </main>
  );
}

async function CarContent({ params }: Pick<PageProps<"/[carPage]/rental">, "params">) {
  const { carPage } = await params;
  const [car, fleet, { depositMode }] = await Promise.all([getCarByPage(carPage), getCars(), getSiteSettings()]);
  if (!car) notFound();
  const path = carPath(car);
  const others = fleet.filter((other) => other.slug !== car.slug);

  return (
    <>
      <JsonLd
        data={{ "@context": "https://schema.org", ...carJsonLd(car) }}
      />

      <div className="bg-surface/50">
        <div className="container-site pt-6 pb-10 xl:pt-10 xl:pb-14">
          <Breadcrumbs
            trail={[
              { label: "Fleet", href: "/fleet" },
              { label: car.name, href: path },
            ]}
          />
          <div className="mt-4 max-w-[46rem] xl:mt-5">
            <p className="text-eyebrow font-semibold text-brand-deep uppercase">{car.category}</p>
            <h1 className="mt-2 text-title font-bold xl:text-[2.5rem] xl:leading-[1.15]">Rent the {car.fullName}</h1>
            <p className="mt-3 text-[0.9375rem] leading-relaxed text-muted xl:text-base">
              {usd(car.pricePerDay)} a day plus tax, {car.milesPerDay} miles a day included. Pick it up in {site.location.city} or
              have it delivered on {site.location.region}. Send a request and we confirm by email, usually the same day.
            </p>
          </div>
          <div className="mt-6 xl:mt-8">
            <CarShowcase car={car} depositMode={depositMode} />
          </div>
        </div>
      </div>

      {(car.description || car.highlights.length > 0 || car.details.length > 0) && (
        <section aria-labelledby="about-title" className="container-site pt-10 xl:pt-14">
          <SectionHeading id="about-title">About the car</SectionHeading>
          <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] xl:gap-14">
            <div>
              {car.description && <p className="max-w-[40rem] text-[0.9375rem] leading-relaxed text-ink-soft xl:text-base">{car.description}</p>}
              {car.highlights.length > 0 && (
                <ul className="mt-6 grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  {car.highlights.map((item) => (
                    <li key={item} className="flex gap-2.5 text-sm text-ink">
                      <CheckIcon className="mt-0.5 shrink-0 text-base text-brand-deep" />
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {car.details.length > 0 && (
              <dl className="overflow-hidden rounded-card border border-line bg-card text-sm">
                {car.details.map((detail) => (
                  <div key={detail.label} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] border-line not-last:border-b">
                    <dt className="bg-surface/60 px-4 py-3 font-medium text-ink-soft">{detail.label}</dt>
                    <dd className="px-4 py-3 text-ink">{detail.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </section>
      )}

      <section id="terms" aria-labelledby="terms-title" className="container-site pt-10 pb-2 xl:pt-14">
        <SectionHeading id="terms-title">Rental terms for this car</SectionHeading>
        <div className="mt-5 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] xl:gap-10">
          <CarTerms car={car} depositMode={depositMode} />
          <div className="rounded-card border border-line bg-card p-5 sm:p-6">
            <p className="font-display text-lg font-bold">Ready when you are</p>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Pick your dates and see the total with tax before you send anything. Nothing is charged with the request.
            </p>
            <Link href={bookPath(car)} className={`${buttonClasses({ size: "lg", block: true })} mt-5`}>
              Check your dates
              <ArrowRightIcon className="text-lg" />
            </Link>
            <p className="mt-4 text-[0.8125rem] text-muted">
              Fuel, cleaning, tolls and cancellation are the same for every car:{" "}
              <Link href="/rental-terms" className="font-medium text-brand-deep hover:underline">
                Rental Terms
              </Link>
              .
            </p>
          </div>
        </div>
      </section>

      {others.length > 0 && (
        <section aria-labelledby="others-title" className="container-site pt-10 xl:pt-14">
          <SectionHeading id="others-title">More from the fleet</SectionHeading>
          <div className="mt-5 grid gap-5 md:grid-cols-2 xl:gap-6">
            {others.slice(0, 2).map((other) => (
              <FleetCard key={other.slug} car={other} depositMode={depositMode} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
