import type { Car } from "./cars";
import { site } from "./site";
import { depositDefaults, rentalTerms, usd, type DepositMode } from "./terms";

const { booking, location } = site;

/**
 * Homepage copy. Draft wording: have the client review the FAQ answers before launch.
 * "\n" in step and requirement copy is a deliberate line break taken from the mockups.
 */

export type StepIcon = "calendar" | "message" | "documents" | "deposit";

/** "a and b", "a, b and c". */
const listJoin = (items: string[]) =>
  items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/**
 * One term across the fleet (2026-12-01: each car has its own): the value alone when every car
 * has the same, else "$500 for the Dodge Charger Widebody and $300 for the BMW 330i xDrive".
 */
export function perCar(cars: Car[], value: (car: Car) => string): string {
  const values = cars.map(value);
  if (new Set(values).size <= 1) return values[0] ?? "";
  return listJoin(cars.map((car, index) => `${values[index]} for the ${car.name}`));
}

/** "$300 to $500", or "$500" when every car asks the same. */
export function depositRange(cars: Car[]): string {
  const amounts = cars.length ? cars.map((car) => car.depositUsd) : [depositDefaults.amountUsd];
  const [low, high] = [Math.min(...amounts), Math.max(...amounts)];
  return low === high ? usd(low) : `${usd(low)} to ${usd(high)}`;
}

/** The youngest a driver may be for any car of the fleet. */
export const youngestDriverAge = (cars: Car[]) => (cars.length ? Math.min(...cars.map((car) => car.minAge)) : booking.minDriverAge);

/**
 * The deposit is each car's own (2026-12-01, lib/catalog.ts); the mode, a hold on the card
 * (since 2026-11-10) or the old charge, comes from the API's config.
 */
export const stepsFor = (cars: Car[], mode: DepositMode = depositDefaults.mode): { icon: StepIcon; title: string; text: string }[] => [
  {
    icon: "calendar",
    title: "Pick your dates\nand send a request",
    text: "See the price with tax\nbefore you send it.",
  },
  mode === "hold"
    ? {
        icon: "deposit",
        title: "Save your card\nfor the deposit",
        text: `A ${depositRange(cars)} refundable hold.\nNothing is charged.`,
      }
    : {
        icon: "deposit",
        title: "Pay the\nrefundable deposit",
        text: `${depositRange(cars)} by card locks\nyour dates.`,
      },
  {
    icon: "documents",
    title: "Upload license\nand insurance",
    text: "Two photos, on your\nprivate booking page.",
  },
  {
    icon: "message",
    title: "We confirm,\nyou pay and drive",
    text: "Usually the same day.\nPay before pickup.",
  },
];

/**
 * What people rent a car for (user, 2026-10-16). Each card's button opens the booking page
 * with ?occasion=<slug>, and the request carries it (shown in the admin panel and the emails).
 * The API accepts the same slugs: `rental.occasions` in /backend/config/rental.php. Change both
 * together. `label` is the wording in the booking form's list and on the booking page.
 */
export const occasions = [
  {
    slug: "photoshoot",
    title: "Photoshoots",
    label: "Photoshoot",
    text: "A widebody that makes every frame.",
    cta: "Book for a photoshoot",
  },
  {
    slug: "music-video",
    title: "Music Videos",
    label: "Music video",
    text: "The car that steals the scene in your video.",
    cta: "Book for a music video",
  },
  {
    slug: "wedding",
    title: "Weddings",
    label: "Wedding",
    text: "Arrive in style. We can deliver it to the venue.",
    cta: "Book for a wedding",
  },
  {
    slug: "birthday",
    title: "Birthdays",
    label: "Birthday",
    text: "A day behind the wheel is the gift they remember.",
    cta: "Book for a birthday",
  },
  {
    slug: "prom",
    title: "Prom",
    label: "Prom",
    text: `Make the entrance. An adult ${booking.minDriverAge}+, like a parent, rents and drives.`,
    cta: "Book for prom",
  },
  {
    slug: "event",
    title: "Events & Parties",
    label: "Event or party",
    text: "A showpiece out front for launches and parties.",
    cta: "Book for an event",
  },
] as const;

export type Occasion = (typeof occasions)[number]["slug"];

