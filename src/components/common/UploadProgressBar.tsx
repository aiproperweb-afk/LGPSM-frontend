"use client";

import React from "react";
import { useExcelLoading } from "@/hooks/useExcelLoading";

/** The loading bar of the Excel file being read or uploaded; nothing once it is done */
export default function UploadProgressBar({ className = "" }: { className?: string }) {
  const { loading, name } = useExcelLoading();
  if (!loading) return null;
  return (
    <div className={`w-full ${className}`}>
      <p className="mb-1 text-xs text-[#4B4F52] break-words" role="status">Loading {name || "Excel file"}…</p>
      <div role="progressbar" aria-label="Loading Excel file" className="h-2.5 w-full overflow-hidden rounded-full bg-[#E0E0E0]">
        <div className="h-full loading-straw" />
      </div>
    </div>
  );
}
