import React from "react";
import type { CustomDropdownOption } from "@/components/common/CustomDropdown";

export type Channel = "EMAIL" | "WHATSAPP" | "BOTH";

// The current Gmail and WhatsApp marks (public/icons), used as they are
// eslint-disable-next-line @next/next/no-img-element -- ~1 KB local vector icons
const logo = (name: "gmail" | "whatsapp") => <img src={`/icons/${name}.svg`} alt="" aria-hidden width={16} height={16} className="w-4 h-4 shrink-0" />;

/** How an invitation reaches the guest: the choices of the delivery-channel dropdown (in the send window) */
export const CHANNEL_OPTIONS: CustomDropdownOption[] = [
  { value: "EMAIL", label: "Email", icon: logo("gmail") },
  { value: "WHATSAPP", label: "WhatsApp", icon: logo("whatsapp") },
  { value: "BOTH", label: "All (Email + WhatsApp)", icon: <span className="inline-flex items-center gap-1 shrink-0">{logo("gmail")}{logo("whatsapp")}</span> },
];
