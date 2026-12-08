"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { ArrowRightIcon, CalendarIcon, CheckIcon, ChevronDownIcon, PhoneIcon, SpinnerIcon } from "@/components/ui/icons";
import type { Car } from "@/config/cars";
import { bookingJourneyFor, isOccasion, occasionLabel, occasions, type Occasion } from "@/config/content";
import { site } from "@/config/site";
import { priceWithTax, rentalTerms, usd, depositDefaults, type DepositMode } from "@/config/terms";
import { track } from "@/lib/analytics";
import { withAttribution } from "@/lib/attribution";
import { ApiError, bookingPagePath, checkAvailability, isAborted, submitBookingRequest } from "@/lib/api";
import { saveBooking } from "@/lib/savedBooking";
import { takenMessage } from "@/lib/taken";
import { billedDays, formatTime, isTimeSlot, minutesOf, type TimeSlot } from "@/lib/time";
import { useResetOnLeave } from "@/lib/useResetOnLeave";
import { useBusinessNow } from "@/lib/useToday";
import {
  formatDate,
  formatUsPhone,
  parseIsoDate,
  validateContact,
  validateTrip,
  type ContactErrors,
  type ContactValues,
  type Trip,
  type TripErrors,
} from "@/lib/validation";
import { DateField } from "./DateField";
import { DepositBadge } from "@/components/ui/DepositBadge";
import { PriceSummary, type PriceQuote } from "./PriceSummary";
import { TimeField } from "./TimeField";

type Availability =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "available" }
  | { state: "unavailable"; message: string }
  // The check itself failed (timeout, no connection, server error): not a "no", so it does not
  // block the request (the API checks again), and the line offers to try again.
  | { state: "error"; message: string };

/**
 * What the visitor has typed, kept in this browser (localStorage) until the request is sent,
 * so leaving the page, closing the tab or coming back tomorrow loses nothing.
 */
const DRAFT_KEY = "bueno:booking-draft";
type Draft = ContactValues & Trip & { occasion?: Occasion | null; carSlug?: string };

const { defaultTime } = site.booking.hours;
const EMPTY_TRIP: Trip = { pickupDate: "", pickupTime: defaultTime, returnDate: "", returnTime: defaultTime };

/** "Oct 25, 2026, 10:00 AM" */
// New York time, named (owner, 2026-11-10).
const formatMoment = (date: string, time: TimeSlot) => `${formatDate(date)}, ${formatTime(time)} ET`;

function readDraft(): Partial<Draft> {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "{}") as Partial<Draft>;
  } catch {
    return {};
  }
}

function writeDraft(draft: Draft | null) {
  try {
    if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Storage blocked: the form still works, it just isn't remembered.
  }
}

/**
 * The booking request, on its own page (/book and /book/[slug]): the car, dates and times,
 * driver and agreement in one form, with the price and the steps after it beside it.
 * Availability is checked as soon as the trip is complete, and again when the car changes:
 * each car has its own dates, price, miles and deposit (2026-12-01). A sent request opens the
 * customer's booking page, where the deposit and the documents come next. Times are New York
 * time; days are charged per started 24 hours from the pick-up time.
 */
