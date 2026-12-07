"use client";

import React, { useEffect } from "react";
import { usePathname } from "next/navigation";
import { gsap } from "gsap";

interface SmoothScrollProviderProps {
  children: React.ReactNode;
}

export default function SmoothScrollProvider({ children }: SmoothScrollProviderProps) {
  const pathname = usePathname();

  // Scrollbars are always shown (globals.scss), so nothing has to track scrolling here.

  // A short entrance on route change. It must never hold content back: the page is already visible at the start, the
  // fade is quick, and nothing is staggered (a staggered reveal of dozens of blocks kept the last ones hidden for over a second
  // after every click, before the page data had even arrived). Skipped entirely for people who prefer reduced motion.
  useEffect(() => {
    const mainEl = document.querySelector<HTMLElement>("[data-page-reveal]");
    if (!mainEl) return;

    mainEl.scrollTop = 0;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        mainEl,
        { opacity: 0.6, y: 4 },
        { opacity: 1, y: 0, duration: 0.16, ease: "power1.out", clearProps: "all" }
      );
    });

    return () => ctx.revert();
  }, [pathname]);

  return <>{children}</>;
}