export const isOccasion = (value: unknown): value is Occasion =>
  occasions.some((occasion) => occasion.slug === value);

export const occasionLabel = (slug: Occasion) => occasions.find((occasion) => occasion.slug === slug)!.label;

/**
 * The contact form's "Occasion" list (user, 2026-10-16): a plain rental, the occasions above,
 * and "Other". The API accepts the same values: `rental.contact_topics` in
 * /backend/config/rental.php. Change both together.
 */
export const contactTopics = [
  { value: "rental", label: "Rental" },
  { value: "photoshoot", label: "Photoshoot" },
  { value: "music-video", label: "Music Video" },
  { value: "wedding", label: "Wedding" },
  { value: "prom", label: "Prom" },
  { value: "birthday", label: "Birthday" },
  { value: "event", label: "Event" },
  { value: "other", label: "Other" },
] as const;

export type ContactTopic = (typeof contactTopics)[number]["value"];

/**
 * The customer's path from request to pickup, as the booking form and the booking page
 * explain it. The booking page (BookingTracker) shows the live state of each step.
 */
export const bookingJourneyFor = (depositUsd: number, mode: DepositMode = depositDefaults.mode): { title: string; text: string }[] => [
  { title: "Send your request", text: "Nothing is charged yet." },
  mode === "hold"
    ? {
        title: `Save your card for the ${usd(depositUsd)} hold`,
        text: `Nothing is charged. It locks your dates; without it they are reserved for ${booking.holdHours} hours. The hold goes on ${depositDefaults.holdHoursBeforePickup} hours before pickup and is released after the return.`,
      }
    : {
        title: `Pay the ${usd(depositUsd)} deposit`,
        text: `Refundable. It locks your dates; without it they are held for ${booking.holdHours} hours.`,
      },
  { title: "Upload license and insurance", text: "Two photos on your private booking page, now or any time before pickup." },
  { title: "We confirm", text: "By email, usually the same day." },
  { title: "Pay for the rental", text: "Online, any time before pickup." },
];

export type RequirementIcon = "age" | "license" | "insurance" | "card";

/** The driver's requirements across the fleet: the youngest age any car allows. */
export const requirementsFor = (cars: Car[]): { icon: RequirementIcon; title: string; text: string }[] => {
  const age = youngestDriverAge(cars);
  const sameAge = new Set(cars.map((car) => car.minAge)).size <= 1;
  return [
    {
      icon: "age",
      title: `${age}+ years`,
      text: sameAge ? `Must be at least ${age} years old.` : `At least ${age}; some cars ask for more.`,
    },
    {
      icon: "license",
      title: "Valid driver’s license",
      text: "Clean and valid license\nrequired.",
    },
    {
      icon: "insurance",
      title: "Full coverage insurance",
      text: "Personal insurance\nor rental coverage.",
    },
    {
      icon: "card",
      title: "Credit card for deposit",
      text: "Major credit card in your name.",
    },
  ];
};

