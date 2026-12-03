"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import EventAssistant from "@/components/agent/EventAssistant";

/**
 * Floating Eventron launcher available on every dashboard page, opening Eventron in a slide-over drawer.
 */
export default function EventronLauncher() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (pathname === "/events/assistant" || /^\/admin\/pages\/[^/]+\/edit$/.test(pathname || "")) {
    return null;
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Eventron AI assistant"
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 rounded-full bg-[#000B2C] hover:bg-[#1747C9] text-white pl-2.5 pr-4 py-2 shadow-[0_10px_30px_rgba(0,11,44,0.28)] border border-white/15 transition-all cursor-pointer"
        >
          <Image src="/images/branding/assistant-mark.svg?v=2" alt="" aria-hidden width={32} height={32} unoptimized className="shrink-0 select-none" />
          <span className="text-sm font-semibold tracking-tight">Ask Eventron</span>
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[1px]" role="dialog" aria-modal="true" aria-label="Eventron AI assistant">
          <button type="button" aria-label="Close Eventron" onClick={() => setOpen(false)} className="flex-1 cursor-default" />
          <div className="w-full max-w-2xl h-full bg-white shadow-2xl border-l border-[#E5E7EB] flex flex-col min-h-0">
            <EventAssistant embedded onClose={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
