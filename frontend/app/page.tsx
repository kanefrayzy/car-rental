import type { Metadata } from "next";
import { BlogTeaser } from "@/components/sections/BlogTeaser";
import { Contact } from "@/components/sections/Contact";
import { CtaBanner } from "@/components/sections/CtaBanner";
import { Faq } from "@/components/sections/Faq";
import { Hero } from "@/components/sections/Hero";
import { HowItWorks } from "@/components/sections/HowItWorks";
import { Occasions } from "@/components/sections/Occasions";
import { Location } from "@/components/sections/Location";
import { Requirements } from "@/components/sections/Requirements";
import { OurCars } from "@/components/sections/OurCars";
import { BusinessJsonLd } from "@/components/seo/BusinessJsonLd";
import { cars, charger } from "@/config/cars";
import { site } from "@/config/site";
import { pageMetadata, siteVerification } from "@/lib/seo";

export const metadata: Metadata = {
  ...pageMetadata({
    title: `Exotic Car Rental in ${site.location.city}, ${site.location.region}`,
    description: `Rent the ${charger.horsepower} hp Dodge Charger Hellcat Widebody or the ${cars[1].name} in ${site.location.city}, NY. Pickup or delivery across Long Island. Book online.`,
    path: "/",
  }),
  verification: siteVerification,
};

// Sections are added here top to bottom as they are built.
export default function Home() {
  return (
    <>
      <BusinessJsonLd />
      <main id="top" className="flex-1">
        <Hero />
        <OurCars />
        <Occasions />
        <HowItWorks />
        <Requirements />
        <Location />
        <Faq />
        <BlogTeaser />
        <Contact />
        <CtaBanner />
      </main>
    </>
  );
}
