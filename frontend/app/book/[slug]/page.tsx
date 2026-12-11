import type { Metadata } from "next";
import { Suspense } from "react";
import { BookContent } from "@/components/booking/BookContent";
import { Faq } from "@/components/sections/Faq";
import { Requirements } from "@/components/sections/Requirements";
import { shownCars } from "@/config/cars";
import { site } from "@/config/site";
import { usd } from "@/config/terms";
import { getCar } from "@/lib/catalog";
import { pageMetadata } from "@/lib/seo";

// One booking page per car the site knows at build time; a car added in the admin panel later
// is rendered on its first visit. The Hellcat's /book/dodge-charger-widebody is where ads and
// links have pointed since 2026-10-16: keep it.
export function generateStaticParams() {
  return shownCars.map((car) => ({ slug: car.slug }));
}

export async function generateMetadata({ params }: PageProps<"/book/[slug]">): Promise<Metadata> {
  const car = await getCar((await params).slug);
  if (!car) return {};

  return pageMetadata({
    title: `Book the ${car.name} in ${site.location.city}`,
    description: `Rent the ${car.name} for ${usd(car.pricePerDay)} a day in ${site.location.city}, Long Island, ${car.milesPerDay} miles a day included. Check your dates, see the total with tax, book in two minutes.`,
    path: `/book/${car.slug}`,
  });
}

export default function BookPage({ params }: PageProps<"/book/[slug]">) {
  return (
    <main id="top" className="flex-1 bg-surface/50">
      {/* Every car's page is prerendered (generateStaticParams), so the HTML has the full
          form; the fallback only shows while an unknown address is looked up. */}
      <Suspense fallback={<div className="container-site min-h-[60rem] pt-6" />}>
        <BookCarContent params={params} />
      </Suspense>

      <div className="bg-page pb-4">
        <Requirements />
        <Faq />
      </div>
    </main>
  );
}

async function BookCarContent({ params }: Pick<PageProps<"/book/[slug]">, "params">) {
  const { slug } = await params;
  return <BookContent slug={slug} urlStyle="path" />;
}
