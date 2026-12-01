import type { Metadata } from "next";
import { Suspense } from "react";
import { BookContent } from "@/components/booking/BookContent";
import { Faq } from "@/components/sections/Faq";
import { Requirements } from "@/components/sections/Requirements";
import { site } from "@/config/site";
import { getCar, getCars } from "@/lib/catalog";
import { pageMetadata } from "@/lib/seo";

const carParam = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

/**
 * /book?car=<car> (2026-12-01): the booking page with the car chosen from its page or the
 * fleet; /book alone starts on the first car. It is the same page as /book/<car>, so that is
 * its canonical address.
 */
export async function generateMetadata({ searchParams }: PageProps<"/book">): Promise<Metadata> {
  const car = (await getCar(carParam((await searchParams).car) ?? "")) ?? (await getCars())[0];

  return pageMetadata({
    title: `Book a Car in ${site.location.city}, ${site.location.region}`,
    description: `Choose your car, check your dates and see the total with tax in ${site.location.city}, Long Island. Nothing is charged with the request.`,
    path: car ? `/book/${car.slug}` : "/book",
  });
}

export default function BookIndex({ searchParams }: PageProps<"/book">) {
  return (
    <main id="top" className="flex-1 bg-surface/50">
      <Suspense fallback={<div className="container-site min-h-[60rem] pt-6" />}>
        <BookQueryContent searchParams={searchParams} />
      </Suspense>

      <div className="bg-page pb-4">
        <Requirements />
        <Faq />
      </div>
    </main>
  );
}

async function BookQueryContent({ searchParams }: Pick<PageProps<"/book">, "searchParams">) {
  const slug = carParam((await searchParams).car);
  return <BookContent slug={slug} urlStyle="query" />;
}
