"use client";

import { useEffect, useState } from "react";
import { templateService, type TextZone } from "@/services/templateService";

const WAIT_MS = 500;
const RETRY_MS = 5000;

/** The card as the areas draw it now (with sample details), drawn by the server after each change, so it is exactly what guests receive. */
export function useAreaPreview(templateId: string, zones: TextZone[], ready: boolean) {
  const [url, setUrl] = useState<string | null>(null);
  const [drawn, setDrawn] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const wanted = JSON.stringify(zones);

  useEffect(() => {
    if (!ready) return;
    let stale = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(async () => {
      const res = await templateService.previewTextZones(templateId, JSON.parse(wanted) as TextZone[]);
      if (stale) return;
      if (!res.ok) {
        setError(res.message);
        retry = setTimeout(() => setAttempt((n) => n + 1), RETRY_MS);
        return;
      }
      setUrl(URL.createObjectURL(res.blob));
      setDrawn(wanted);
      setError(null);
    }, WAIT_MS);
    return () => { stale = true; clearTimeout(timer); clearTimeout(retry); };
  }, [templateId, wanted, ready, attempt]);

  // each picture is let go once the next one replaces it (and when the window closes)
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  return { url, updating: ready && drawn !== wanted, error };
}
