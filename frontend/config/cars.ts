import { isHiddenCar } from "./hidden-cars";
import { site } from "./site";
import { rentalTerms } from "./terms";

export type SpecIcon = "horsepower" | "acceleration" | "topSpeed" | "seats" | "engine" | "drivetrain" | "transmission";

export type CarSpec = {
  icon: SpecIcon;
  value: string;
  label: string;
};

export type CarImage = {
  /** The gallery frame and thumbnails: a 16:10 crop around the car. */
  src: string;
  /** The full-screen viewer: the whole photo, sharper there than the crop. */
  zoom?: string;
  alt: string;
};

export type CarDetail = { label: string; value: string };

export type Car = {
  /** The booking address (/book/<slug>) and what the API knows the car by. Never changes. */
  slug: string;
  /** The car's page: /<pageSlug>/rental. */
  pageSlug: string;
  /** Short name for headings and cards. */
  name: string;
  /** Full model designation for alt text, metadata and booking summaries. */
  fullName: string;
  year?: number;
  category: string;
  /** A short paragraph for the car's page. Facts only. */
  description: string;
  pricePerDay: number;
  currency: "USD";
  /** The refundable hold for this car (2026-12-01: each car has its own). */
  depositUsd: number;
  milesPerDay: number;
  extraMileUsd: number;
  lateFeePerHourUsd: number;
  minAge: number;
  /** What the driver's own insurance must cover. */
  insurance: string;
  /** The four figures shown in the spec grid, in display order. */
  specs: CarSpec[];
  /** The facts table on the car's page. */
  details: CarDetail[];
  /** What stands out, one line each. */
  highlights: string[];
  /** First image is the default main gallery image and the card photo. */
  gallery: CarImage[];
};

/**
 * The car is a 2023 Dodge Charger SRT Hellcat Widebody Jailbreak.
 * To switch engine variant, change CHARGER_TRIM below; every spec and the full name follow
 * (and change the Hellcat in /backend/database/seeders/CarSeeder.php, which the API serves).
 * The redeye figures are PLACEHOLDER and must be checked before they are used.
 */
const chargerTrims = {
  hellcat: {
    designation: "SRT Hellcat Widebody Jailbreak",
    horsepower: 717,
    torque: "650 lb-ft",
    zeroToSixty: "3.6 s",
    topSpeed: "196 mph",
  },
  redeye: {
    designation: "SRT Hellcat Redeye Widebody Jailbreak",
    horsepower: 807,
    torque: "707 lb-ft",
    zeroToSixty: "3.5 s",
    topSpeed: "203 mph",
  },
} as const;

const CHARGER_TRIM: keyof typeof chargerTrims = "hellcat";

/** The figures of the trim in use, for the Hellcat's own copy (area and service pages). */
export const charger = chargerTrims[CHARGER_TRIM];

/**
 * The Hellcat's terms beyond price, miles and deposit: the extra mile fee and the minimum age
 * (client, 2026-10-14), the late return fee (2026-10-20) and the insurance rule. Every car of
 * the fleet uses them unless the owner sets others (user, 2026-12-01: the BMW the same).
 * The insurance wording itself is still TODO in config/terms.ts (rentalTerms.driver).
 */
const hellcatTerms = {
  extraMileUsd: site.booking.extraMileUsd,
  lateFeePerHourUsd: rentalTerms.lateReturn.perHourUsd,
  minAge: site.booking.minDriverAge,
  insurance: "Full coverage that extends to a rental car",
};

/**
 * The fleet as the site knows it without the API: the cars the site started with. Since
 * 2026-12-01 the site takes the fleet from the API (lib/catalog.ts, GET /api/cars), where the
 * owner adds and edits cars in the admin panel; this list is the fallback while the API cannot
 * be reached (the Docker build, an outage) and the mock API's data. The API's seeder
 * (/backend/database/seeders/CarSeeder.php) has the same two cars: change both together.
 */
