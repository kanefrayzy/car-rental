import type { TakenPeriod } from "./api";
import { formatTime } from "./time";
import { parseIsoDate } from "./validation";

const FALLBACK = "Those dates are already booked. Try different dates.";

const day = (value: string) =>
  parseIsoDate(value)?.toLocaleDateString("en-US", { month: "short", day: "numeric" }) ?? value;

const moment = (date: string, time: string | null) => (time ? `${day(date)}, ${formatTime(time)}` : day(date));

function period({ fromDate, fromTime, toDate, toTime }: TakenPeriod): string {
  // Closed days have no times: "on Dec 21", "from Dec 21 to Dec 23".
  if (!fromTime && !toTime && fromDate === toDate) return `on ${day(fromDate)}`;
  const tz = fromTime || toTime ? " ET" : "";
  return `from ${moment(fromDate, fromTime)} to ${moment(toDate, toTime)}${tz}`;
}

/**
 * What a refused availability check says: until when the car is taken, so a visitor (and the
 * owner, 2026-12-07) sees it is one period, not the whole calendar.
 * "This car is taken from Dec 7, 8:00 PM to Dec 8, 10:00 AM ET. Choose dates outside it."
 */
export function takenMessage(taken: TakenPeriod[] | undefined): string {
  if (!taken?.length) return FALLBACK;
  const parts = taken.map(period);
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `This car is taken ${list}. Choose dates outside ${parts.length === 1 ? "it" : "them"}.`;
}
