"use client";

import { useEffect, useState } from "react";
import { sessionService } from "@/services/sessionService";
import { formatDateTime } from "@/utils/dateTime";

type Row = { id: string; name: string; start?: string; end?: string };

/**
 * The sessions one assignment covers, each with its name and times. An empty `sessionIds` means every session of the event, so they are
 * all listed (never just "All sessions"). The list is read when the card is opened; until then, or if it cannot be read, the names the
 * caller already has are shown.
 */
export default function AssignedSessions({ eventId, sessionIds, known = [] }: { eventId: string; sessionIds: string[]; known?: { id: string; name: string }[] }) {
  const [all, setAll] = useState<Row[] | null>(null);

  useEffect(() => {
    let live = true;
    sessionService.getSessions(eventId).then((res) => {
      if (!live || !res.success || !Array.isArray(res.data)) return;
      setAll(res.data.map((s) => {
        const x = s as unknown as { _id?: string; id?: string; name?: string; schedule?: { start?: string; end?: string } };
        return { id: String(x._id || x.id), name: x.name || "Session", start: x.schedule?.start, end: x.schedule?.end };
      }));
    }).catch(() => undefined);
    return () => { live = false; };
  }, [eventId]);

  const rows: Row[] = all ? (sessionIds.length ? all.filter((s) => sessionIds.includes(s.id)) : all) : known;

  return (
    <div className="space-y-1.5 pt-1">
      {rows.length === 0 && <div className="text-[11px] text-gray-500">{sessionIds.length === 0 ? "All sessions" : "Loading sessions…"}</div>}
      {rows.map((s) => (
        <div key={s.id} className="rounded-md bg-[#EEF3FF] px-2.5 py-1.5">
          <div className="text-[11px] font-bold text-[#1F65FF] break-words">• {s.name}</div>
          {s.start && <div className="text-[10px] text-gray-600">{formatDateTime(s.start)} – {formatDateTime(s.end)}</div>}
        </div>
      ))}
    </div>
  );
}
