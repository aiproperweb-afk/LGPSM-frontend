export interface EarningsRecord {
  id: string;
  organizer: string;
  eventName: string;
  dateOfPayment: string;
  /** ISO time of the last online payment (dateOfPayment is how it is shown) */
  paidAt?: string | null;
  invites: number;
  /** null when no rate was in force for this event */
  rate: number | null;
  /** set for events priced per channel */
  rates?: import("@/utils/channelRates").ChannelRates;
  /** an organizer's row whose events are charged at different rates */
  mixedRates?: boolean;
  amount: number;
  // ISO start of the event, used for the date-range filter
  eventStart?: string;
  // an organizer's row: the events it adds up
  events?: EarningsRecord[];
  // an organizer's row showing one of those events instead of the totals
  pickedId?: string;
}
