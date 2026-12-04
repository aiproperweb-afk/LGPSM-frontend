"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Floating Eventron button available on every dashboard page, routing directly to `/events/assistant`.
 */
export default function EventronLauncher() {
  const pathname = usePathname();

  if (pathname === "/events/assistant" || /^\/admin\/pages\/[^/]+\/edit$/.test(pathname || "")) {
    return null;
  }

  return (
    <Link
      href="/events/assistant"
      aria-label="Open Eventron AI assistant"
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 rounded-full bg-[#000B2C] hover:bg-[#1747C9] text-white pl-2.5 pr-4 py-2 shadow-[0_10px_30px_rgba(0,11,44,0.28)] border border-white/15 transition-all cursor-pointer"
    >
      <Image src="/images/branding/assistant-mark.svg?v=3" alt="" aria-hidden width={32} height={32} unoptimized className="shrink-0 select-none" />
      <span className="text-sm font-semibold tracking-tight">Ask Eventron</span>
    </Link>
  );
}