export function BookingForm({
  car,
  cars = [car],
  onCarChange,
  carFromUrl = true,
  depositMode = depositDefaults.mode,
}: {
  car: Car;
  /** The fleet to choose from; one car hides the choice. */
  cars?: Car[];
  onCarChange?: (slug: string) => void;
  /** Whether the address named the car (/book/<car>, /book?car=…); if not, the draft's car is restored. */
  carFromUrl?: boolean;
  depositMode?: DepositMode;
}) {
  const depositUsd = car.depositUsd;
  const router = useRouter();
  const now = useBusinessNow();
  const today = now?.date ?? "";
  const formId = useId();
  const nameRef = useRef<HTMLInputElement>(null);

  const [trip, setTripState] = useState<Trip>(EMPTY_TRIP);
  const [contact, setContact] = useState<ContactValues>({ name: "", phone: "", email: "" });
  const [occasion, setOccasion] = useState<Occasion | null>(null);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [dateErrors, setDateErrors] = useState<TripErrors>({});
  const [contactErrors, setContactErrors] = useState<ContactErrors>({});
  const [termsError, setTermsError] = useState("");
  const [availability, setAvailability] = useState<Availability>({ state: "idle" });
  const [busy, setBusy] = useState(false);
  // Set at once on submit (state is a render late): a double click sends one request.
  const sending = useRef(false);
  const [submitError, setSubmitError] = useState("");
  // Bumped to run the availability check again ("Try again", or back on the page).
  const [recheck, setRecheck] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const [restored, setRestored] = useState(false);
  const checkCount = useRef(0);
  // Analytics (booking funnel steps): where the dates came from, and what was already counted.
  const datesFrom = useRef<"link" | "draft" | "form">("form");
  const countedTrips = useRef(new Set<string>());
  const datesAnswered = useRef(false);
  const detailsInView = useRef(false);
  const detailsCounted = useRef(false);
  // booking_details_view: once, when the visitor reaches Driver details: a tap in one of its
  // fields, or the section half on screen once the dates got their answer.
  const countDetails = (reached: boolean) => {
    if (detailsCounted.current || !reached) return;
    detailsCounted.current = true;
    track("booking_details_view", { car: carSlugRef.current });
  };

  const { pickupDate, pickupTime, returnDate, returnTime } = trip;
  // booking_form_start: the first field the visitor changes, once per visit of the page, with
  // the car chosen then (GA4's own form_start cannot carry it).
  const formStarted = useRef(false);
  const startForm = (event: React.SyntheticEvent) => {
    // Choosing the car is not filling in the form (and the event would name the previous car).
    if (formStarted.current || (event.target as Element).closest("[data-car-picker]")) return;
    formStarted.current = true;
    track("booking_form_start", { car: car.slug, form_id: "booking-form" });
  };
  // The car for events sent from callbacks set up once (the funnel's observers).
  const carSlugRef = useRef(car.slug);
  useEffect(() => {
    carSlugRef.current = car.slug;
  }, [car.slug]);

  // The trip from the hero bar comes in the address (?pickup=…&pickupTime=…&return=…&returnTime=…),
  // and so does the occasion from its card (?occasion=wedding); the rest of an unfinished
  // request comes from this browser's draft.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const draft = readDraft();
    const time = (value: string | null | undefined) => (value && isTimeSlot(value) ? value : defaultTime);
    const fromUrl = parseIsoDate(params.get("pickup") ?? "") && parseIsoDate(params.get("return") ?? "");
    datesFrom.current = fromUrl ? "link" : draft.pickupDate && draft.returnDate ? "draft" : "form";
    // Restoring browser-held state once after mount; there is no server value to match.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTripState(
      fromUrl
        ? {
            pickupDate: params.get("pickup")!,
            pickupTime: time(params.get("pickupTime")),
            returnDate: params.get("return")!,
            returnTime: time(params.get("returnTime")),
          }
        : {
            pickupDate: draft.pickupDate ?? "",
            pickupTime: time(draft.pickupTime),
            returnDate: draft.returnDate ?? "",
            returnTime: time(draft.returnTime),
          },
    );
    setContact({ name: draft.name ?? "", phone: formatUsPhone(draft.phone ?? ""), email: draft.email ?? "" });
    const fromCard = params.get("occasion");
    setOccasion(isOccasion(fromCard) ? fromCard : isOccasion(draft.occasion) ? draft.occasion : null);
    // The car chosen last time, when the address does not name one (/book on its own).
    if (!carFromUrl && draft.carSlug && draft.carSlug !== car.slug && cars.some((item) => item.slug === draft.carSlug)) {
      onCarChange?.(draft.carSlug);
    }
    setRestored(true);
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (restored) writeDraft({ ...trip, ...contact, occasion, carSlug: car.slug });
  }, [restored, trip, contact, occasion, car.slug]);

  // The trip is checkable once it passes the period rules; the minute matters only for today.
  const tripReady = !!now && Object.keys(validateTrip(trip, now)).length === 0;

  // Check availability whenever the trip is complete and valid. Only the latest answer counts.
  useEffect(() => {
    if (!tripReady) {
      // Dates cleared or made invalid: drop any answer still on its way, and stop "Checking…".
      checkCount.current++;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAvailability({ state: "idle" });
      return;
    }

    const id = ++checkCount.current;
    // Cancelled when the dates change again or the page is left; only the latest answer counts.
    const controller = new AbortController();
    setAvailability({ state: "checking" });
    // booking_dates_selected: once per trip, with the answer. No dates or personal data in it.
    const counted = (availability: "available" | "unavailable" | "error") => {
      const key = [car.slug, pickupDate, pickupTime, returnDate, returnTime].join(" ");
      if (countedTrips.current.has(key)) return;
      countedTrips.current.add(key);
      datesAnswered.current = true;
      track("booking_dates_selected", {
        car: car.slug,
        rental_days: billedDays(pickupDate, pickupTime, returnDate, returnTime),
        availability,
        dates_from: datesFrom.current,
      });
      countDetails(detailsInView.current);
    };
    const timer = setTimeout(() => {
      checkAvailability({ carSlug: car.slug, pickupDate, pickupTime, returnDate, returnTime }, { signal: controller.signal })
        .then((result) => {
          if (id !== checkCount.current) return;
          counted(result.available ? "available" : "unavailable");
          setAvailability(
            result.available
              ? { state: "available" }
              : { state: "unavailable", message: takenMessage(result.taken) },
          );
        })
        .catch((error) => {
          if (isAborted(error) || id !== checkCount.current) return;
          counted("error");
          setAvailability({
            state: "error",
            message:
              error instanceof ApiError
                ? error.message
                : `Couldn’t check dates. Try again or call us at ${site.phone.display}.`,
          });
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [car.slug, pickupDate, pickupTime, returnDate, returnTime, tripReady, recheck]);

  // Back on this page after sending (Next keeps it alive) or from the back-forward cache: the
  // button is ready again, and the dates are checked afresh (they may have been taken since).
  useResetOnLeave(() => {
    sending.current = false;
    setBusy(false);
    setRecheck((count) => count + 1);
  });

  /** After a refused submit: the first field that needs attention, in page order, in view and focused. */
  const focusFirstInvalid = () =>
    requestAnimationFrame(() => {
      const target = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
      if (!target) return;
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      target.focus({ preventScroll: true });
    });

  useEffect(() => {
    const section = nameRef.current?.closest("section");
    if (!section) return;
    const focused = () => countDetails(true);
    const observer = new IntersectionObserver(
      (entries) => {
        detailsInView.current = entries[entries.length - 1].isIntersecting;
        countDetails(detailsInView.current && datesAnswered.current);
      },
      { threshold: 0.5 },
    );
    observer.observe(section);
    section.addEventListener("focusin", focused);
    return () => {
      observer.disconnect();
      section.removeEventListener("focusin", focused);
    };
  }, []);

  const setTrip = (next: Partial<Trip>) => {
    datesFrom.current = "form";
    setTripState((current) => ({ ...current, ...next }));
    setDateErrors({});
    setAvailability({ state: "idle" });
    checkCount.current++;
  };

  const days = billedDays(pickupDate, pickupTime, returnDate, returnTime);
  const datesValid = days > 0;
  const rentalUsd = datesValid ? days * car.pricePerDay : 0;
  const { taxUsd, totalUsd } = priceWithTax(rentalUsd);
  const quote: PriceQuote | null = datesValid
    ? {
        days,
        pricePerDay: car.pricePerDay,
        rentalUsd,
        taxRate: rentalTerms.taxRatePercent,
        taxUsd,
        totalUsd,
        depositUsd,
        depositMode,
      }
    : null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending.current || !now) return;

    // The button is never disabled for a missing field: a click shows every problem at once
    // and takes the visitor to the first one (a disabled button reads as a dead click).
    const nextDateErrors = validateTrip(trip, now);
    const nextContactErrors = validateContact(contact);
    setDateErrors(nextDateErrors);
    setContactErrors(nextContactErrors);
    setTermsError(acceptTerms ? "" : "Agree to the Rental Terms to send your request.");
    if (
      Object.keys(nextDateErrors).length ||
      availability.state === "unavailable" ||
      Object.values(nextContactErrors).some(Boolean) ||
      !acceptTerms
    ) {
      focusFirstInvalid();
      return;
    }

    sending.current = true;
    setBusy(true);
    setSubmitError("");
    try {
      const result = await submitBookingRequest({ carSlug: car.slug, ...trip, ...contact, occasion, acceptTerms });
      writeDraft(null);
      saveBooking(result.link);
      track("booking_submit", { car: car.slug, value: totalUsd, currency: "USD", occasion: occasion || undefined, deposit_type: depositMode });
      router.push(withAttribution(bookingPagePath(result.link, { new: "1" })));
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setAvailability({ state: "unavailable", message: error.message });
        focusFirstInvalid();
        return;
      }
      setSubmitError(
        error instanceof ApiError ? error.message : `We couldn’t send your request. Try again or call ${site.phone.display}.`,
      );
    } finally {
      // Also after a successful send: the booking page opens on its own, and a "Sending…" kept
      // until then came back with Back and stayed (2026-10-31).
      sending.current = false;
      setBusy(false);
    }
  };

  const field = (key: keyof ContactValues) => ({
    value: contact[key],
    error: contactErrors[key],
    onChange: (value: string) => {
      // The phone is masked as it is typed: (631) 555-0142.
      setContact((current) => ({ ...current, [key]: key === "phone" ? formatUsPhone(value, current.phone) : value }));
      setContactErrors((current) => ({ ...current, [key]: undefined }));
    },
  });

  const fieldClass = (error?: string) =>
    `h-[3.75rem] rounded-btn-lg border bg-card px-3 sm:px-4 ${error ? "border-danger" : "border-line-strong"}`;
  // Today's passed slots, and on a same-day rental anything not after the pick-up.
  const pickupDisabled = (slot: TimeSlot) => !!now && pickupDate === now.date && minutesOf(slot) <= now.minutes;
  const returnDisabled = (slot: TimeSlot) =>
    returnDate !== "" && returnDate === pickupDate && minutesOf(slot) <= minutesOf(pickupTime);
  const { open, close } = site.booking.hours;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_26rem] xl:gap-12">
      <form
        ref={formRef}
        id="booking-form"
        onSubmit={submit}
        onInputCapture={startForm}
        onChangeCapture={startForm}
        noValidate
        data-clarity-mask="true"
        className="grid gap-4 sm:gap-5"
      >
        {cars.length > 1 ? (
          <CarPicker
            cars={cars}
            value={car.slug}
            depositMode={depositMode}
            onChange={(slug) => {
              if (slug === car.slug) return;
              // The other car has its own dates: the answer for this one no longer counts.
              setAvailability({ state: "idle" });
              checkCount.current++;
              onCarChange?.(slug);
            }}
          />
        ) : (
          <div className="flex items-center gap-4 rounded-card border border-line bg-card p-3 shadow-card lg:hidden">
            <div className="relative aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-btn-lg bg-surface sm:w-32">
              <Image src={carImage(car)} alt="" fill sizes="8rem" className="object-cover" />
            </div>
            <div className="min-w-0">
              <p className="font-display font-bold text-ink">{car.name}</p>
              <p className="mt-0.5 text-[0.8125rem] leading-snug text-muted">{car.fullName}</p>
              <p className="mt-1 text-sm text-muted">
                <span className="font-semibold text-ink">{usd(car.pricePerDay)}</span>/day + tax
              </p>
            </div>
          </div>
        )}

        <FormSection
          number={1}
          title="Choose your dates and times"
          intro={`Pick-up and return from ${formatTime(open)} to ${formatTime(close)}, New York time.`}
        >
          <div className="grid gap-3">
            <TripRow
              dateError={dateErrors.pickupDate}
              timeError={dateErrors.pickupTime}
              date={(errorId) => (
                <DateField
                  label="Pick-up date"
                  value={pickupDate}
                  min={today}
                  invalid={!!dateErrors.pickupDate}
                  describedBy={errorId}
                  onChange={(value) => {
                    const keepReturn = returnDate && value && returnDate >= value;
                    setTrip({ pickupDate: value, returnDate: keepReturn ? returnDate : "" });
                  }}
                  roomyOnPhone
                  className={fieldClass(dateErrors.pickupDate)}
                />
              )}
              time={(errorId) => (
                <TimeField
                  label="Pick-up time"
                  value={pickupTime}
                  isDisabled={pickupDisabled}
                  invalid={!!dateErrors.pickupTime}
                  describedBy={errorId}
                  onChange={(value) => setTrip({ pickupTime: value })}
                  roomyOnPhone
                  className={fieldClass(dateErrors.pickupTime)}
                />
              )}
            />
            <TripRow
              dateError={dateErrors.returnDate}
              timeError={dateErrors.returnTime}
              date={(errorId) => (
                <DateField
                  label="Return date"
                  value={returnDate}
                  min={pickupDate || today}
                  invalid={!!dateErrors.returnDate || availability.state === "unavailable"}
                  describedBy={errorId}
                  onChange={(value) => setTrip({ returnDate: value })}
                  roomyOnPhone
                  className={fieldClass(dateErrors.returnDate)}
                />
              )}
              time={(errorId) => (
                <TimeField
                  label="Return time"
                  value={returnTime}
                  isDisabled={returnDisabled}
                  invalid={!!dateErrors.returnTime}
                  describedBy={errorId}
                  onChange={(value) => setTrip({ returnTime: value })}
                  roomyOnPhone
                  className={fieldClass(dateErrors.returnTime)}
                />
              )}
            />
          </div>
          <AvailabilityLine
            availability={availability}
            days={datesValid ? days : 0}
            onRetry={() => setRecheck((count) => count + 1)}
          />
          {/* Phones and tablets: the total right under the dates (user, 2026-10-25: people from ads
              picked dates and left at Driver details, with the price still further down). The side
              panel shows the same quote from lg up. Free dates only. */}
          {quote && availability.state === "available" && (
            <div className="mt-4 rounded-btn-lg border border-line bg-surface p-4 lg:hidden" data-price-under-dates>
              <PriceSummary quote={quote} />
              <p className="mt-3 flex items-center gap-2 text-[0.8125rem] font-medium text-ink">
                <CheckIcon className="shrink-0 text-sm text-success" />
                Nothing is charged now.
              </p>
            </div>
          )}
          <OccasionField value={occasion} onChange={setOccasion} />
        </FormSection>

        <FormSection number={2} title="Driver details" intro="The person who will drive, as on their license.">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <TextField label="Full name" autoComplete="name" inputRef={nameRef} {...field("name")} />
            </div>
            <TextField
              label="Mobile phone"
              type="tel"
              autoComplete="tel-national"
              placeholder="(631) 555-0142"
              {...field("phone")}
            />
            <TextField label="Email" type="email" autoComplete="email" {...field("email")} />
          </div>
          <p className="mt-3 text-[0.8125rem] text-muted">
            We text and email you about this booking only.
          </p>
        </FormSection>

        <FormSection number={3} title="Review and send">
          {quote ? (
            <PriceSummary quote={quote} className="mb-5 lg:hidden" />
          ) : (
            <p className="mb-5 text-sm text-muted lg:hidden">Choose your dates to see the total.</p>
          )}

          <div className="flex gap-3 rounded-btn-lg border border-line-strong px-4 py-3.5 text-sm leading-relaxed">
            <CheckIcon className="mt-0.5 shrink-0 text-base text-success" />
            <p>
              <span className="font-medium text-ink">Nothing is charged now.</span>{" "}
              {depositMode === "hold"
                ? `Next you save your card for the ${usd(depositUsd)} refundable hold to lock your dates. You can upload your license and insurance now or any time before pickup.`
                : `Next you pay the ${usd(depositUsd)} refundable deposit to lock your dates, and upload your license and insurance.`}
            </p>
          </div>

          <label className="mt-5 flex cursor-pointer items-start gap-3 text-[0.9375rem] text-ink">
            <input
              type="checkbox"
              checked={acceptTerms}
              onChange={(event) => {
                setAcceptTerms(event.target.checked);
                setTermsError("");
              }}
              aria-invalid={!!termsError || undefined}
              aria-describedby={termsError ? `${formId}-terms-error` : undefined}
              className="mt-0.5 size-5 shrink-0 accent-brand-deep"
            />
            <span>
              I agree to the{" "}
              <a
                href="/rental-terms"
                target="_blank"
                rel="noopener"
                className="font-medium text-brand-deep underline underline-offset-2 hover:no-underline"
              >
                Rental Terms
              </a>
              .
            </span>
          </label>
          {termsError && (
            <p id={`${formId}-terms-error`} role="alert" className="mt-1.5 text-[0.8125rem] font-medium text-danger">
              {termsError}
            </p>
          )}

          {submitError && (
            <p role="alert" className="mt-4 rounded-btn-lg bg-danger/5 px-4 py-3 text-sm font-medium text-danger">
              {submitError}
            </p>
          )}

          <Button type="submit" size="lg" block loading={busy} className="mt-6">
            {busy ? "Sending…" : "Send booking request"}
            {!busy && <ArrowRightIcon className="text-lg" />}
          </Button>
          <p className="mt-3 text-center text-[0.8125rem] text-muted">
            Questions first?{" "}
            <a href={site.phone.href} className="font-medium text-brand-deep hover:underline">
              Call or text {site.phone.display}
            </a>
          </p>
        </FormSection>
      </form>

      <aside className="lg:sticky lg:top-[calc(var(--header-h)+1.5rem)]" aria-label="Your booking">
        <div className="overflow-hidden rounded-card border border-line bg-card shadow-card max-lg:hidden">
          <div className="relative aspect-[16/9] bg-surface">
            <Image
              src={carImage(car)}
              alt=""
              fill
              sizes="(min-width: 80rem) 26rem, (min-width: 64rem) 23rem, 100vw"
              className="object-cover"
            />
          </div>
          <div className="p-5 sm:p-6">
            <p className="text-eyebrow font-semibold text-muted uppercase">{car.category}</p>
            <div className="mt-1.5 flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-bold">{car.name}</h2>
              <p className="text-sm whitespace-nowrap text-muted">
                <span className="font-display text-lg font-bold text-ink">{usd(car.pricePerDay)}</span>/day
              </p>
            </div>
            {depositMode === "hold" && <DepositBadge amountUsd={depositUsd} className="mt-2" />}

            <div className="mt-4 flex items-center gap-3 rounded-btn-lg bg-surface px-3.5 py-3 text-sm">
              <CalendarIcon className="shrink-0 text-lg text-brand-deep" />
              {datesValid ? (
                <p className="text-ink">
                  <span className="block font-medium">{formatMoment(pickupDate, pickupTime)}</span>
                  <span className="block font-medium">to {formatMoment(returnDate, returnTime)}</span>
                  <span className="text-muted">
                    {days} {days === 1 ? "day" : "days"}, charged per 24 hours from pick-up
                  </span>
                  {occasion && <span className="block text-muted">Occasion: {occasionLabel(occasion)}</span>}
                </p>
              ) : (
                <p className="text-muted">Choose your dates to see the total.</p>
              )}
            </div>

            {quote && <PriceSummary quote={quote} className="mt-5 max-lg:hidden" />}

            <ul className="mt-5 grid gap-2 border-t border-line pt-5 text-[0.8125rem] text-ink-soft">
              <li className="flex gap-2.5">
                <CheckIcon className="mt-0.5 shrink-0 text-sm text-brand-deep" />
                {datesValid ? (days * car.milesPerDay).toLocaleString("en-US") : car.milesPerDay}{" "}
                miles{datesValid ? "" : " a day"} included, then {usd(car.extraMileUsd)} a mile
              </li>
              <li className="flex gap-2.5">
                <CheckIcon className="mt-0.5 shrink-0 text-sm text-brand-deep" />
                Free pickup in {site.location.city}, free delivery within {site.booking.delivery.freeRadiusMiles} miles
              </li>
              <li className="flex gap-2.5">
                <CheckIcon className="mt-0.5 shrink-0 text-sm text-brand-deep" />
                Driver {car.minAge}+ with a license and {car.insurance.charAt(0).toLowerCase() + car.insurance.slice(1)} insurance
              </li>
            </ul>
          </div>
        </div>

        <div className="rounded-card border border-line bg-card p-5 sm:p-6 lg:mt-5">
          <h2 className="text-base font-bold">What happens next</h2>
          <ol className="mt-4 grid gap-3.5">
            {bookingJourneyFor(depositUsd, depositMode).map((step, index) => (
              <li key={step.title} className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-tint text-xs font-semibold text-brand-deep">
                  {index + 1}
                </span>
                <p className="text-sm leading-snug">
                  <span className="font-medium text-ink">{step.title}</span>
                  <span className="block text-[0.8125rem] text-muted">{step.text}</span>
                </p>
              </li>
            ))}
          </ol>
          <a
            href={site.phone.href}
            className="mt-5 flex items-center gap-2 border-t border-line pt-4 text-sm font-medium text-ink-soft hover:text-brand-deep"
          >
            <PhoneIcon className="text-brand-deep" />
            Call or text {site.phone.display}
          </a>
        </div>
      </aside>
    </div>
  );
}

