/** How an organizer sends invitations: asked at signup (and when an admin adds an organizer); the send screen starts with it. */
export type InvitationChannel = "EMAIL" | "WHATSAPP" | "BOTH";

export const INVITATION_CHANNEL_OPTIONS: { value: InvitationChannel; label: string; hint: string }[] = [
  { value: "BOTH", label: "Email & WhatsApp", hint: "Each guest gets both" },
  { value: "EMAIL", label: "Email", hint: "Invitations by email only" },
  { value: "WHATSAPP", label: "WhatsApp", hint: "Invitations on WhatsApp only" },
];

export const asInvitationChannel = (v: unknown): InvitationChannel => (v === "EMAIL" || v === "WHATSAPP" || v === "BOTH" ? v : "BOTH");

// The channel the person last picked on an event's send screen, kept in this browser so a page reload does not change it
const pickedKey = (eventId: string) => `eventqr:sendChannel:${eventId}`;

export function pickedChannel(eventId: string): InvitationChannel | null {
  try {
    const v = typeof window !== "undefined" ? window.localStorage.getItem(pickedKey(eventId)) : null;
    return v === "EMAIL" || v === "WHATSAPP" || v === "BOTH" ? v : null;
  } catch {
    return null; // storage blocked (private mode): fall back to the organizer's default
  }
}

export function rememberChannel(eventId: string, channel: InvitationChannel): void {
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(pickedKey(eventId), channel);
  } catch {
    /* storage blocked: the pick still holds until the page is reloaded */
  }
}
