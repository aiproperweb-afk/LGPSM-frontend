import type { EarningsRecord } from "../types/earnings";

/** One row per organizer: the totals of their events, keeping each event's own figures for the row's event picker. */
export function groupByOrganizer(events: EarningsRecord[]): EarningsRecord[] {
  const rows = new Map<string, EarningsRecord>();
  for (const event of events) {
    const row = rows.get(event.organizer);
    if (!row) {
      rows.set(event.organizer, { ...event, id: `org_${event.organizer}`, events: [event] });
      continue;
    }
    if (event.paidAt && (!row.paidAt || event.paidAt > row.paidAt)) { row.paidAt = event.paidAt; row.dateOfPayment = event.dateOfPayment; }
    row.invites += event.invites;
    row.amount += event.amount;
    if (row.rate !== event.rate) row.mixedRates = true;
    row.eventName = `${row.eventName}, ${event.eventName}`;
    row.events!.push(event);
  }
  return Array.from(rows.values());
}

/**
 * The organizer's row as it is shown: the picked event's own figures, or the totals when nothing is picked (or the picked
 * event has left the list, e.g. through the date filter). The row keeps its id, so ticking and hiding still apply to it.
 */
export function showPickedEvent(row: EarningsRecord, pickedId: string | undefined): EarningsRecord {
  const event = row.events?.find((e) => e.id === pickedId);
  if (!event) return row;
  return { ...row, pickedId: event.id, eventName: event.eventName, invites: event.invites, rate: event.rate, mixedRates: false, amount: event.amount };
}

/** Search by organizer or by any of the row's events, whichever event the row is showing. */
export function matchesSearch(row: EarningsRecord, query: string): boolean {
  const q = query.toLowerCase();
  return [row.organizer, row.eventName, ...(row.events?.map((e) => e.eventName) ?? [])].some((text) => text.toLowerCase().includes(q));
}