export const cars: Car[] = [
  {
    slug: "dodge-charger-widebody",
    // The Hellcat's page is /hellcat/rental (user, 2026-12-01: the address ads were meant for).
    pageSlug: "hellcat",
    name: "Dodge Charger Widebody",
    fullName: `2023 Dodge Charger ${charger.designation}`,
    year: 2023,
    category: "American Muscle",
    description: `A 2023 Dodge Charger ${charger.designation} in silver with a satin black hood, a black roof and red leather inside. ${charger.horsepower} horsepower and ${charger.torque} of torque, 0 to 60 mph in ${charger.zeroToSixty.replace(" s", " seconds")} and a ${charger.topSpeed} top speed, with room for five.`,
    pricePerDay: 499,
    currency: "USD",
    // Confirmed by the client: $499, 110 miles, $3 a mile, 21+ (2026-10-14); $50 an hour late
    // (2026-10-20); the $500 hold (owner, 2026-11-10).
    depositUsd: 500,
    milesPerDay: site.booking.includedMilesPerDay,
    ...hellcatTerms,
    specs: [
      { icon: "horsepower", value: `${charger.horsepower} HP`, label: "Horsepower" },
      { icon: "acceleration", value: charger.zeroToSixty, label: "0–60 mph" },
      { icon: "topSpeed", value: charger.topSpeed, label: "Top speed" },
      { icon: "seats", value: "5 seats", label: "Seating" },
    ],
    details: [
      { label: "Year", value: "2023" },
      { label: "Horsepower", value: `${charger.horsepower} hp` },
      { label: "Torque", value: charger.torque },
      { label: "0 to 60 mph", value: charger.zeroToSixty },
      { label: "Top speed", value: charger.topSpeed },
      { label: "Drivetrain", value: "Rear-wheel drive" },
      { label: "Exterior", value: "Silver, satin black hood, black roof" },
      { label: "Interior", value: "Red leather" },
      { label: "Seats", value: "5" },
    ],
    highlights: [
      "Widebody fender flares",
      "Satin black wheels and red brake calipers",
      "Smoked headlights",
      "Red perforated leather seats",
      "Flat-bottom SRT steering wheel",
    ],
    // Real photos of the car (client, 2026-10-13 and 2026-10-27), cropped by scripts/images.mjs
    // from /design/car. Daylight photos first, then sunset and dusk (user, 2026-10-27: "яркие
    // картинки поставь первыми"). The gallery opens on the whole car from the front left: not a
    // front three-quarter from the right, which is the hero's angle, so on phones the two do not
    // repeat. The first five are the thumbnails; the arrows reach the rest.
    gallery: [
      {
        src: "/images/gallery/charger-left.webp",
        zoom: "/images/gallery/full/charger-left.webp",
        alt: "The whole car from the front left: satin black wheels, red calipers, black roof",
      },
      {
        src: "/images/gallery/charger-front-three-quarter.webp",
        zoom: "/images/gallery/full/charger-front-three-quarter.webp",
        alt: "Freshly washed Charger Widebody from the front three-quarter: black hood, smoked headlights, widebody flares",
      },
      {
        src: "/images/gallery/charger-interior.webp",
        zoom: "/images/gallery/full/charger-interior.webp",
        alt: "Red leather front seats and the SRT steering wheel through the open driver's door",
      },
      {
        src: "/images/gallery/charger-rear-seats.webp",
        zoom: "/images/gallery/full/charger-rear-seats.webp",
        alt: "Red leather rear bench seen through the open rear door",
      },
      {
        src: "/images/gallery/charger-rear.webp",
        zoom: "/images/gallery/full/charger-rear.webp",
        alt: "Rear three-quarter view at sunset with the full-width tail light lit",
      },
      {
        src: "/images/gallery/charger-front.webp",
        zoom: "/images/gallery/full/charger-front.webp",
        alt: "Front of the silver Charger Widebody at dusk, headlights on, black hood",
      },
      {
        src: "/images/gallery/charger-headlights.webp",
        zoom: "/images/gallery/full/charger-headlights.webp",
        alt: "Headlights on at dusk, with the hood scoop and red front side marker",
      },
    ],
  },
  {
    // 2024 BMW 330i xDrive (owner, 2026-12-01: $125 a day + tax, 150 miles a day, $300 hold; the
    // extra mile fee, late fee, minimum age, insurance and delivery are the Hellcat's).
    // Facts only from the dealer's listing (design/car/bmw-330i/listing-facts.md), which gives
    // no horsepower or acceleration figures, so none are shown. Photos: the listing's, which
    // the owner says are his (design/car/bmw-330i/manifest.json).
    slug: "bmw-330i",
    pageSlug: "bmw-330i",
    name: "BMW 330i xDrive",
    fullName: "2024 BMW 330i xDrive",
    year: 2024,
    category: "Sport Sedan",
    description:
      "A 2024 BMW 330i xDrive in Black Sapphire Metallic with a Tacora Red interior. It has the M Sport Package with M Sport brakes and red calipers, 19-inch Jet Black M wheels and Shadowline trim, a 2.0-liter turbocharged four-cylinder, an 8-speed Sport automatic and full-time all-wheel drive. Five seats, a power moonroof and a heated steering wheel.",
    pricePerDay: 125,
    currency: "USD",
    depositUsd: 300,
    milesPerDay: 150,
    // Everything else as the Hellcat (user, 2026-12-01).
    ...hellcatTerms,
    specs: [
      { icon: "engine", value: "2.0L turbo", label: "Engine" },
      { icon: "drivetrain", value: "AWD", label: "Drivetrain" },
      { icon: "transmission", value: "8-speed", label: "Automatic" },
      { icon: "seats", value: "5 seats", label: "Seating" },
    ],
    details: [
      { label: "Year", value: "2024" },
      { label: "Body", value: "4-door sedan" },
      { label: "Engine", value: "2.0L turbocharged 4-cylinder" },
      { label: "Transmission", value: "8-speed Sport automatic" },
      { label: "Drivetrain", value: "Full-time all-wheel drive (xDrive)" },
      { label: "Exterior", value: "Black Sapphire Metallic" },
      { label: "Interior", value: "Tacora Red" },
      { label: "Seats", value: "5" },
      { label: "Fuel economy", value: "24 city / 33 highway mpg (EPA estimate)" },
    ],
    highlights: [
      "M Sport Package and M Sport Package Pro",
      "M Sport brakes with red calipers",
      "19-inch M Double-Spoke Jet Black wheels",
      "Shadowline trim and black mirror caps",
      "Power moonroof",
      "Heated steering wheel and heated seats",
      "Apple CarPlay and Android Auto",
      "Navigation and wireless charging",
    ],
    gallery: [
      ["front-left", "Black Sapphire BMW 330i xDrive from the front left, LED headlights on"],
      ["side", "Side profile of the black BMW 330i with Jet Black M wheels and red brake calipers"],
      ["rear-three-quarter", "Rear three-quarter view of the BMW 330i with its tail lights on"],
      ["dashboard", "Dashboard of the BMW 330i: M steering wheel, curved display, Tacora Red seats"],
      ["front-seats", "Tacora Red front sport seats through the open driver's door"],
      ["rear-seats", "Tacora Red rear bench seen through the open rear door"],
      ["front", "The BMW 330i head on, black kidney grille and LED headlights"],
      ["rear", "The BMW 330i from behind, with two exhaust tips"],
      ["wheel", "19-inch Jet Black M wheel with a red M Sport brake caliper"],
      ["headlight", "Full LED headlight of the BMW 330i"],
      ["moonroof", "Power moonroof above the Tacora Red seats"],
      ["trunk", "Open trunk of the BMW 330i"],
    ].map(([name, alt]) => ({
      src: `/images/gallery/bmw-330i-${name}.webp`,
      zoom: `/images/gallery/full/bmw-330i-${name}.webp`,
      alt,
    })),
  },
];

/**
 * The cars the site shows when it cannot ask the API, and the ones static copy names: `cars`
 * without those taken off the site (config/hidden-cars.ts). `cars` keeps every car, so a
 * booking of a hidden car still finds its name and photo (BookingTracker, the mock API).
 */
export const shownCars: Car[] = cars.filter((car) => !isHiddenCar(car));

/** The car's page on the site. */
export const carPath = (car: Pick<Car, "pageSlug">) => `/${car.pageSlug}/rental`;

/** The booking page with this car chosen. */
export const bookPath = (car: Pick<Car, "slug">) => `/book?car=${car.slug}`;
