/**
 * The input rules the forms share, written once so every screen says the same thing (and so the server's rules and these stay together).
 * The server checks the same rules again: a form that skips one is still refused there.
 */

/** One space between words, none at the start or end, whatever was typed or pasted */
export const collapseSpaces = (value: string): string => value.replace(/\s+/g, " ").trim();

const PERSON_NAME = /^\p{L}[\p{L}\p{M}.'’-]*(?: \p{L}[\p{L}\p{M}.'’-]*)*$/u;

/** What is wrong with a person's name, or null when it is fine. Letters and single spaces; a dot, apostrophe or hyphen inside a word is allowed. */
export function nameProblem(value: string, label = "Name", min = 2): string | null {
  const v = collapseSpaces(value);
  if (!v) return `${label} is required.`;
  if (v.length < min) return `${label} must be at least ${min} characters.`;
  if (!PERSON_NAME.test(v)) return `${label} can have only letters and single spaces (no numbers or symbols).`;
  return null;
}

export const PASSWORD_HINT = "At least 8 characters, with a capital letter, a small letter, a number and a symbol (like @ or #). No spaces.";

/** The password rules for an account's own password (sign-up, reset, change). Null when the password is fine. */
export function passwordProblem(value: string): string | null {
  if (value.length < 8) return "Password must be at least 8 characters.";
  if (/\s/.test(value)) return "Password cannot have spaces.";
  if (!/[A-Z]/.test(value) || !/[a-z]/.test(value) || !/\d/.test(value) || !/[^A-Za-z0-9\s]/.test(value)) {
    return "Password needs a capital letter, a small letter, a number and a symbol (like @ or #).";
  }
  return null;
}

/** An email address as people type it: no spaces around it, lower case */
export const cleanEmail = (value: string): string => value.trim().toLowerCase();

/** Why this email address cannot be right, or null. Stricter than the browser's check: a real domain with a dot, no spaces. */
export function emailProblem(value: string): string | null {
  const v = cleanEmail(value);
  if (!v) return "Email address is required.";
  if (/\s/.test(v) || !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v)) return "Enter a valid email address, like name@example.com.";
  return null;
}

/** Free text such as an event name or a venue: the extra spaces are tidied, the characters themselves are left alone */
export const tidyText = collapseSpaces;
