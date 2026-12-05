"use client";

import { useEffect, useState } from "react";
import { API_BASE_URL } from "@/services/apiClient";
import { DEFAULT_RATES, RATE_FIELDS, type ChannelRates } from "@/utils/channelRates";

type Pricing = { channelRates: ChannelRates; gstPercent: number };
const DEFAULTS: Pricing = { channelRates: DEFAULT_RATES, gstPercent: 18 };

// asked once for all the figures on the page; a failure keeps the defaults and is asked again on the next visit
let asked: Promise<Pricing | null> | null = null;
const read = () =>
  (asked ??= fetch(`${API_BASE_URL}/api/v1/settings/public-pricing`)
    .then((r) => (r.ok ? r.json() : null))
    .then((body) => (body?.data?.channelRates ? (body.data as Pricing) : null))
    .catch(() => null)
    .then((pricing) => { if (!pricing) asked = null; return pricing; }));

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export type PriceFigure = "email" | "others" | "exampleLine" | "gstLabel" | "subtotal" | "gst" | "total";

/** One figure of the public pricing section, from the platform's live prices */
export default function LivePricing({ figure, guests = 0 }: { figure: PriceFigure; guests?: number }) {
  const [{ channelRates: rates, gstPercent }, setPricing] = useState(DEFAULTS);
  useEffect(() => {
    let live = true;
    read().then((p) => { if (live && p) setPricing(p); });
    return () => { live = false; };
  }, []);
  const subtotal = guests * rates.email;
  const gst = (subtotal * gstPercent) / 100;
  const text: Record<PriceFigure, string> = {
    email: `₹${rates.email}`,
    others: RATE_FIELDS.slice(1).map((f) => `${f.label} ₹${rates[f.key]}`).join(" · "),
    exampleLine: `${guests} guests by email × ₹${rates.email}`,
    gstLabel: `GST (${gstPercent}%)`,
    subtotal: inr(subtotal),
    gst: inr(gst),
    total: inr(subtotal + gst),
  };
  return <>{text[figure]}</>;
}
