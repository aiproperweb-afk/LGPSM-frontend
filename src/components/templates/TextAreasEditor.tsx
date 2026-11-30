"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import PopupMessage from "@/components/common/PopupMessage";
import CustomDropdown from "@/components/common/CustomDropdown";
import ModalClose from "@/components/common/ModalClose";
import { templateService, type TextZone, type TextZoneRole } from "@/services/templateService";
import { resolveImageUrl } from "@/utils/mediaUrl";
import { movedBox, resizedBox } from "@/utils/areaBox";
import AreaColourField from "@/components/templates/AreaColourField";
import { useAreaAutosave } from "@/components/templates/useAreaAutosave";
import { useAreaPreview } from "@/components/templates/useAreaPreview";

const ROLES: { value: TextZoneRole; label: string; wording: boolean }[] = [
  { value: "title", label: "Event name", wording: true },
  { value: "dateTime", label: "Date and time", wording: true },
  { value: "venue", label: "Venue", wording: true },
  { value: "qr", label: "QR code", wording: false },
  { value: "inviteeName", label: "Primary additional information", wording: false },
  { value: "inviteeMeta", label: "Secondary additional information", wording: false },
  // like the wording, the logo changes from event to event, so it is offered for shared designs only
  { value: "logo", label: "Logo", wording: true },
];
const FONTS = ["Inter", "Manrope", "Playfair Display", "Ancizar Serif", "Alexandria", "Alkatra", "Alex Brush", "Birthstone"];
const labelOf = (r: TextZoneRole) => ROLES.find((x) => x.value === r)!.label;

interface Props {
  templateId: string;
  /** the editor opens with a message when the wording was looked for just now */
  intro?: { detected: boolean; reason?: string } | null;
  onClose: (changed: boolean) => void;
}

/**
 * Where the design's own wording is. The app tries to find the event name, the date and time and the venue in the picture by itself; this
 * window shows what it found, and lets the person fix it or mark the areas by hand. Only the text is put on the picture (wording the
 * picture already has under an area can be removed). Every change is saved by itself, and the card shown is drawn again to match.
 */
