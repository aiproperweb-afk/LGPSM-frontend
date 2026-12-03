type ProfileOf = { organizationType?: string; organizationName?: string } | undefined | null;

/** Organization or individual, as chosen at sign-up; accounts from before that choice are an organization when they have its name */
export const isOrganizationAccount = (user?: { profile?: unknown } | null): boolean => {
  const profile = user?.profile as ProfileOf;
  return (profile?.organizationType ?? (profile?.organizationName ? "ORGANIZATION" : "INDIVIDUAL")) === "ORGANIZATION";
};

/** What to call an organizer: the organization's name, or the person's own name (an individual organizer has no organization) */
export const organizerName = (
  organizer: { fullName?: string; email?: string; profile?: { organizationName?: unknown } | null } | string | null | undefined,
): string => {
  const o = typeof organizer === "object" ? organizer : null;
  const organization = typeof o?.profile?.organizationName === "string" ? o.profile.organizationName.trim() : "";
  return organization || o?.fullName?.trim() || o?.email || "Organizer";
};
