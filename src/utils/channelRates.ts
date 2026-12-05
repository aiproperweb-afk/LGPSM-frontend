/** Prices per guest, before GST, for each way of inviting (mirrors Backend services/channelPricing.ts) */
export interface ChannelRates { email: number; whatsapp: number; all: number; card: number }

export const RATE_FIELDS: { key: keyof ChannelRates; label: string }[] = [
  { key: "email", label: "Email" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "all", label: "Email + WhatsApp" },
  { key: "card", label: "Printed card" },
];

export const DEFAULT_RATES: ChannelRates = { email: 3, whatsapp: 4, all: 5, card: 3 };
export const MAX_RATE = 20;

export function ratesProblem(r: ChannelRates): string | null {
  if (RATE_FIELDS.some(({ key }) => !Number.isFinite(r[key]) || r[key] < 0 || r[key] > MAX_RATE)) return `Each price must be from 0 to ${MAX_RATE}.`;
  const free = r.email === 0 && r.whatsapp === 0 && r.all === 0;
  if (!free && (r.all <= r.email || r.all <= r.whatsapp)) return "Email + WhatsApp must cost more than Email alone and more than WhatsApp alone.";
  return null;
}

export const ratesLine = (r: ChannelRates, money: (n: number) => string): string => RATE_FIELDS.map(({ key, label }) => `${label} ${money(r[key])}`).join(" · ");

export type SendKind = "EMAIL" | "WHATSAPP" | "BOTH" | "CARDS";
export const KIND_LABEL: Record<SendKind, string> = { EMAIL: "Email", WHATSAPP: "WhatsApp", BOTH: "Email + WhatsApp", CARDS: "Printed card" };
export const rateFor = (r: ChannelRates, kind: SendKind): number => (kind === "EMAIL" ? r.email : kind === "WHATSAPP" ? r.whatsapp : kind === "BOTH" ? r.all : r.card);

interface NoteQuote {
  pricingModel?: "SINGLE" | "CHANNEL";
  rate: number | null;
  rates?: ChannelRates | null;
  invitees: number;
  total: number;
  gstPercent: number;
  payable: boolean;
  alreadyPaid: number;
  whatsappUnavailable?: boolean;
  organizerName?: string;
}

/**
 * What the send window says about money for the chosen channel, from the server's quote. null = say nothing (an event under the earlier
 * rules with nothing to charge).
 */
export function billNoteFor(q: NoteQuote, kind: SendKind, admin: boolean, money: (n: number) => string): string | null {
  const channel = q.pricingModel === "CHANNEL";
  const noWhatsApp = "WhatsApp is not set up on the server yet, so no WhatsApp message will go out";
  if (q.whatsappUnavailable && !q.payable) return `${noWhatsApp} and nothing is charged for it.`;
  if (!channel && kind === "EMAIL") return null;
  if (q.rate === null) return "No price is set for this event, so there is nothing to pay.";
  // asked for both while WhatsApp cannot go out: what is charged is the email, at the email price
  const charged: SendKind = q.whatsappUnavailable && kind === "BOTH" ? "EMAIL" : kind;
  const price = channel && q.rates ? `${KIND_LABEL[charged]}: ${money(rateFor(q.rates, charged))} per ${kind === "CARDS" ? "card" : "guest"} + ${q.gstPercent}% GST. ` : "";
  const what = kind === "CARDS" ? "card" : "guest";
  const count = `${q.invitees} ${what}${q.invitees === 1 ? "" : "s"}`;
  const paidAlready = q.alreadyPaid > 0 ? ` ${q.alreadyPaid} already paid for.` : "";
  const warning = q.whatsappUnavailable ? ` ${noWhatsApp}${kind === "BOTH" ? "; only the email is charged" : ""}.` : "";
  if (!q.payable) return `${price}There is nothing more to pay for these guests.`;
  if (admin) return `${price}This is charged to ${q.organizerName || "the organizer"}: ${money(q.total)} (including ${q.gstPercent}% GST) for ${count}.${paidAlready}${warning}`;
  return `${price}Next you will pay ${money(q.total)} (including ${q.gstPercent}% GST) for ${count}.${paidAlready}${warning}`;
}
