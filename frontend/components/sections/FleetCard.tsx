import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";
import { FillPicture } from "@/components/ui/ArtImage";
import { DepositBadge } from "@/components/ui/DepositBadge";
import { ArrowRightIcon } from "@/components/ui/icons";
import { SpecGlyph } from "@/components/ui/spec-icons";
import { bookPath, carPath, type Car } from "@/config/cars";
import type { DepositMode } from "@/config/terms";

/**
 * One car of the fleet (2026-12-01): its first photo, name, price, miles and deposit, the four
 * specs, and the way to its page and to booking. On the home page's "Our Cars" and on /fleet.
 * The photo is the car's first: the whole car, never the hero's front three-quarter from the
 * right (the Hellcat's first photo is the front left).
 */
export function FleetCard({
  car,
  depositMode,
  headingLevel = "h3",
}: {
  car: Car;
  depositMode: DepositMode;
  headingLevel?: "h2" | "h3";
}) {
  const Heading = headingLevel;
  const photo = car.gallery[0];

  return (
    <article
      aria-label={car.fullName}
      className="flex flex-col overflow-hidden rounded-card border border-line bg-card shadow-card"
    >
      <Link href={carPath(car)} className="group relative block aspect-[16/10] overflow-hidden bg-surface" tabIndex={-1} aria-hidden="true">
        {photo && (
          <FillPicture
            src={photo.src}
            alt=""
            sizes="(min-width: 80rem) 40rem, (min-width: 48rem) 50vw, 100vw"
            className="object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        )}
      </Link>

      <div className="flex flex-1 flex-col p-5 xl:p-7">
        <p className="text-[0.625rem] font-semibold tracking-[0.12em] text-ink-soft uppercase">{car.category}</p>
        <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <Heading className="text-lg font-bold tracking-[-0.03em] xl:text-[1.375rem]">
            <Link href={carPath(car)} className="hover:text-brand-deep">
              {car.name}
            </Link>
          </Heading>
          <p className="text-xs font-medium whitespace-nowrap text-ink-soft">
            <span className="font-display text-[1.25rem] font-bold tracking-[-0.02em] text-brand xl:text-[1.625rem]">
              ${car.pricePerDay}
            </span>
            {/* brand-deep, not brand: at this size the lighter blue fails AA contrast. */}
            <span className="text-[0.8125rem] text-brand-deep xl:text-[0.9375rem]">/day</span>
          </p>
        </div>
        <p className="mt-1 text-xs text-muted xl:text-sm">{car.fullName}</p>

        {/* A div: the badge is a paragraph of its own. */}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[0.8125rem] text-ink-soft">
          <span>{car.milesPerDay.toLocaleString("en-US")} miles a day included</span>
          {depositMode === "hold" && <DepositBadge amountUsd={car.depositUsd} />}
        </div>

        <dl className="mt-5 grid grid-cols-4 border-t border-line pt-5">
          {car.specs.slice(0, 4).map((spec) => (
            <div
              key={spec.label}
              className="flex flex-col border-line not-first:border-l not-first:pl-3 xl:not-first:pl-4"
            >
              <SpecGlyph name={spec.icon} className="text-2xl text-ink xl:text-[1.75rem]" />
              {/* dt/dd order is label then value for assistive tech; visually the value comes first. */}
              <dt className="order-2 mt-1 text-[0.6875rem] text-muted xl:text-xs">{spec.label}</dt>
              <dd className="order-1 mt-2.5 text-[0.8125rem] font-medium text-ink-soft xl:text-sm">{spec.value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-auto grid grid-cols-2 gap-3 pt-6">
          <Link href={carPath(car)} className={buttonClasses({ variant: "outline", size: "md", block: true })}>
            View car
          </Link>
          <Link href={bookPath(car)} className={buttonClasses({ size: "md", block: true })}>
            Book
            <ArrowRightIcon className="text-base" />
          </Link>
        </div>
      </div>
    </article>
  );
}