/**
 * One leg of the trip: date and time side by side, each with its own error message below.
 * The time column is narrow: "10:00 AM" needs little room, the date more.
 */
function TripRow({
  date,
  time,
  dateError,
  timeError,
}: {
  date: (errorId: string | undefined) => ReactNode;
  time: (errorId: string | undefined) => ReactNode;
  dateError?: string;
  timeError?: string;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_8.75rem] gap-3 sm:grid-cols-[minmax(0,1fr)_11rem]">
      <FieldMessage message={dateError}>{date}</FieldMessage>
      <FieldMessage message={timeError}>{time}</FieldMessage>
    </div>
  );
}

/** The three-quarter view, the photo that shows the car best; else its first photo. */
const carImage = (car: Car) =>
  car.gallery.find((image) => image.src.includes("front-three-quarter"))?.src ?? car.gallery[0].src;

/**
 * The choice of car (2026-12-01): a card per car with its photo, price, miles and deposit. Real
 * radio buttons, so the arrow keys move through them and the choice is announced.
 */
function CarPicker({
  cars,
  value,
  depositMode,
  onChange,
}: {
  cars: Car[];
  value: string;
  depositMode: DepositMode;
  onChange: (slug: string) => void;
}) {
  const name = useId();
  return (
    <fieldset className="rounded-card border border-line bg-card p-4 shadow-card sm:p-5" data-car-picker>
      <legend className="sr-only">Choose your car</legend>
      <p aria-hidden="true" className="mb-3 text-sm font-medium text-ink">
        Choose your car
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {cars.map((item) => {
          const checked = item.slug === value;
          return (
            <label
              key={item.slug}
              className={`flex cursor-pointer items-center gap-3 rounded-btn-lg border p-2.5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-brand-deep ${
                checked ? "border-brand-deep bg-tint/60" : "border-line-strong hover:border-brand-deep/50"
              }`}
            >
              <input
                type="radio"
                name={name}
                value={item.slug}
                checked={checked}
                onChange={() => onChange(item.slug)}
                className="sr-only"
              />
              <span className="relative aspect-[16/10] w-24 shrink-0 overflow-hidden rounded-btn bg-surface">
                <Image src={carImage(item)} alt="" fill sizes="6rem" className="object-cover" />
              </span>
              <span className="min-w-0">
                <span className="block font-display text-[0.9375rem] leading-tight font-bold text-ink">{item.name}</span>
                <span className="mt-0.5 block text-[0.8125rem] text-muted">
                  <span className="font-semibold text-ink">{usd(item.pricePerDay)}</span>/day + tax
                </span>
                <span className="mt-0.5 block text-xs text-muted">
                  {item.milesPerDay} mi/day · {usd(item.depositUsd)} {depositMode === "hold" ? "hold" : "deposit"}
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`ml-auto flex size-5 shrink-0 items-center justify-center self-start rounded-full border-2 ${
                  checked ? "border-brand-deep bg-brand-deep text-white" : "border-line-strong"
                }`}
              >
                {checked && <CheckIcon className="text-[0.625rem]" />}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function AvailabilityLine({
  availability,
  days,
  onRetry,
}: {
  availability: Availability;
  days: number;
  onRetry: () => void;
}) {
  // A live region, so screen readers hear the result of the check.
  return (
    <p role="status" className="mt-3.5 flex min-h-6 items-center gap-2 text-sm">
      {availability.state === "checking" && (
        <>
          <SpinnerIcon className="text-base text-muted" />
          <span className="text-muted">Checking availability…</span>
        </>
      )}
      {availability.state === "available" && (
        <>
          <span className="flex size-5 items-center justify-center rounded-full bg-success text-white">
            <CheckIcon className="text-xs" />
          </span>
          <span className="font-medium text-success">
            Available for your dates · {days} {days === 1 ? "day" : "days"}
          </span>
        </>
      )}
      {availability.state === "unavailable" && <span className="font-medium text-danger">{availability.message}</span>}
      {availability.state === "error" && (
        <span className="font-medium text-danger">
          {availability.message}{" "}
          <button
            type="button"
            onClick={onRetry}
            className="font-semibold text-brand-deep underline underline-offset-2 hover:no-underline"
          >
            Try again
          </button>
        </span>
      )}
      {availability.state === "idle" && (
        <span className="text-muted">Choose both dates to check availability.</span>
      )}
    </p>
  );
}

/** What the car is for: optional, chosen already when the visitor came from an Occasions card. */
function OccasionField({ value, onChange }: { value: Occasion | null; onChange: (value: Occasion | null) => void }) {
  const id = useId();
  return (
    <div className="mt-5 border-t border-line pt-5">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        What’s the occasion? <span className="font-normal text-muted">(optional)</span>
      </label>
      <div className="relative mt-1.5">
        <select
          id={id}
          value={value ?? ""}
          onChange={(event) => onChange(isOccasion(event.target.value) ? event.target.value : null)}
          className="block h-12 w-full appearance-none rounded-btn-lg border border-line-strong bg-card pr-11 pl-4 text-base text-ink transition-colors hover:border-brand-deep/50"
        >
          <option value="">No special occasion</option>
          {occasions.map((occasion) => (
            <option key={occasion.slug} value={occasion.slug}>
              {occasion.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm text-muted" />
      </div>
    </div>
  );
}

function FormSection({
  number,
  title,
  intro,
  children,
}: {
  number: number;
  title: string;
  intro?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="rounded-card border border-line bg-card p-5 shadow-card sm:p-7">
      <div className="mb-5 flex items-start gap-3.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-navy font-display text-sm font-bold text-white">
          {number}
        </span>
        <div className="pt-0.5">
          <h2 id={id} className="text-lg leading-tight font-bold">
            {title}
          </h2>
          {intro && <p className="mt-1 text-sm text-muted">{intro}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

/** A field with its error message below, wired up via aria-describedby. */
function FieldMessage({
  message,
  children,
}: {
  message?: string;
  children: (errorId: string | undefined) => ReactNode;
}) {
  const id = useId();
  return (
    <div>
      {children(message ? id : undefined)}
      {message && (
        <p id={id} role="alert" className="mt-1.5 text-[0.8125rem] font-medium text-danger">
          {message}
        </p>
      )}
    </div>
  );
}

function TextField({
  label,
  value,
  error,
  onChange,
  type = "text",
  autoComplete,
  placeholder,
  inputRef,
}: {
  label: string;
  placeholder?: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  type?: "text" | "tel" | "email";
  autoComplete: string;
  inputRef?: React.Ref<HTMLInputElement>;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      <input
        ref={inputRef}
        id={id}
        type={type}
        value={value}
        autoComplete={autoComplete}
        placeholder={placeholder}
        required
        aria-invalid={!!error || undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={`mt-1.5 block h-12 w-full rounded-btn-lg border bg-card px-4 text-base text-ink transition-colors placeholder:text-muted hover:border-brand-deep/50 ${
          error ? "border-danger" : "border-line-strong"
        }`}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-[0.8125rem] font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
