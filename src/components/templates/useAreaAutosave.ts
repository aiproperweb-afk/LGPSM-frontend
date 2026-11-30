"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { templateService, type TextZone } from "@/services/templateService";

export type SaveState = "saved" | "pending" | "saving" | "failed";
const WAIT_MS = 600;

/**
 * Saves the text areas shortly after each change. Saves are sent one at a time and always end with the newest areas, so an older answer
 * can never overwrite a newer one. `revision` counts the changes made (0: nothing changed yet).
 */
export function useAreaAutosave(templateId: string, zones: TextZone[], revision: number) {
  const [state, setState] = useState<SaveState>("saved");
  const [message, setMessage] = useState<string | null>(null);
  const latest = useRef({ zones, revision });
  const saved = useRef(0);
  const [savedRevision, setSavedRevision] = useState(0);
  const running = useRef<Promise<boolean> | null>(null);
  useEffect(() => { latest.current = { zones, revision }; }, [zones, revision]);

  /** Saves whatever is not saved yet; true when nothing is left unsaved */
  const flush = useCallback((): Promise<boolean> => {
    if (running.current) return running.current;
    const run = (async () => {
      while (saved.current < latest.current.revision) {
        const sending = latest.current;
        setState("saving");
        const res = await templateService.saveTextZones(templateId, sending.zones);
        if (!res.success) {
          setMessage(res.message || "The text areas could not be saved.");
          setState("failed");
          return false;
        }
        saved.current = sending.revision;
        setSavedRevision(sending.revision);
      }
      setMessage(null);
      setState("saved");
      return true;
    })().finally(() => { running.current = null; });
    running.current = run;
    return run;
  }, [templateId]);

  useEffect(() => {
    if (revision === 0) return;
    const timer = setTimeout(() => void flush(), WAIT_MS);
    return () => clearTimeout(timer);
  }, [revision, flush]);

  // closing the window, or leaving the page, must not drop the last change
  useEffect(() => () => { void flush(); }, [flush]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (saved.current < latest.current.revision) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  // (a change still waiting for its turn reads as "saving", never as saved)
  return { state: state === "saved" && savedRevision < revision ? ("pending" as const) : state, message, flush };
}