export default function TextAreasEditor({ templateId, intro, onClose }: Props) {
  const [zones, setZones] = useState<TextZone[]>([]);
  const [canvas, setCanvas] = useState<{ width: number; height: number } | null>(null);
  const [imageKey, setImageKey] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<null | "close" | "download">(null);
  const [error, setError] = useState<string | null>(null);
  const [notice] = useState<string | null>(intro ? (intro.detected ? "The wording in your design was found. Check each area; changes are saved as you make them." : `${intro.reason || "The wording could not be found."} Mark the areas yourself below.`) : null);
  // how many changes were made: each one is saved shortly after
  const [revision, setRevision] = useState(0);
  const [leaveAnyway, setLeaveAnyway] = useState(false);
  const changed = revision > 0;
  const autosave = useAreaAutosave(templateId, zones, revision);
  // an organizer's own design is the card as it is: only the places for the QR code and the guest's details are set; an admin's also has the event's wording
  const [dynamic, setDynamic] = useState(true);
  const preview = useAreaPreview(templateId, zones, !loading && canvas !== null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ index: number; mode: "move" | "size"; px: number; py: number; start: TextZone } | null>(null);

  const load = useCallback(async () => {
    const res = await templateService.getTextZones(templateId);
    if (res.success && res.data) { setZones(res.data.zones); setCanvas(res.data.canvas ?? null); setImageKey(res.data.imageKey ?? null); setDynamic(res.data.dynamic !== false); }
    else setError(res.message || "The text areas could not be loaded.");
    setLoading(false);
  }, [templateId]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads once when the window opens
  useEffect(() => { void load(); }, [load]);

  const scale = () => (canvas && stage.current ? stage.current.getBoundingClientRect().width / canvas.width : 1);
  const touched = () => { setRevision((n) => n + 1); setLeaveAnyway(false); };
  const update = (i: number, patch: Partial<TextZone>) => {
    const zone = zones[i];
    // a drag that ends where it began is not a change
    if (!zone || (Object.keys(patch) as (keyof TextZone)[]).every((k) => zone[k] === patch[k])) return;
    setZones((zs) => zs.map((z, k) => (k === i ? { ...z, ...patch } : z)));
    touched();
  };

  const begin = (i: number, mode: "move" | "size", e: React.PointerEvent) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelected(i);
    drag.current = { index: i, mode, px: e.clientX, py: e.clientY, start: zones[i] };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !canvas) return;
    const k = scale();
    const dx = (e.clientX - d.px) / k, dy = (e.clientY - d.py) / k;
    // a click on a box (to select it) moves nothing
    if (Math.abs(e.clientX - d.px) < 2 && Math.abs(e.clientY - d.py) < 2) return;
    // every box stays in the middle of the card's width, wherever it is dragged
    update(d.index, d.mode === "move" ? movedBox(d.start, dy, canvas) : resizedBox(d.start, dx, dy, canvas, d.start.role === "qr"));
  };
  const end = () => { drag.current = null; };

  const add = (role: TextZoneRole) => {
    if (!canvas || zones.some((z) => z.role === role)) return;
    const h = role === "title" ? 0.08 : 0.04;
    const logo = { x: Math.round(canvas.width * 0.3), y: Math.round(canvas.height * 0.05), w: Math.round(canvas.width * 0.4), h: Math.round(canvas.height * 0.1) };
    const y = role === "title" ? 0.42 : role === "dateTime" ? 0.62 : role === "venue" ? 0.72 : role === "inviteeName" ? 0.82 : 0.87;
    const side = Math.round(canvas.width * 0.27);
    setZones((zs) => [...zs, role === "qr"
      ? { role, x: Math.round((canvas.width - side) / 2), y: Math.round(canvas.height * 0.6), w: side, h: side, lines: 1, color: "#000000", fontFamily: "Inter", fontWeight: 400, align: "center" }
      : role === "logo"
      ? { role, ...logo, lines: 1, color: "#000000", fontFamily: "Inter", fontWeight: 400, align: "center" }
      : { role, x: Math.round(canvas.width * 0.1), y: Math.round(canvas.height * y), w: Math.round(canvas.width * 0.8), h: Math.round(canvas.height * h), lines: 1, color: "#222222", fontFamily: role === "title" ? "Playfair Display" : "Inter", fontWeight: role === "title" ? 700 : 500, align: "center", erase: false }]);
    setSelected(zones.length);
    touched();
  };
  const remove = (i: number) => { setZones((zs) => zs.filter((_, k) => k !== i)); setSelected(null); touched(); };

  // the last change is saved before the window closes; if it cannot be, closing again leaves without it
  const close = async () => {
    if (busy === "close") return;
    setBusy("close");
    const ok = leaveAnyway || (await autosave.flush());
    setBusy(null);
    if (ok) return onClose(changed);
    setLeaveAnyway(true);
    setError("Your latest change could not be saved. Try again, or close once more to leave without it.");
  };
  // the card as these areas would draw it, with sample details, to lay beside the original design
  const download = async () => {
    setBusy("download");
    setError(null);
    const res = await templateService.previewTextZones(templateId, zones);
    setBusy(null);
    if (!res.ok) return setError(res.message);
    const url = URL.createObjectURL(res.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "card-areas-preview.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const sel = selected !== null ? zones[selected] : null;
  const src = resolveImageUrl(imageKey);
  return (
    <div className="fixed inset-0 z-[80] bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="areas-title">
      <div className="relative bg-white rounded-lg shadow-2xl w-full max-w-5xl max-h-[94vh] overflow-y-auto">
        <ModalClose onClick={close} />
        <div className="px-6 pt-5 pb-3 pr-14">
          <h2 id="areas-title" className="text-base font-medium text-gray-900">Where the event&apos;s details go on your design</h2>
          <p className="mt-1 text-sm text-[#4B4F52]">Drag a box up or down over the event name, the date and time, the venue and the logo in your picture; boxes stay centred across the card. Each event&apos;s own details and logo appear there, and the picture around them stays as it is. The card shown here is how it will look, with sample details.</p>
        </div>
        {notice && <p role="status" className="mx-6 mb-2 rounded-md bg-[#EAF1FF] border border-[#D6E4FF] px-3 py-2 text-sm text-[#0F3A99]">{notice}</p>}
        <div className="px-6 pb-6 grid grid-cols-1 md:grid-cols-[minmax(0,320px)_1fr] gap-6 items-start">
          <div>
            {loading || !canvas ? <div className="aspect-[9/16] rounded-md bg-[#F4F5F8] animate-pulse" /> : (
              <div ref={stage} className="group relative w-full overflow-hidden rounded-md border border-[#E0E0E0] bg-[#F4F5F8] touch-none select-none" style={{ aspectRatio: `${canvas.width} / ${canvas.height}` }} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onPointerDown={() => setSelected(null)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {(preview.url || src) && <img src={preview.url || src!} alt={preview.url ? "Your card with sample details" : "Your design"} draggable={false} className="absolute inset-0 size-full object-cover pointer-events-none" />}
                {zones.map((z, i) => (
                  <div
                    key={i}
                    onPointerDown={(e) => begin(i, "move", e)}
                    title={labelOf(z.role)}
                    aria-label={`${labelOf(z.role)} area`}
                    // see-through, so only the card's own text shows; the outlines appear while the pointer is on the card
                    className={`absolute cursor-move bg-transparent outline-white/70 ${selected === i ? "border-2 border-[#1F65FF] outline outline-1" : "border border-dashed border-[#1F65FF] opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100"}`}
                    style={{ left: `${(z.x / canvas.width) * 100}%`, top: `${(z.y / canvas.height) * 100}%`, width: `${(z.w / canvas.width) * 100}%`, height: `${(z.h / canvas.height) * 100}%` }}
                  >
                    <span onPointerDown={(e) => begin(i, "size", e)} className="absolute -right-1.5 -bottom-1.5 size-3.5 rounded-sm bg-white border-2 border-[#1F65FF] cursor-nwse-resize" aria-hidden />
                  </div>
                ))}
              </div>
            )}
            <p role="status" className="mt-2 text-center text-xs text-[#6B6B6B]">{preview.error ? `Preview not updated: ${preview.error}` : preview.updating ? "Updating preview…" : "Preview up to date"}</p>
          </div>

          <div className="space-y-4 min-w-0">
            <div className="flex flex-wrap gap-2">
              {ROLES.filter((r) => dynamic || !r.wording).map((r) => (
                <button key={r.value} type="button" disabled={zones.some((z) => z.role === r.value) || loading} onClick={() => add(r.value)} className="px-3 py-1.5 text-xs font-semibold rounded-md border border-[#DDD] hover:bg-gray-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">+ {r.label}</button>
              ))}
              <button type="button" onClick={download} disabled={busy !== null || loading} title="Download the card as these areas would draw it, with sample details, to compare with your design" className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-[#1F65FF] text-[#1F65FF] hover:bg-[#EAF1FF] cursor-pointer disabled:opacity-60">
                <svg className="size-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M12 4v12m0 0l-4-4m4 4l4-4" /></svg>
                {busy === "download" ? "Preparing…" : "Download preview"}
              </button>
            </div>

            {zones.length === 0 && !loading && <p className="text-sm text-[#6B6B6B]">No areas yet. {dynamic ? "Add the event name, the date and time and the venue, then drag each box over the wording in your picture." : "Add the QR code, then drag it to the place your design has for it."}</p>}
            <p className="text-xs text-[#6B6B6B]">{dynamic ? "Each guest's additional information is only added if you mark a place for it: nothing else is put on top of your artwork." : "Nothing is put on top of your artwork except the QR code (and each guest's additional information only where you mark a place for it)."}</p>

            {sel && selected !== null && (
              <div className="rounded-md border border-[#E0E0E0] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#15191C]">{labelOf(sel.role)}</h3>
                  <button type="button" onClick={() => remove(selected)} className="text-xs font-semibold text-[#D92D20] hover:underline cursor-pointer">Remove this area</button>
                </div>
                {sel.role === "logo" ? <p className="text-xs text-[#6B6B6B]">The event&apos;s logo is shown whole inside this box, in place of what the picture has there. An event with no logo keeps your picture as it is.</p> : sel.role === "qr" ? <p className="text-xs text-[#6B6B6B]">{sel.frame ? "The code sits in your design's own QR box." : "The code is printed straight on the picture at this spot."} Drag it to move it; drag the corner to resize it (it stays square).</p> : (
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-medium text-[#4B4F52]">Font
                    <CustomDropdown value={sel.fontFamily} onChange={(v) => update(selected, { fontFamily: v })} options={FONTS.map((f) => ({ value: f, label: f }))} ariaLabel="Font" compact />
                  </label>
                  <label className="text-xs font-medium text-[#4B4F52]">Weight
                    <CustomDropdown value={String(sel.fontWeight)} onChange={(v) => update(selected, { fontWeight: Number(v) as TextZone["fontWeight"] })} options={[{ value: "400", label: "Regular" }, { value: "500", label: "Medium" }, { value: "600", label: "Semibold" }, { value: "700", label: "Bold" }]} ariaLabel="Weight" compact />
                  </label>
                  <label className="text-xs font-medium text-[#4B4F52]">Alignment
                    <CustomDropdown value={sel.align} onChange={(v) => update(selected, { align: v as TextZone["align"] })} options={[{ value: "left", label: "Left" }, { value: "center", label: "Centre" }, { value: "right", label: "Right" }]} ariaLabel="Alignment" compact />
                  </label>
                  <label className="text-xs font-medium text-[#4B4F52]">Lines it can use
                    <input type="number" min={1} max={4} value={sel.lines} onChange={(e) => update(selected, { lines: Math.max(1, Math.min(4, Number(e.target.value) || 1)) })} className="mt-1 w-full h-[40px] px-3 border border-[#E0E0E0] rounded-md text-sm" />
                  </label>
                  <AreaColourField key={sel.role} value={sel.color} onChange={(color) => update(selected, { color })} />
                  <label className="text-xs font-medium text-[#4B4F52] col-span-2 flex items-start gap-2 cursor-pointer">
                    <input type="checkbox" checked={sel.erase ?? ["title", "dateTime", "venue"].includes(sel.role)} onChange={(e) => update(selected, { erase: e.target.checked })} className="mt-0.5 size-4 cursor-pointer" />
                    <span>Remove the wording the picture already has inside this box <span className="font-normal text-[#6B6B6B]">(leave unticked on a clean background, so only the text is added)</span></span>
                  </label>
                </div>)}
              </div>
            )}

            <PopupMessage message={error} onClose={() => setError(null)} />
            <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
              <p role="status" className={`mr-auto text-xs font-medium ${autosave.state === "failed" ? "text-rose-600" : "text-[#4B4F52]"}`}>
                {autosave.state === "failed" ? autosave.message : autosave.state === "saved" ? (changed ? "All changes saved" : "Changes are saved automatically") : "Saving…"}
              </p>
              {autosave.state === "failed" && <button type="button" onClick={() => void autosave.flush()} className="px-4 py-2.5 border border-[#1F65FF] text-[#1F65FF] rounded-md text-sm font-semibold hover:bg-[#EAF1FF] cursor-pointer">Try again</button>}
              <button type="button" onClick={close} disabled={busy !== null || loading} className="px-6 py-2.5 bg-[#1F65FF] hover:bg-[#1A56DB] text-white text-sm font-medium rounded-md cursor-pointer disabled:opacity-60">{busy === "close" ? "Saving…" : "Done"}</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
