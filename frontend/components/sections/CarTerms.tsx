import type { Car } from "@/config/cars";
import { site } from "@/config/site";
import { rentalTerms, usd, type DepositMode } from "@/config/terms";

/** The terms that differ between cars, as rows: what each car costs and asks for. */
export function carTermRows(car: Car, depositMode: DepositMode): { label: string; value: string }[] {
  const { lateReturn } = rentalTerms;
  return [
    { label: "Price", value: `${usd(car.pricePerDay)} a day, plus ${rentalTerms.taxRatePercent}% tax` },
    { label: "Miles included", value: `${car.milesPerDay.toLocaleString("en-US")} a day` },
    { label: "Extra miles", value: `${usd(car.extraMileUsd)} a mile` },
    {
      label: "Security deposit",
      value: depositMode === "hold" ? `${usd(car.depositUsd)} refundable hold on your card` : `${usd(car.depositUsd)}, refundable`,
    },
    { label: "Late return", value: `${usd(car.lateFeePerHourUsd)} an hour; over ${lateReturn.fullDayAfterHours} hours counts as a day` },
    { label: "Driver", value: `${car.minAge}+ with a valid license` },
    { label: "Insurance", value: car.insurance },
  ];
}

/**
 * One car's terms as a two-column table (its page). /rental-terms has the same rows for every
 * car side by side (FleetTermsTable).
 */
export function CarTerms({ car, depositMode }: { car: Car; depositMode: DepositMode }) {
  return (
    <div className="overflow-hidden rounded-card border border-line bg-card">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Rental terms for the {car.name}</caption>
        <tbody>
          {carTermRows(car, depositMode).map((row) => (
            <tr key={row.label} className="border-line not-last:border-b">
              <th scope="row" className="w-[40%] bg-surface/60 px-4 py-3 align-top font-medium text-ink-soft sm:w-[32%] sm:px-5">
                {row.label}
              </th>
              <td className="px-4 py-3 text-ink sm:px-5">{row.value}</td>
            </tr>
          ))}
          <tr>
            <th scope="row" className="w-[40%] bg-surface/60 px-4 py-3 align-top font-medium text-ink-soft sm:w-[32%] sm:px-5">
              Delivery
            </th>
            <td className="px-4 py-3 text-ink sm:px-5">
              Free pickup in {site.location.city}, free delivery within {site.booking.delivery.freeRadiusMiles} miles,{" "}
              {usd(site.booking.delivery.feeMinUsd)} to {usd(site.booking.delivery.feeMaxUsd)} farther on Long Island
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Every car's terms side by side: /rental-terms and /fleet. Scrolls sideways on a phone with many cars. */
export function FleetTermsTable({ cars, depositMode }: { cars: Car[]; depositMode: DepositMode }) {
  const rows = cars.map((car) => carTermRows(car, depositMode));
  const labels = rows[0]?.map((row) => row.label) ?? [];

  return (
    <div className="overflow-x-auto rounded-card border border-line bg-card">
      <table className="w-full min-w-[34rem] text-left text-sm">
        <caption className="sr-only">Rental terms by car</caption>
        <thead>
          <tr className="border-b border-line bg-surface/60">
            <th scope="col" className="px-4 py-3 font-medium text-muted sm:px-5">
              <span className="sr-only">Term</span>
            </th>
            {cars.map((car) => (
              <th key={car.slug} scope="col" className="px-4 py-3 font-display font-bold text-ink sm:px-5">
                {car.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((label, index) => (
            <tr key={label} className="border-line not-last:border-b">
              <th scope="row" className="px-4 py-3 align-top font-medium whitespace-nowrap text-ink-soft sm:px-5">
                {label}
              </th>
              {rows.map((carRows, carIndex) => (
                <td key={cars[carIndex].slug} className="px-4 py-3 align-top text-ink sm:px-5">
                  {carRows[index].value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
