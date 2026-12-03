// "Who can check in": one choice instead of three checkboxes. It maps onto the event's three RSVP flags, which the server
// enforces at the door (checkIn.service.validateInviteeEligibility): a guest who declined is refused unless `allowDeclined`; a
// guest who has not answered is refused unless `allowNotResponded` or `allowAllInvited`.

export type CheckInPolicy = "ACCEPTED_ONLY" | "ALL_INVITED" | "EVERYONE";

export interface PolicyFlags { allowAllInvited: boolean; allowNotResponded: boolean; allowDeclined: boolean }
export interface PolicyFeatures { acceptInvitedAttendees: boolean; chooseNotRespondedInvitees: boolean; chooseRSVPDeclinedInvitees: boolean }

export const POLICY_FLAGS: Record<CheckInPolicy, PolicyFlags> = {
  ACCEPTED_ONLY: { allowAllInvited: false, allowNotResponded: false, allowDeclined: false },
  ALL_INVITED: { allowAllInvited: true, allowNotResponded: true, allowDeclined: false },
  EVERYONE: { allowAllInvited: true, allowNotResponded: true, allowDeclined: true },
};

export const POLICY_LABEL: Record<CheckInPolicy, string> = {
  ACCEPTED_ONLY: "Only guests who accepted",
  ALL_INVITED: "All invited guests (except those who declined)",
  EVERYONE: "Everyone invited, including those who declined",
};

/** The choices the platform settings allow. "Only guests who accepted" is always available. */
export function policyOptions(f: PolicyFeatures): CheckInPolicy[] {
  const out: CheckInPolicy[] = ["ACCEPTED_ONLY"];
  // "all invited" also covers guests who have not answered, so either platform setting offers it
  if (f.acceptInvitedAttendees || f.chooseNotRespondedInvitees) out.push("ALL_INVITED");
  if (f.acceptInvitedAttendees && f.chooseRSVPDeclinedInvitees) out.push("EVERYONE");
  return out;
}

/** Which choice the saved flags correspond to (older events with other combinations fall to the closest one that is no more permissive). */
export function policyOf(flags: PolicyFlags): CheckInPolicy {
  if (flags.allowDeclined && flags.allowAllInvited) return "EVERYONE";
  // events saved with only `allowNotResponded` admit the same guests as "all invited"
  if (flags.allowAllInvited || flags.allowNotResponded) return "ALL_INVITED";
  return "ACCEPTED_ONLY";
}
