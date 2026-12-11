import { cacheLife } from "next/cache";
import { cars as configCars, shownCars, type Car, type CarDetail, type CarImage, type CarSpec, type SpecIcon } from "@/config/cars";
import { isHiddenCar } from "@/config/hidden-cars";
import { depositDefaults, type DepositMode } from "@/config/terms";

/**
 * The fleet as the site shows it (2026-12-01): every active car from the API (GET /api/cars),
 * where the owner adds and edits cars in the admin panel, so a new car, a new price or a new
 * photo reaches the site within a minute or two without a deploy. Server-side only.
 *
 * The server reaches the API at API_INTERNAL_URL (in Docker, the container's own address)
 * or else at NEXT_PUBLIC_API_URL. With neither, or while the API is unreachable (also
 * during `next build` in Docker), the cars in config/cars.ts are shown.
 */
const SERVER_API_URL = (process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL)?.replace(/\/+$/, "");

type ApiCar = Partial<Omit<Car, "currency">> & { slug: string };

const SPEC_ICONS: SpecIcon[] = ["horsepower", "acceleration", "topSpeed", "seats", "engine", "drivetrain", "transmission"];

export async function getCars(): Promise<Car[]> {
  "use cache";
  // Refreshed in the background about once a minute; see the cacheLife docs.
  cacheLife("minutes");

  const fromApi = await fetchCars();
  // Without the API, the config's cars minus those taken off the site (config/hidden-cars.ts).
  return fromApi ?? shownCars;
}

/** One car by its booking address (`slug`), or undefined. */
export async function getCar(slug: string): Promise<Car | undefined> {
  return (await getCars()).find((car) => car.slug === slug);
}

/** One car by its page address (/<pageSlug>/rental), or undefined. */
export async function getCarByPage(pageSlug: string): Promise<Car | undefined> {
  return (await getCars()).find((car) => car.pageSlug === pageSlug);
}

/** The API's cars, each checked and completed from its config twin; null when it can't be read. */
async function fetchCars(): Promise<Car[] | null> {
  if (!SERVER_API_URL) return null;

  try {
    const response = await fetch(`${SERVER_API_URL}/cars`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { data } = (await response.json()) as { data: ApiCar[] };
    if (!Array.isArray(data)) throw new Error("no car list");

    // A car hidden in config/hidden-cars.ts stays off the site even if the panel shows it
    // again: its pages redirect to /fleet (next.config.ts), so a card would lead nowhere.
    return data
      .map(toCar)
      .filter((car): car is Car => car !== null)
      .filter((car) => !isHiddenCar(car));
  } catch (error) {
    console.warn(`Cars from the API are unavailable, showing the config: ${String(error)}`);
    return null;
  }
}

const positive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
const nonNegative = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const text = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

/**
 * An API car as the site uses it. A field the API leaves out or sends broken comes from the
 * same car in config/cars.ts, or else from the Hellcat's terms; a car without a name, price or
 * photo is left out rather than shown half empty.
 */
function toCar(api: ApiCar): Car | null {
  const twin = configCars.find((car) => car.slug === api.slug);
  const base = twin ?? configCars[0];

  const gallery = Array.isArray(api.gallery)
    ? api.gallery.filter((image): image is CarImage => !!image && text(image.src)).map((image) => ({ ...image, alt: image.alt ?? "" }))
    : [];
  const specs = Array.isArray(api.specs)
    ? api.specs.filter((spec): spec is CarSpec => !!spec && SPEC_ICONS.includes(spec.icon) && text(spec.value) && text(spec.label))
    : [];
  const details = Array.isArray(api.details)
    ? api.details.filter((detail): detail is CarDetail => !!detail && text(detail.label) && text(detail.value))
    : [];
  const highlights = Array.isArray(api.highlights) ? api.highlights.filter(text) : [];

  const name = text(api.name) ? api.name : twin?.name;
  const pricePerDay = positive(api.pricePerDay) ? api.pricePerDay : twin?.pricePerDay;
  const photos = gallery.length ? gallery : (twin?.gallery ?? []);
  if (!name || !pricePerDay || !photos.length) return null;

  return {
    slug: api.slug,
    pageSlug: text(api.pageSlug) ? api.pageSlug : (twin?.pageSlug ?? api.slug),
    name,
    fullName: text(api.fullName) ? api.fullName : (twin?.fullName ?? name),
    year: positive(api.year) ? api.year : twin?.year,
    category: text(api.category) ? api.category : (twin?.category ?? ""),
    description: text(api.description) ? api.description : (twin?.description ?? ""),
    pricePerDay,
    currency: "USD",
    depositUsd: positive(api.depositUsd) ? api.depositUsd : (twin?.depositUsd ?? depositDefaults.amountUsd),
    milesPerDay: positive(api.milesPerDay) ? api.milesPerDay : base.milesPerDay,
    extraMileUsd: nonNegative(api.extraMileUsd) ? api.extraMileUsd : base.extraMileUsd,
    lateFeePerHourUsd: nonNegative(api.lateFeePerHourUsd) ? api.lateFeePerHourUsd : base.lateFeePerHourUsd,
    minAge: positive(api.minAge) ? api.minAge : base.minAge,
    insurance: text(api.insurance) ? api.insurance : base.insurance,
    specs: specs.length ? specs : (twin?.specs ?? []),
    details: details.length ? details : (twin?.details ?? []),
    highlights: highlights.length ? highlights : (twin?.highlights ?? []),
    gallery: photos,
  };
}

/**
 * What the API says about deposits: the mode, a hold on the card (the default, since 2026-11-10)
 * or the old charge. The amount is each car's own since 2026-12-01 (Car.depositUsd). (The API
 * also returns an Instagram link from there; the site ignores it since 2026-10-23: social links
 * live in site.social.)
 */
export type SiteSettings = { depositMode: DepositMode };

export async function getSiteSettings(): Promise<SiteSettings> {
  "use cache";
  cacheLife("minutes");

  const fallback: SiteSettings = { depositMode: depositDefaults.mode };
  if (!SERVER_API_URL) return fallback;

  try {
    const response = await fetch(`${SERVER_API_URL}/settings`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = (await response.json()) as Partial<SiteSettings>;
    return {
      depositMode: data.depositMode === "charge" || data.depositMode === "hold" ? data.depositMode : fallback.depositMode,
    };
  } catch (error) {
    console.warn(`Settings from the API are unavailable, using the config: ${String(error)}`);
    return fallback;
  }
}

/**
 * The car the site leads with: the Hellcat (the first car in config/cars.ts), which the hero,
 * the area pages and the service pages are written about; the API's first car if it is gone.
 */
export async function getFeaturedCar(): Promise<Car | undefined> {
  const fleet = await getCars();
  return fleet.find((car) => car.slug === configCars[0].slug) ?? fleet[0];
}
