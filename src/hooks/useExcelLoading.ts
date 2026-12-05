"use client";

import { useEffect, useState } from "react";
import { excelLoading, onExcelLoadingChange } from "@/utils/excelLoading";

/** The Excel file loading now, if any */
export function useExcelLoading() {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setName(excelLoading()?.name ?? null);
    const stop = onExcelLoadingChange(read);
    queueMicrotask(read);
    return stop;
  }, []);
  return { loading: name !== null, name: name ?? "" };
}
