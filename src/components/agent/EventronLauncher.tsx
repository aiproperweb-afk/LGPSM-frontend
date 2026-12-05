"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import LumiMark from "@/components/agent/LumiMark";

/**
 * Floating Lumi button available on every dashboard page, routing directly to `/events/assistant`.
 */
export default function EventronLauncher() {
  const pathname = usePathname();

  if (pathname === "/events/assistant" || /^\/admin\/pages\/[^/]+\/edit$/.test(pathname || "")) {
    return null;
  }

  return (
    <Link
      href="/events/assistant"
      aria-label="Open Lumi AI assistant"
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 rounded-full bg-[#2b56ff] hover:bg-[#5e7eff] text-white pl-2.5 pr-2.5 sm:pr-4 py-2 shadow-[0_10px_30px_rgba(0,11,44,0.28)] border border-white/15 transition-all cursor-pointer"
    >
      <span className="flex size-9 items-center justify-center rounded-full bg-white"><LumiMark size={30} /></span>
      {/* on a phone only the flower shows, so it covers less of the page */}
      <span className="hidden sm:inline text-sm font-semibold tracking-tight">Create with Lumi</span>
    </Link>
  );
}