// Answers read their numbers from the cars (each car's price, deposit, miles and fees, from
// the admin panel since 2026-12-01), site.booking and config/terms.ts. /rental-terms states the
// same rules, with a table per car.
export const faqFor = (cars: Car[], mode: DepositMode = depositDefaults.mode): { question: string; answer: string }[] => {
  const hold = mode === "hold";
  const age = perCar(cars, (car) => String(car.minAge));
  const insurance = perCar(cars, (car) => car.insurance.toLowerCase());
  const deposits = perCar(cars, (car) => usd(car.depositUsd));
  const miles = perCar(cars, (car) => `${car.milesPerDay} miles`);
  const threeDays = perCar(cars, (car) => String(3 * car.milesPerDay));
  const extraMile = perCar(cars, (car) => usd(car.extraMileUsd));
  const lateFee = perCar(cars, (car) => usd(car.lateFeePerHourUsd));
  const youngest = youngestDriverAge(cars);
  const all = [
  {
    question: "What are the rental requirements?",
    answer: `You need to be at least ${age} years old, hold a valid driver’s license, carry your own insurance (${insurance}), and have a credit card in the driver’s name.`,
  },
  {
    question: "How do I send my license and insurance?",
    answer: "After you send a booking request, we email you a secure link to upload a photo of your license and your proof of insurance. Only we can see the files. We confirm your dates once we have them, and you bring the license and card at pickup.",
  },
  {
    question: "What does it cost in total?",
    answer: hold
      ? `The daily rate of the car you choose for every 24 hours from your pick-up time (a part of a day counts as a day), plus ${rentalTerms.taxRatePercent}% tax, plus delivery if you are beyond our free delivery area. The security deposit is separate: a refundable hold on your card, not a charge, of ${deposits}.`
      : `The daily rate of the car you choose for every 24 hours from your pick-up time (a part of a day counts as a day), plus ${rentalTerms.taxRatePercent}% tax, plus delivery if you are beyond our free delivery area. The security deposit is separate (${deposits}): it is charged when you request the booking and refunded after the car is returned, minus any extra charges.`,
  },
  ...(hold
    ? [
        {
          question: "How does the security deposit work?",
          answer: `It is a hold on your card, not a charge: ${deposits}. You save your card when you request the booking, and we place the hold ${depositDefaults.holdHoursBeforePickup} hours before pickup. After the car is returned we release it. If something is owed under the Rental Terms, such as tolls, tickets, extra miles, late return, fuel or cleaning, we may use part of the hold and release the rest. Your bank decides how fast a released hold shows as available again.`,
        },
      ]
    : []),
  {
    question: "Can I pick up or get delivery?",
    answer: `Both. Pick your car up in ${location.city}, or have it delivered to your home, hotel or event. Delivery is free within ${booking.delivery.freeRadiusMiles} miles of ${location.city}. Farther drop-offs cost ${usd(booking.delivery.feeMinUsd)} to ${usd(booking.delivery.feeMaxUsd)} depending on distance, and we confirm the fee when we reply to your request. We can deliver to JFK, priced after you book.`,
  },
  {
    question: "Can I rent a car for a photoshoot or music video?",
    // Shoots are quoted per project (user, 2026-10-19); config/services.ts says the same.
    answer: `Yes. Shoots are quoted per project: the price depends on how long you need the car, where you are shooting, and whether it stays parked or drives in frame. Ask for a quote with the details. We can bring the car to your set, free within ${booking.delivery.freeRadiusMiles} miles of ${location.city}.`,
  },
  {
    question: "Can I book a car for a wedding or prom?",
    answer: `Yes. We can deliver it to your venue or your home. The driver must be at least ${age} with a valid license and full coverage insurance, so for prom an adult ${youngest}+, usually a parent, rents the car and drives.`,
  },
  {
    question: "Is there a mileage limit?",
    answer: `Each rental day includes ${miles}, so a three-day rental comes with ${threeDays}. Extra miles are ${extraMile} each, ${hold ? "charged to your card after you return the car" : "taken from your deposit after you return the car"}.`,
  },
  {
    question: "What is the cancellation policy?",
    answer: hold
      ? `Cancel up to ${rentalTerms.cancellation.freeHoursBefore} hours before pickup at no charge. After that the price of ${rentalTerms.cancellation.lateCancellationFeeDays === 1 ? "one rental day" : `${rentalTerms.cancellation.lateCancellationFeeDays} rental days`} is charged to the card you saved, and any hold on it is released.`
      : `Cancel up to ${rentalTerms.cancellation.freeHoursBefore} hours before pickup at no charge. After that the price of ${rentalTerms.cancellation.lateCancellationFeeDays === 1 ? "one rental day" : `${rentalTerms.cancellation.lateCancellationFeeDays} rental days`} is kept from your deposit, and we refund the rest.`,
  },
  {
    question: "What if I return the car late or with less fuel?",
    answer: `Late returns cost ${lateFee} per hour, and more than ${rentalTerms.lateReturn.fullDayAfterHours} hours late counts as a full day. Return the car with the fuel level you got it with, or we charge ${usd(rentalTerms.fuelPerGallonUsd)} per missing gallon.`,
  },
  {
    question: "Who pays for tolls and tickets?",
    answer: `You do. Tolls and tickets from your rental are passed on to you with a ${usd(rentalTerms.tollAndTicketAdminFeeUsd)} processing fee each. Racing, track days, off-road driving and drivers not named on the agreement are not allowed.`,
  },
  ];
  return all;
};
