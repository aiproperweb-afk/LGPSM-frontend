"use client";

import React, { useState } from "react";
import PhoneInput, { PhoneNote } from "@/components/common/PhoneInput";
import { pickContact, type PickedContact } from "@/utils/contacts";

type Props = Omit<React.ComponentProps<typeof PhoneInput>, "onNote"> & {
  /** the chosen contact's other details, for the form to fill in what is still empty */
  onPicked?: (contact: PickedContact) => void;
};

/** A mobile number field with a contacts button, as in the app: choosing a person fills in their number */
export default function ContactPhoneInput({ onPicked, className = "", ...props }: Props) {
  const [typing, setTyping] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const choose = async () => {
    setProblem(null);
    try {
      const contact = await pickContact();
      if (!contact) return;
      if (contact.phone) props.onValueChange(contact.phone);
      onPicked?.(contact);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "Your contacts could not be opened.");
    }
  };
  return (
    <>
      <div className="relative">
        <PhoneInput {...props} onNote={setTyping} className={`${className} !pr-12`} />
        <button type="button" onClick={choose} disabled={props.disabled} aria-label="Choose from contacts" title="Choose from contacts" className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded text-[#4B4F52] hover:text-[#1F65FF] cursor-pointer disabled:opacity-40">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="5" y="3" width="15" height="18" rx="2" />
            <path d="M3 8h4M3 12h4M3 16h4" />
            <circle cx="13" cy="10" r="2.5" />
            <path d="M9 17c.7-2 2.2-3 4-3s3.3 1 4 3" />
          </svg>
        </button>
      </div>
      <PhoneNote message={typing ?? problem} />
    </>
  );
}
