import { formatDateTime } from "./dateTime.ts";

/** "31 Dec 2026, 04:00 PM": how a payment deadline is shown (the same date and time format as everywhere else) */
export function formatDeadline(value: string): string {
  return formatDateTime(value, "the event ends");
}
