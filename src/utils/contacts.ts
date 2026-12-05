/** Choosing a person from the device's contacts (the browser's Contact Picker), for the fields that ask for a mobile number */
export interface PickedContact { name: string; phone: string; email: string }

interface ContactsApi {
  select(properties: string[], options?: { multiple?: boolean }): Promise<{ name?: string[]; tel?: string[]; email?: string[] }[]>;
  getProperties?(): Promise<string[]>;
}

export const CONTACTS_UNSUPPORTED = "This browser cannot open your contacts. It works in Chrome on an Android phone; on a computer, type the number.";

/** The last 10 digits: a saved "+91 98765 43210" or "098765 43210" fills the field as 9876543210 */
export function toContact(raw: { name?: string[]; tel?: string[]; email?: string[] }): PickedContact {
  const digits = (raw.tel?.[0] || "").replace(/\D/g, "");
  return { name: (raw.name?.[0] || "").trim(), phone: digits.slice(-10), email: (raw.email?.[0] || "").trim() };
}

/** null when the person closed the contacts without choosing; throws with a message to show when the contacts cannot be opened */
export async function pickContact(api: ContactsApi | undefined = (globalThis.navigator as unknown as { contacts?: ContactsApi } | undefined)?.contacts): Promise<PickedContact | null> {
  if (!api?.select) throw new Error(CONTACTS_UNSUPPORTED);
  try {
    const supported = api.getProperties ? await api.getProperties() : ["name", "tel"];
    const [chosen] = await api.select(["name", "tel", "email"].filter((p) => supported.includes(p)), { multiple: false });
    return chosen ? toContact(chosen) : null;
  } catch (err) {
    if ((err as { name?: string })?.name === "AbortError") return null;
    throw new Error("Your contacts could not be opened. Type the number instead.");
  }
}
