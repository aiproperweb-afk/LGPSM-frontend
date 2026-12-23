"use client";

import { searchMatches } from "@/utils/searchMatch";
import UploadProgressBar from "@/components/common/UploadProgressBar";
import { excelLoading, whileLoadingExcel } from "@/utils/excelLoading";
import ModalClose from "@/components/common/ModalClose";
import { eventCanIssuePasses, isEventOver } from "@/utils/eventUtils";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import PopupMessage from "@/components/common/PopupMessage";
import ClosedEventNotice from "@/components/events/ClosedEventNotice";
import React, { useState, useEffect, useCallback, useRef } from "react";
import { createSingleFlight } from "@/utils/singleFlight";
import { createPortal } from "react-dom";
import { useAuth } from "@/context/AuthContext";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import InviteesPreviewModal from "@/components/add-event/modals/InviteesPreviewModal";
import InviteeListPreviewModal from "@/components/invitees/InviteeListPreviewModal";
import EditInviteeModal from "@/components/add-event/modals/EditInviteeModal";
import DeleteInviteeModal, { type RemovalDetails } from "@/components/add-event/modals/DeleteInviteeModal";
import AddInviteeChooserModal from "@/components/add-event/modals/AddInviteeChooserModal";
import AddInviteeManualModal from "@/components/add-event/modals/AddInviteeManualModal";
import SendWarningModal, { type ActionMode } from "@/components/invitees/SendWarningModal";
import InviteeFilterPanel from "@/components/invitees/InviteeFilterPanel";
import InviteeActionMenu, { type ActionItem } from "@/components/invitees/InviteeActionMenu";
import { type Channel } from "@/components/invitees/channelOptions";
import { activeFilterCount, applyInviteeFilters, type InviteeFilters } from "@/utils/inviteeFilters";
import SendBillModal from "@/components/invitees/SendBillModal";
import DownloadCardsModal from "@/components/invitees/DownloadCardsModal";
import UploadTooLargeModal from "@/components/invitees/UploadTooLargeModal";
import RepeatedGuestsModal from "@/components/invitees/RepeatedGuestsModal";
import { findRepeatedGuests, type RepeatedGuest } from "@/utils/repeatedGuests";
import { isTooLarge, splitNote } from "@/utils/uploadLimits";
import { formatMoney } from "@/utils/money";
import { formatDeadline } from "@/utils/deadline";
import { billingService, type BillQuote } from "@/services/billingService";
import { openRazorpayCheckout } from "@/utils/razorpayCheckout";
import SendSuccessModal from "@/components/invitees/SendSuccessModal";
import { asInvitationChannel, pickedChannel, rememberChannel } from "@/utils/invitationChannel";
import PageHeader from "@/components/common/PageHeader";
import ColumnPicker from "@/components/common/ColumnPicker";
import { allowedIn } from "@/utils/sessionAccess";
import { billNoteFor } from "@/utils/channelRates";
import ButtonIcon from "@/components/common/ButtonIcons";
import CustomDropdown from "@/components/common/CustomDropdown";
import EventHeader from "@/components/events/EventHeader";
import EventSubNav, { notifyDbUpdate } from "@/components/EventSubNav";
import { eventService } from "@/services/eventService";
import { sessionService, SessionData } from "@/services/sessionService";
import { inviteeService, type ImportMode, type ImportPreview } from "@/services/inviteeService";
import { invitationService, InvitationData } from "@/services/invitationService";
import { useAlert } from "@/context/AlertContext";
import { formatPhoneNumber } from "@/utils/eventUtils";
import { formatDateTime } from "@/utils/dateTime";
import { downloadInviteeTemplate } from "@/utils/inviteeTemplate";
import { InviteeSheetRow, missingColumnsMessage, parseInviteeSheet, rowsToSheetFile } from "@/utils/inviteeSheet";
import SampleReminderModal from "@/components/invitees/SampleReminderModal";
import { acknowledgeSampleReminder, sampleReminderAcknowledged } from "@/utils/sampleReminder";
import ImportModeDialog from "@/components/invitees/ImportModeDialog";
import { ownListSessions, sessionPickOptionsFor, listIdFor } from "@/utils/sessionPick";
import InviteeListsModal from "@/components/invitees/InviteeListsModal";
import { canManageInviteeLists, previewDiscrepancy } from "@/utils/inviteeLists";
import { excelColumnsFor, expectedColumnsFor, hasNoCardSettings, ignoredColumnsMessage, headerFor, inviteeConfigFor, inviteeFieldsFor } from "@/utils/inviteeFields";
import { dietaryAnswer, dietaryQuestionOptions, dietaryQuestionTitles } from "@/utils/dietaryAnswers";
import { summarizeDelivery, type DeliveryOutcome } from "@/utils/deliverySummary.mjs";
import { TableSkeleton } from "@/components/common/Skeleton";
import Icon from "@/components/icons/Icon";

interface Invitee {
  _id: string;
  /** when this guest's printed card was first made (Print only and Print and Digital both events) */
  cardDownloadedAt?: string;
  name: string;
  email?: string;
  mobile?: string;
  companyName?: string;
  company?: string;
  dietaryPreference?: string;
  dietarySelections?: { title: string; value: string }[];
  invitationStatus: "PENDING" | "SENT" | "FAILED";
  rsvpStatus: "PENDING" | "ACCEPTED" | "DECLINED";
  sessionAccess?: { sessionId: string; allowed: boolean }[];
  /** how many people this guest's QR code admits */
  guestCount?: number;
}

const INVITEE_PAGE_SIZE = 50;

type Feedback = { type: "success" | "error" | "info"; message: string; details?: string[] } | null;

const pill = (cls: string, text: string) => <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${cls}`}>{text}</span>;

// Status column (Figma 217:20587): delivery state, or the guest's answer once they have replied
function InviteeStatusPill({ invitationStatus, rsvpStatus }: { invitationStatus: Invitee["invitationStatus"]; rsvpStatus: Invitee["rsvpStatus"] }) {
  if (invitationStatus === "FAILED") return pill("bg-[#FDE2E1] text-[#B42318]", "Sending Failed");
  if (invitationStatus === "PENDING") return pill("bg-[#EDEDED] text-[#6E6E6E]", "Not Yet Sent");
  if (rsvpStatus === "ACCEPTED") return pill("bg-[#15803D] text-white", "Accepted");
  if (rsvpStatus === "DECLINED") return pill("bg-[#FFE9C0] text-[#6F5600]", "Declined");
  return pill("bg-[#C0FFD5] text-[#0F7A33]", "Successfully Sent");
}

// "⋯" row menu (Figma 217:20587: dark panel with a pointer). Edit and Resend as designed; card preview and remove kept.
function InviteeRowMenu({ name, onEdit, onResend, onRemove }: { name: string; onEdit?: () => void; onResend?: () => void; onRemove?: () => void }) {
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!position) return;
    const close = (e: MouseEvent) => {
      if (!buttonRef.current?.contains(e.target as Node) && !menuRef.current?.contains(e.target as Node)) setPosition(null);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [position]);
  const MENU_WIDTH = 176;
  const toggle = () => {
    if (position) { setPosition(null); return; }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const height = 8 + 24 + [onEdit, onResend, onRemove].filter(Boolean).length * 28;
    const below = rect.bottom + height + 8 <= window.innerHeight;
    setPosition({ top: below ? rect.bottom + 4 : Math.max(8, rect.top - height - 4), left: Math.max(8, Math.min(rect.left + rect.width / 2 - MENU_WIDTH / 2, window.innerWidth - MENU_WIDTH - 8)) });
  };
  const run = (action: () => void) => () => { setPosition(null); action(); };
  const base = "flex items-center gap-1.5 py-1 text-sm font-medium cursor-pointer text-left";
  const item = `${base} text-white hover:text-[#B8D0FF]`;
  return (
    <>
      <button ref={buttonRef} type="button" onClick={toggle} aria-label={`Actions for ${name}`} aria-expanded={!!position} className="px-2 py-1 rounded hover:bg-gray-100 cursor-pointer">
        <span aria-hidden className="text-[10px] text-[#3B3B3B] tracking-[1px]">●●●</span>
      </button>
      {position && createPortal(
        <div ref={menuRef} style={{ position: "fixed", ...position, width: MENU_WIDTH }} className="z-[9999] flex flex-col items-center">
          <Icon name="events/menu-arrow" width={16} height={8} />
          <div className="w-full bg-[#15191C] rounded-xl px-4 py-3 flex flex-col gap-[3px]" role="menu">
            {onEdit && <button type="button" role="menuitem" onClick={run(onEdit)} className={item}><Icon name="events/edit" width={16} height={16} />Edit</button>}
            {onResend && <button type="button" role="menuitem" onClick={run(onResend)} className={item}><Icon name="events/send" width={16} height={16} />Resend Invitation</button>}
            {onRemove && <button type="button" role="menuitem" onClick={run(onRemove)} className={`${base} text-rose-300 hover:text-rose-200`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5"/></svg>Remove</button>}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

// Borderless picker from Figma 217:21076 ("Product Launch Event 2026 ▾", "All Session ▾"): 12px medium grey text
function PlainSelect({ value, onChange, options, ariaLabel, placeholder, disabled, className = "" }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; ariaLabel: string; placeholder?: string; disabled?: boolean; className?: string }) {
  return <CustomDropdown variant="plain" value={value} onChange={onChange} options={options} ariaLabel={ariaLabel} placeholder={placeholder} disabled={disabled} className={`shrink-0 ${className}`} />;
}

export default function InviteesManagementPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const routeId = (params?.id as string) || "";
  // The sidebar "Add Invitees" flow lives under /events/select/invitees and keeps its own context
  const sidebarFlow = routeId === "select";
  const eventId = sidebarFlow ? searchParams.get("event") || "" : routeId;
  const { showAlert, confirm } = useAlert();
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  const [eventsOptions, setEventsOptions] = useState<{ value: string; label: string }[]>([]);
  const [event, setEvent] = useState<{ title?: string; invitationType?: "DIGITAL" | "PRINT" | "BOTH"; status?: string; schedule?: { start?: string; end?: string }; categoryId?: { name?: string } | string; dietaryPreference?: { enabled?: boolean; title?: string; options?: unknown[] }; templateId?: { cardDesign?: string } | string | null; cardInfo?: { primary?: string | null; secondary?: string | null }; cardDisplay?: { inviteeName?: boolean } } | null>(null);
  const [sessions, setSessions] = useState<SessionData[]>([]);
  const [invitees, setInvitees] = useState<Invitee[]>([]);
  const [history, setHistory] = useState<InvitationData[]>([]);
  const [loading, setLoading] = useState(!!eventId);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [inviteePage, setInviteePage] = useState(1);
  const [search, setSearch] = useState("");
  const [sessionFilter, setSessionFilter] = useState("");
  // (a choice made in a column header lasts until the page's session changes)
  const [accessView, setAccessView] = useState<{ session: string; filter: string }>({ session: "", filter: "" });
  const [foodView, setFoodView] = useState("");
  const [invitationFilter, setInvitationFilter] = useState<"" | "SENT" | "NOT_SENT">("");
  const [channel, setChannel] = useState<Channel>("BOTH");
  const channelDefaultFor = useRef<string | null>(null);
  // shown after a send or resend that reached at least one guest
  const [sentPopup, setSentPopup] = useState<{ title: string; message: string; details?: string[] } | null>(null);
  const [busy, setBusy] = useState<null | "send" | "resend" | "import" | "access" | "clear">(null);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const [importChoice, setImportChoice] = useState<{ rows: InviteeSheetRow[]; fileName: string; sentSets: number | null; previews: { replace: ImportPreview | null; append: ImportPreview | null } | null; previewError: string | null } | null>(null);
  const [upload, setUpload] = useState<{ file: File; rows: InviteeSheetRow[] } | null>(null);
  const [showListPreview, setShowListPreview] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  // bumped when guests are added from inside the list windows, so those lists refresh
  const [listsReload, setListsReload] = useState(0);
  const [listsOpen, setListsOpen] = useState(false);
  const [editing, setEditing] = useState<{ id: string; name: string; email: string; phone: string; guestCount?: number } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showChooser, setShowChooser] = useState(false);
  // the event list opened by "Select Event" when no event is chosen yet (an organizer's own events; an administrator sees all)
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const [showManualAdd, setShowManualAdd] = useState(false);
  // Which session the guests being added belong to ("" = the whole event); only asked when sessions keep their own lists
  const [targetSessionId, setTargetSessionId] = useState("");
  const [sampleReminder, setSampleReminder] = useState(false);
  // the window before sending / downloading (Figma 198:2162), and the guests a card download is for
  const [actionPopup, setActionPopup] = useState<ActionMode | null>(null);
  const [downloadIds, setDownloadIds] = useState<string[]>([]);
  // what the next step costs, shown in the window so it is clear whether a payment is coming (and why not)
  const [billNote, setBillNote] = useState<string | null>(null);
  // Filter & Sorting panel (Figma 195:1813): the choices beyond session and invitation
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [panelFilters, setPanelFilters] = useState<Pick<InviteeFilters, "cards" | "food" | "rsvp" | "sort">>({ cards: "", food: null, rsvp: "", sort: "ANY" });
  // the bill (invitees x per-head rate + GST) shown before invitations go out, and the payment that follows
  const [bill, setBill] = useState<{ quote: BillQuote; ids: string[]; kind: ActionMode | "resend"; targets?: InvitationData[] } | null>(null);
  const [billBusy, setBillBusy] = useState(false);
  const [billError, setBillError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const sendInFlight = useRef(false);
  const resendInFlight = useRef(false);
  const importInFlight = useRef(false);

  // Figma 217:21076 has an event picker beside the search in both the sidebar flow and an event's own tab
  useEffect(() => {
    eventService.getEvents().then((res) => {
      const list = Array.isArray(res.data) ? res.data : [];
      setEventsOptions(list.filter((e) => e.status !== "CANCELLED").map((e) => ({ value: e._id || e.id || "", label: e.title || "Untitled event" })));
    });
  }, []);

  // The skeleton is for the first load of an event; a refresh after an action keeps the rows on screen and swaps the data in
  const loadedFor = useRef<string | null>(null);
  const quietRef = useRef(false);
  const load = useCallback(async () => {
    if (!eventId) return;
    const quiet = quietRef.current;
    quietRef.current = false;
    if (loadedFor.current !== eventId) setLoading(true);
    if (!quiet) setLoadError(null);
    // The delivery history only adds retry buttons and failure reasons: it is requested together with the rest, but the guest list
    // is shown as soon as the guests themselves arrive instead of waiting for it.
    const historyRequest = invitationService.getAllInvitations(eventId);
    const [evtRes, sessRes, invRes] = await Promise.all([
      eventService.getEvent(eventId),
      sessionService.getSessions(eventId),
      inviteeService.getInvitees(eventId),
    ]);
    if (!evtRes.success || !evtRes.data) {
      if (quiet) return;
      setLoadError(evtRes.message || "Event not found or you do not have access to it.");
      setLoading(false);
      return;
    }
    setEvent(evtRes.data as never);
    // the send screen starts with the channel the event's organizer chose (at signup, or set by an admin), once per event: the
    // refresh every 20 seconds must not undo a channel the person has just picked in the send popup
    const orgChannel = (evtRes.data as { organizerId?: { profile?: { invitationChannel?: string } } | string } | undefined)?.organizerId;
    // A channel the person picked for this event is kept in the browser, so reloading the page does not change it back
    if (channelDefaultFor.current !== eventId) {
      channelDefaultFor.current = eventId;
      const picked = pickedChannel(eventId);
      if (picked) setChannel(picked);
      else if (orgChannel && typeof orgChannel === "object" && orgChannel.profile?.invitationChannel) setChannel(asInvitationChannel(orgChannel.profile.invitationChannel));
    }
    setSessions(sessRes.success && Array.isArray(sessRes.data) ? sessRes.data : []);
    if (invRes.success && Array.isArray(invRes.data)) setInvitees(invRes.data as unknown as Invitee[]);
    else if (!quiet) setLoadError(invRes.message || "Failed to load invitees.");
    setSelectedIds((prev) => prev.filter((id) => (invRes.data as unknown as Invitee[] | undefined)?.some((i) => i._id === id)));
    loadedFor.current = eventId;
    setLoading(false);
    void historyRequest.then((histRes) => {
      if (loadedFor.current !== eventId) return; // another event was opened meanwhile
      const h = histRes.success && histRes.data ? (Array.isArray(histRes.data) ? histRes.data : (histRes.data as { invitations?: InvitationData[] }).invitations || []) : [];
      setHistory(h);
    });
  }, [eventId]);

  useEffect(() => {
    load();
  }, [load]);

  // guests, their delivery state, RSVPs and check-ins follow what happens elsewhere (scans at the door, other devices)
  useLiveRefresh(() => { quietRef.current = true; return load(); }, 20_000, !!eventId);

  // Super Admin frame 2114:6535 shows RSVP as its own column; "--" when the event does not ask guests to respond
  const rsvpEnabled = (event as { rsvp?: { enabled?: boolean } } | null)?.rsvp?.enabled !== false;
  const categoryName = event && typeof event.categoryId === "object" ? event.categoryId?.name || "" : "";
  const isCorporate = /corporate/i.test(categoryName);
  // The invitation lifecycle has started once any guest was sent (or attempted) an invitation
  const lifecycleStarted = invitees.some((i) => i.invitationStatus !== "PENDING") || history.length > 0;
  // Cleared entries stay in `history` (Resend needs their ids) but are not shown in the delivery history
  const visibleHistory = history.filter((h) => !h.clearedAt);
  const historical = isEventOver(event);
  const canIssue = eventCanIssuePasses(event);
  const notInvited = invitees.filter((i) => i.invitationStatus === "PENDING");
  // The list is newest-first, so keep the first record seen per guest: the latest delivery is the one to resend
  // and the one whose failure reason is shown
  const historyByInvitee = new Map<string, InvitationData>();
  for (const h of history) {
    const key = String(typeof h.inviteeId === "object" ? h.inviteeId?._id : h.inviteeId);
    if (!historyByInvitee.has(key)) historyByInvitee.set(key, h);
  }
  const selected = invitees.filter((i) => selectedIds.includes(i._id));
  // The message about a removal starts on the channels the guest was invited through; a guest not yet invited gets the channel chosen above
  const removalDefaults = (ids: string[]): { email: boolean; whatsapp: boolean } => {
    let email = false, whatsapp = false;
    for (const h of history) {
      const key = String(typeof h.inviteeId === "object" ? h.inviteeId?._id : h.inviteeId);
      if (!ids.includes(key)) continue;
      if (h.channel === "EMAIL" || h.channel === "BOTH") email = true;
      if (h.channel === "WHATSAPP" || h.channel === "BOTH") whatsapp = true;
    }
    if (!email && !whatsapp) return { email: channel !== "WHATSAPP", whatsapp: channel !== "EMAIL" };
    return { email, whatsapp };
  };
  // An optional reason and message are offered only for guests who accepted their invitation (the ones who would want to know);
  // for everyone else (not invited yet, cards only, no answer yet) it is a plain "are you sure" with no reason or channels
  const needsReason = (ids: string[]) => invitees.some((i) => ids.includes(i._id) && i.invitationStatus === "SENT" && i.rsvpStatus === "ACCEPTED");
  const resendTargets = selected.filter((i) => i.invitationStatus === "FAILED").map((i) => historyByInvitee.get(i._id)).filter((h): h is InvitationData => !!h?._id);
  const ownLists = ownListSessions(sessions);
  // the choice of session is only needed when more than one session has its own invitee list
  const sessionPickOptions = sessionPickOptionsFor(sessions);
  // The server wants the session that owns the guest list; a session that shares another's list resolves to that owner
  const targetListId = listIdFor(sessionPickOptions, targetSessionId);

  const filterSession = sessions.find((s) => s._id === sessionFilter);
  const openChooser = () => {
    setTargetSessionId(filterSession && sessionPickOptions.some((o) => o.id === filterSession._id) ? filterSession._id! : "");
    setShowChooser(true);
  };
  // the Access Control column shows one session: the one picked in its header, else the page's session, else the first
  const accessSession = sessions.find((x) => accessView.filter === sessionFilter && x._id === accessView.session) || filterSession || sessions[0];
  // how this event's cards reach guests: sent digitally, printed (downloaded as PDFs), or both. Events made before the choice existed are digital.
  const invitationType = event?.invitationType || "DIGITAL";
  const digitalInvites = invitationType !== "PRINT";
  const printableCards = invitationType !== "DIGITAL";
  const [downloadOpen, setDownloadOpen] = useState(false);
  // a file with more invitees than one upload holds (the popup points to the contact page), and the pause after a successful upload
  const [tooLarge, setTooLarge] = useState<number | null>(null);
  // the same email or mobile twice in the file: asked about before anything is uploaded
  const [repeats, setRepeats] = useState<RepeatedGuest[] | null>(null);
  const term = search.trim().toLowerCase();
  const foodQuestions = dietaryQuestionOptions(event?.dietaryPreference);
  const foodTitles = dietaryQuestionTitles(event?.dietaryPreference);
  const filteredInvitees = applyInviteeFilters(
    invitees.filter((i) => searchMatches(term, [i.name, i.email, i.mobile, i.companyName]) && (!filterSession || allowedIn(i, filterSession))),
    { invitation: invitationFilter, ...panelFilters },
    foodTitles
  );
  const filtersInForce: InviteeFilters = { session: sessionFilter, invitation: invitationFilter, ...panelFilters };
  const inviteePageCount = Math.max(1, Math.ceil(filteredInvitees.length / INVITEE_PAGE_SIZE));
  const visible = filteredInvitees.slice((inviteePage - 1) * INVITEE_PAGE_SIZE, inviteePage * INVITEE_PAGE_SIZE);
  const allVisibleSelected = visible.length > 0 && visible.every((i) => selectedIds.includes(i._id));
  const allFilteredSelected = filteredInvitees.length > 0 && filteredInvitees.every((i) => selectedIds.includes(i._id));

  useEffect(() => {
    setInviteePage(1);
  }, [term, sessionFilter, invitationFilter, panelFilters]);

  // Ticking more than a page at once. A session's guests, or the whole event's, are first made the list on screen (search and filters
  // off), so what is ticked is what is shown, and Delete then means what it says: out of that session, or off the event
  const showAndSelect = (sessionId: string) => {
    const session = sessions.find((x) => x._id === sessionId);
    setSearch("");
    setInvitationFilter("");
    setPanelFilters({ cards: "", food: null, rsvp: "", sort: "ANY" });
    setSessionFilter(sessionId);
    setSelectedIds(invitees.filter((i) => !session || allowedIn(i, session)).map((i) => i._id));
  };
  const selectItems: ActionItem[] = [
    { key: "page", label: `This page (${visible.length})`, onClick: () => setSelectedIds(visible.map((i) => i._id)), disabled: visible.length === 0 },
    { key: "shown", label: `All shown by the search or filter (${filteredInvitees.length})`, onClick: () => setSelectedIds(filteredInvitees.map((i) => i._id)), hidden: filteredInvitees.length === invitees.length || (!!filterSession && filteredInvitees.length === invitees.filter((i) => allowedIn(i, filterSession)).length), disabled: filteredInvitees.length === 0 },
    // once a session is chosen in the list above, only that session is offered here
    ...(sessions.length > 1 ? (filterSession ? [filterSession] : sessions).map((x) => {
      const count = invitees.filter((i) => allowedIn(i, x)).length;
      return { key: `session-${x._id}`, label: `Everyone in ${x.name} (${count})`, onClick: () => showAndSelect(x._id!), disabled: count === 0 };
    }) : []),
    { key: "event", label: `Every invitee on the event (${invitees.length})`, onClick: () => showAndSelect("") },
    { key: "none", label: "Clear selection", onClick: () => setSelectedIds([]), disabled: selectedIds.length === 0 },
  ];

  useEffect(() => {
    if (inviteePage > inviteePageCount) setInviteePage(inviteePageCount);
  }, [inviteePage, inviteePageCount]);

  const summarize = (results: DeliveryOutcome[], verb: string, via: Channel = channel): Feedback => summarizeDelivery(results, verb, via);

  // Who "Send Invitation" goes to: the ticked guests, or everyone shown by the "Not sent" filter. Guests already invited are always left out.
  const sendTargets = (selected.length ? selected : invitationFilter === "NOT_SENT" ? filteredInvitees : []).filter((i) => i.invitationStatus === "PENDING");

  const handleSend = async (via: Channel = channel, payLater = false): Promise<string[]> => {
    if (sendInFlight.current) return [];
    const targets = sendTargets;
    if (targets.length === 0) {
      showAlert(selected.length ? "The selected guests were already invited. Use Resend Invitation." : "Everyone on the list has been invited.", "info");
      return [];
    }
    setBusy("send");
    sendInFlight.current = true;
    setFeedback(null);
    let sentIds: string[] = [];
    try {
      const res = await invitationService.sendInvitations(eventId, { inviteeIds: targets.map((t) => t._id), channel: via, ...(payLater ? { payLater: true } : {}) });
      const results = (res.data?.results || (res as { results?: { status: string; failureReason?: string; emailStatus?: string; whatsappStatus?: string }[] }).results || []) as { status: string; inviteeId?: string; failureReason?: string; emailStatus?: string; whatsappStatus?: string }[];
      sentIds = results.filter((r) => r.status === "SENT" && r.inviteeId).map((r) => String(r.inviteeId));
      const sendSummary = res.success || results.length ? summarize(results, "sent", via) : { type: "error" as const, message: res.message || "Invitations could not be sent." };
      // a send that reached guests is confirmed with the success popup instead of the banner; problems still show in the banner
      if (results.some((r) => r.status === "SENT") && sendSummary && sendSummary.type === "success") setSentPopup({ title: "Invitations sent successfully", message: sendSummary.message, details: sendSummary.details });
      else setFeedback(sendSummary);
      if (res.success || results.length) setSelectedIds([]);
      await load();
      notifyDbUpdate();
    } catch {
      setFeedback({ type: "error", message: "The invitation request could not reach the server. Your selections are kept; please retry." });
    } finally {
      sendInFlight.current = false;
      setBusy(null);
    }
    return sentIds;
  };

  // Invitations on every channel and printed cards that have a price are charged per guest: the bill is shown first when there is something to pay
  // (Figma 2001:2467). An organizer pays it; an administrator sees the organizer's bill and asks them to pay.
  const guestOf = (h: InvitationData) => (typeof h.inviteeId === "object" && h.inviteeId ? h.inviteeId._id : String(h.inviteeId));
  const billIdsFor = (kind: ActionMode | "resend", targets?: InvitationData[], cards?: string[]) =>
    kind === "download" ? cards ?? downloadIds : kind === "resend" ? (targets || []).map(guestOf) : sendTargets.map((t) => t._id);
  const showBillOrSend = async (kind: ActionMode | "resend" = "send", given: { targets?: InvitationData[]; cards?: string[] } = {}): Promise<boolean> => {
    // a download is billed for the guests asked for; a send (and a send that is followed by cards) for the guests being invited
    if (kind === "download" && isAdmin) return false; // an administrator's downloads are not charged
    const ids = billIdsFor(kind, given.targets, given.cards);
    if (ids.length === 0) return false;
    const res = await billingService.quote(eventId, ids, kind === "download" ? { purpose: "CARDS" } : { channel });
    if (!res.success || !res.data) { setFeedback({ type: "error", message: res.message || "The bill could not be worked out. Please try again." }); return true; }
    if (!res.data.payable) return false;
    setBillError(null);
    setBill({ quote: res.data, ids, kind, targets: given.targets });
    return true;
  };

  const payAndSend = async () => {
    if (!bill) return;
    setBillBusy(true);
    setBillError(null);
    try {
      const start = await billingService.startPayment(eventId, bill.ids, bill.kind === "download" ? { purpose: "CARDS" } : { channel });
      if (!start.success || !start.data) { setBillError(start.message || "The payment could not be started."); return; }
      const result = await openRazorpayCheckout({
        keyId: start.data.keyId, orderId: start.data.providerOrderId, amount: start.data.amount, currency: start.data.currency,
        name: "EventQRapp", description: `${event?.title || "Event"}: ${start.data.invitees} ${bill.kind === "download" ? "card" : bill.kind === "both" ? "guest" : "invitation"}${start.data.invitees === 1 ? "" : "s"}`,
        prefill: { name: user?.fullName, email: user?.email },
      });
      if (result.status === "cancelled") { setBillError("Payment cancelled. Nothing was charged and no invitation was sent."); return; }
      if (result.status === "failed") { setBillError(result.message); return; }
      const confirmed = await billingService.confirmPayment({ providerOrderId: result.providerOrderId, providerPaymentId: result.providerPaymentId, signature: result.signature });
      if (!confirmed.success) { setBillError(confirmed.message || "We could not confirm the payment. If money was debited it is kept as credit for this event; check Billing."); return; }
      setBill(null);
      // paid: what the organizer asked for now goes ahead
      await runPaid(bill.kind, bill.targets);
    } finally {
      setBillBusy(false);
    }
  };

  const requestPayment = async () => {
    if (!bill) return;
    setBillBusy(true);
    setBillError(null);
    try {
      const res = await billingService.requestPayment(eventId, bill.ids, channel);
      if (!res.success || !res.data) { setBillError(res.message || "The payment request could not be sent. Please try again."); return; }
      setBill(null);
      showAlert(res.data.requested ? `Payment request sent to ${res.data.organizerName || "the organizer"}. Send the invitations again once they have paid.` : "There is nothing left to pay for these guests. You can send them now.", "success");
    } finally {
      setBillBusy(false);
    }
  };

  // Pay Later: the invitations go now and the organizer owes for them until the event ends
  const sendOnCredit = async () => {
    if (!bill) return;
    const chosen = bill;
    setBill(null);
    await runPaid(chosen.kind, chosen.targets, channel, true);
    await loadOwed();
  };

  // Payment Settled: what the organizer paid outside the platform is recorded, then what was asked for goes ahead
  const settleAndSend = async (note: string) => {
    if (!bill) return;
    const chosen = bill;
    setBillBusy(true);
    setBillError(null);
    try {
      const res = await billingService.settle(eventId, chosen.ids, note, channel);
      if (!res.success) { setBillError(res.message || "The payment could not be recorded. Please try again."); return; }
      setBill(null);
      await runPaid(chosen.kind, chosen.targets);
      await loadOwed();
    } finally {
      setBillBusy(false);
    }
  };

  // Administrator: an unpaid Pay Later bill is shown above the list, where it can be marked settled when the money arrives (also after
  // the event, when nothing more can be sent)
  const [owed, setOwed] = useState<BillQuote | null>(null);
  // (read once: whether the deadline has passed does not need to tick while the page is open)
  const [pageOpenedAt] = useState(() => Date.now());
  const [recordOpen, setRecordOpen] = useState(false);
  const loadOwed = useCallback(async () => {
    if (!isAdmin || !eventId) return;
    const res = await billingService.quote(eventId, [], { channel: "WHATSAPP" }).catch(() => null);
    setOwed(res?.success && res.data?.payLater && res.data.owed && res.data.owed.total > 0 ? res.data : null);
  }, [isAdmin, eventId]);
  useEffect(() => { queueMicrotask(() => { void loadOwed(); }); }, [loadOwed]);
  const recordPayment = async (note: string) => {
    setBillBusy(true);
    setBillError(null);
    try {
      const res = await billingService.settle(eventId, [], note);
      if (!res.success || !res.data) { setBillError(res.message || "The payment could not be recorded. Please try again."); return; }
      setRecordOpen(false);
      showAlert(`Payment recorded (invoice ${res.data.invoiceNumber}).`, "success");
      await loadOwed();
    } finally {
      setBillBusy(false);
    }
  };

  // What goes ahead once any bill is settled: send, resend, download, or (Print and Digital both) send and then make the cards of the guests reached
  const runPaid = async (mode: ActionMode | "resend", targets?: InvitationData[], via: Channel = channel, payLater = false) => {
    if (mode === "download") { setDownloadOpen(true); return; }
    if (mode === "resend") { await handleResend(targets || [], via, payLater); return; }
    const asked = sendTargets.map((t) => t._id);
    const reached = await handleSend(via, payLater);
    if (mode === "both") {
      // only guests whose invitation really went out can have their cards made (the server asks for the invitation first)
      const ids = asked.filter((id) => reached.includes(id));
      if (ids.length === 0) return;
      setDownloadIds(ids);
      // the invitations have gone; the cards have their own price
      if (!(await showBillOrSend("download", { cards: ids }))) setDownloadOpen(true);
    }
  };

  // An action starts with its window (Figma 198:2162): the first send or card download locks the event, so it warns first; later ones confirm
  // who it goes to. Digital only sends, Print only downloads, and Print and Digital both sends and then downloads.
  const eventCardsMade = !!(event as unknown as { cardsDownloadedAt?: string } | null)?.cardsDownloadedAt;
  const firstTimeFor = (mode: ActionMode) => (mode === "download" ? !eventCardsMade && !lifecycleStarted : !lifecycleStarted && !eventCardsMade);
  // what the window says about money; asked again when the channel changes, and only the latest answer is shown
  const noteAsked = useRef(0);
  const noteFor = async (mode: ActionMode | "resend", ids: string[], via: Channel = channel) => {
    const asked = ++noteAsked.current;
    setBillNote(null);
    if (ids.length === 0 || (mode === "download" && isAdmin)) return;
    const res = await billingService.quote(eventId, ids, mode === "download" ? { purpose: "CARDS" } : { channel: via }).catch(() => null);
    const q = res?.success ? res.data : null;
    if (!q || asked !== noteAsked.current) return;
    setBillNote(billNoteFor(q, mode === "download" ? "CARDS" : via, isAdmin, formatMoney));
  };
  const startAction = (mode: ActionMode) => {
    if (mode === "download") {
      if (selectedIds.length === 0) return;
      // Print and Digital both: a guest's invitation goes out before the card is made, so unsent guests are pointed to Send first
      const unsent = invitees.filter((i) => selectedIds.includes(i._id) && i.invitationStatus !== "SENT");
      if (invitationType === "BOTH" && unsent.length > 0) {
        setNeedSendFirst(unsent.length);
        return;
      }
      setDownloadIds(selectedIds);
      // cards are already being made for this event (or invitations are out): no first-time warning, straight to the bill / download
      if (!firstTimeFor("download")) { void (async () => { if (!(await showBillOrSend("download", { cards: selectedIds }))) setDownloadOpen(true); })(); return; }
      void noteFor("download", selectedIds);
      setActionPopup("download");
      return;
    }
    if (sendTargets.length === 0) { void handleSend(); return; } // nothing to send: handleSend explains why
    void noteFor(mode, sendTargets.map((t) => t._id));
    setActionPopup(mode);
  };
  const confirmAction = async () => {
    const mode = actionPopup;
    setActionPopup(null);
    if (!mode) return;
    if (mode === "download") { setDownloadIds((ids) => (ids.length ? ids : selectedIds)); }
    if (!(await showBillOrSend(mode))) await runPaid(mode);
  };
  // Print and Digital both, Download Cards pressed for guests whose invitation has not gone out
  const [needSendFirst, setNeedSendFirst] = useState(0);

  // Resend asks first, so the channel can be chosen the same way as for a first send
  const [resendAsk, setResendAsk] = useState<InvitationData[] | null>(null);
  const askResend = (targets: InvitationData[] = resendTargets) => { if (targets.length === 0) return; void noteFor("resend", targets.map(guestOf)); setResendAsk(targets); };
  const confirmResend = async (targets: InvitationData[]) => { if (!(await showBillOrSend("resend", { targets }))) await handleResend(targets); };

  const handleResend = async (targets: InvitationData[], via: Channel = channel, payLater = false) => {
    if (targets.length === 0 || resendInFlight.current) return;
    setBusy("resend");
    resendInFlight.current = true;
    setFeedback(null);
    try {
      const res = await invitationService.resendInvitations(eventId, { invitationIds: targets.map((h) => h._id), channel: via, ...(payLater ? { payLater: true } : {}) });
      const results = (res.data?.results || (res as { results?: { status: string; failureReason?: string; emailStatus?: string; whatsappStatus?: string }[] }).results || []) as { status: string; failureReason?: string; emailStatus?: string; whatsappStatus?: string }[];
      const resendSummary = res.success || results.length ? summarize(results, "resent", via) : { type: "error" as const, message: res.message || "Invitations could not be resent." };
      if (results.some((r) => r.status === "SENT") && resendSummary && resendSummary.type === "success") setSentPopup({ title: "Invitations resent successfully", message: resendSummary.message, details: resendSummary.details });
      else setFeedback(resendSummary);
      if (res.success || results.length) setSelectedIds([]);
      await load();
    } catch {
      setFeedback({ type: "error", message: "The resend request could not reach the server. Your selections are kept; please retry." });
    } finally {
      resendInFlight.current = false;
      setBusy(null);
    }
  };

  const handleClearHistory = async () => {
    const confirmed = await confirm({
      title: "Clear delivery history?",
      message: "This only clears the history list. Invitations already sent stay valid and you can still resend them. New deliveries will appear here again.",
      confirmText: "Clear history",
      tone: "danger",
    });
    if (!confirmed) return;
    setBusy("clear");
    const res = await invitationService.clearHistory(eventId);
    setBusy(null);
    if (!res.success) {
      showAlert(res.message || "The history could not be cleared. Please try again.", "error");
      return;
    }
    // Mark the local copy as cleared instead of refetching: the records stay (Resend needs their ids)
    const now = new Date().toISOString();
    setHistory((prev) => prev.map((h) => (h.clearedAt ? h : { ...h, clearedAt: now })));
    setShowHistory(false);
    showAlert("Delivery history cleared.", "success");
  };

  // true (with a note) while a file is still loading
  const stillLoading = () => {
    const busyWith = excelLoading();
    if (busyWith) setFeedback({ type: "info", message: `${busyWith.name} is still loading. You can add another file when it is done.` });
    return !!busyWith;
  };

  const handleFile = async (file: File | undefined) => {
    if (!file || stillLoading()) return;
    try {
      const expected = expectedColumnsFor(fieldConfig);
      const parsed = await whileLoadingExcel(file.name, () => parseInviteeSheet(file, ownLists.map((session) => session.name), expected, hasNoCardSettings(event)));
      if (parsed.missingColumns.length > 0) {
        setFeedback({ type: "error", message: missingColumnsMessage(parsed.missingColumns) });
        return;
      }
      if (parsed.rows.length === 0) {
        setFeedback({ type: "error", message: "The sheet has no invitee rows." });
        return;
      }
      if (isTooLarge(parsed.rows.length)) {
        setTooLarge(parsed.rows.length);
        return;
      }
      if (parsed.ignoredColumns.length > 0) await confirm({ title: "Extra columns ignored", message: ignoredColumnsMessage(parsed.ignoredColumns, expected.map((c) => c.header)), confirmText: "Got it", cancelButton: false, icon: "info" });
      setUpload({ file, rows: parsed.rows });
    } catch {
      setFeedback({ type: "error", message: "The file could not be read. Upload an .xlsx or .xls sheet." });
    }
  };

  // With nobody on the list yet there is nothing to replace; otherwise the organizer chooses Add or Replace first
  // Save on the preview works out what each choice would do (two server dry runs, one per choice). Pressing Save twice must not start that twice.
  const importPreviewFlight = useRef(createSingleFlight());
  const handleImport = (rows: InviteeSheetRow[]) => {
    const dup = findRepeatedGuests(rows);
    if (dup.length) { setRepeats(dup); return; }
    return importPreviewFlight.current.run(() => prepareImport(rows));
  };
  const prepareImport = async (rows: InviteeSheetRow[]) => {
    if (!upload || importInFlight.current) return;
    if (isTooLarge(rows.length)) {
      setTooLarge(rows.length);
      return;
    }
    // Replace is only a question when there is something to replace where the file is going: the chosen session's guests, or the whole
    // event's. With nobody there the file is simply added, which cannot touch any other session.
    const targetSession = sessions.find((x) => x._id === targetListId);
    const inTarget = targetSession ? invitees.filter((i) => allowedIn(i, targetSession)) : invitees;
    if (inTarget.length === 0) {
      await runImport(rows, upload.file.name, "APPEND");
      return;
    }
    setImportChoice({ rows, fileName: upload.file.name, sentSets: null, previews: null, previewError: null });
    const sets = await inviteeService.getInviteeSets(eventId).catch(() => null);
    // if the lookup fails, say nothing misleading: the dialog still explains that invited guests are never removed
    setImportChoice((cur) => (cur ? { ...cur, sentSets: sets?.success && sets.data ? sets.data.sets.filter((x) => x.locked).length : 0 } : cur));
    // what each choice would do, from the server (writes nothing); the real import checks everything again
    try {
      const file = await rowsToSheetFile(rows, upload.file.name, ownLists.map((session) => session.name));
      const [rep, app] = await Promise.all([
        inviteeService.importExcel(eventId, file, targetListId || undefined, "REPLACE", { dryRun: true }),
        inviteeService.importExcel(eventId, file, targetListId || undefined, "APPEND", { dryRun: true }),
      ]);
      setImportChoice((cur) => (cur ? { ...cur, previews: rep.success && app.success && rep.data?.preview && app.data?.preview ? { replace: rep.data.preview, append: app.data.preview } : null, previewError: rep.success && app.success ? null : "The preview is not available right now; the import will still check everything before changing anything." } : cur));
    } catch {
      setImportChoice((cur) => (cur ? { ...cur, previewError: "The preview is not available right now; the import will still check everything before changing anything." } : cur));
    }
  };

  const runImport = async (rows: InviteeSheetRow[], fileName: string, mode: ImportMode, forecast?: ImportPreview | null) => {
    if (importInFlight.current) return;
    setBusy("import");
    importInFlight.current = true;
    setFeedback(null);
    let res: Awaited<ReturnType<typeof inviteeService.importExcel>>;
    try {
      res = await inviteeService.importExcel(eventId, await rowsToSheetFile(rows, fileName, ownLists.map((session) => session.name)), targetListId || undefined, mode);
    } catch {
      setFeedback({ type: "error", message: "The import request could not reach the server. Existing invitees are unchanged; please retry." });
      return;
    } finally {
      importInFlight.current = false;
      setBusy(null);
    }
    setImportChoice(null);
    setUpload(null);
    if (res.code === "IMPORT_TOO_LARGE") {
      setTooLarge(rows.length);
      return;
    }
    if (!res.success || !res.data) {
      setFeedback({ type: "error", message: res.message || "The invitee list could not be imported." });
      return;
    }
    const d = res.data;
    const drift = previewDiscrepancy(forecast, { imported: d.imported, archived: d.archived });
    const parts = [`${d.imported} added`];
    if (d.updated) parts.push(`${d.updated} already on the list`);
    if (d.alreadyInvited) parts.push(`${d.alreadyInvited} already invited (not imported again)`);
    if (d.archived) parts.push(`${d.archived} never-invited guest(s) of the earlier list removed`);
    if (d.preservedSets) parts.push(`${d.preservedSets} previously sent list(s) preserved`);
    if (d.failedKept) parts.push(`${d.failedKept} guest(s) with failed sends kept (they can be retried)`);
    if (d.unknownKept) parts.push(`${d.unknownKept} guest(s) with an unresolved delivery kept`);
    if (d.duplicateCount) parts.push(`${d.duplicateCount} duplicate row(s) skipped`);
    if (d.rejected) parts.push(`${d.rejected} rejected`);
    setFeedback({
      type: d.rejected ? "error" : "success",
      message: `Invitee list imported: ${parts.join(", ")}.${splitNote(d.imported)}${drift ? ` ${drift}` : ""}`,
      // Row-level summary: rejected rows first, then rows whose existing guest details were kept
      details: [...(d.errors || []).map((e) => `Row ${e.row}: ${e.error}`), ...(d.notices || []).map((n) => `Row ${n.row}: ${n.message}`)].slice(0, 10),
    });
    await load();
    notifyDbUpdate();
    // an open Invitee Preview List / Uploaded Lists window picks up the new dataset
    setListsReload((n) => n + 1);
  };

  const handleGrantAccess = async () => {
    if (!filterSession || selectedIds.length === 0) return;
    setBusy("access");
    const res = await inviteeService.bulkUpdateSessionAccess(eventId, { inviteeIds: selectedIds, sessionAccess: [{ sessionId: filterSession._id!, allowed: true }] });
    setBusy(null);
    if (res.success) {
      setFeedback({ type: "success", message: `${selectedIds.length} guest(s) can now access ${filterSession.name}.` });
      setSelectedIds([]);
      await load();
    } else {
      setFeedback({ type: "error", message: res.message || "Session access could not be updated." });
    }
  };

  const saveEdit = async (row: { id: string; name: string; email: string; phone: string; guestCount?: number }) => {
    const res = await inviteeService.updateInvitee(row.id, { name: row.name, email: row.email, mobile: row.phone, guestCount: row.guestCount });
    if (!res.success) {
      showAlert(res.message || "Failed to update invitee.", "error");
      return;
    }
    showAlert("Invitee updated.", "success");
    await load();
  };

  // What happened to the message that goes with a removal, in words: only what the provider accepted is called sent
  const noticeSummary = (notice?: { email: string; whatsapp: string; reasons?: string[] }) => {
    if (!notice) return "";
    const bad = [notice.email, notice.whatsapp].some((s) => s === "FAILED" || s === "UNAVAILABLE");
    const sent = [notice.email === "SENT" && "email", notice.whatsapp === "SENT" && "WhatsApp"].filter(Boolean).join(" and ");
    return `${sent ? ` Message sent by ${sent}.` : ""}${bad ? ` Some messages could not be sent${notice.reasons?.length ? `: ${notice.reasons.join("; ")}` : ""}.` : ""}`;
  };
  const confirmDelete = async (removal: RemovalDetails) => {
    if (!deletingId) return;
    const res = await inviteeService.deleteInvitee(deletingId, removal);
    setDeletingId(null);
    if (!res.success) {
      showAlert(res.message || "Failed to remove invitee.", "error");
      return;
    }
    showAlert(`Invitee removed.${noticeSummary((res.data as { notice?: { email: string; whatsapp: string; reasons?: string[] } } | undefined)?.notice)}`, "success");
    await load();
    notifyDbUpdate();
  };

  // With a session picked on the page, "delete" means "take out of this session": guests who also attend other sessions stay in those, and
  // only the ones who are in no other session are deleted (through the usual delete window).
  const askRemove = async (ids: string[], usual: () => void) => {
    if (!filterSession || sessions.length < 2) return usual();
    const elsewhere = invitees.filter((i) => ids.includes(i._id) && sessions.some((x) => x._id !== filterSession._id && allowedIn(i, x)));
    if (elsewhere.length === 0) return usual();
    const only = ids.length - elsewhere.length;
    const many = (n: number) => `${n} ${n === 1 ? "guest" : "guests"}`;
    const yes = await confirm({
      title: `Remove from ${filterSession.name}?`,
      message: `${elsewhere.length === 1 && ids.length === 1 ? `${elsewhere[0].name} will be removed from "${filterSession.name}" only and stays in their other sessions.` : `${many(elsewhere.length)} will be removed from "${filterSession.name}" only and stay in their other sessions.`}${only ? ` ${many(only)} attend no other session: you will be asked about deleting them next.` : ""}`,
      confirmText: "Remove from this session",
      tone: "danger",
    });
    if (!yes) return;
    setBulkDeleting(true);
    const res = await inviteeService.removeFromSession(eventId, filterSession._id!, ids);
    setBulkDeleting(false);
    if (!res.success || !res.data) return showAlert(res.message || "The guests could not be removed from this session.", "error");
    const rest = res.data.onlyThisSession;
    setSelectedIds(rest);
    await load();
    notifyDbUpdate();
    if (rest.length) setBulkOpen(true);
    else showAlert(`${many(res.data.removed)} removed from ${filterSession.name}.`, "success");
  };

  // Delete selected: every ticked guest at once. For a guest already invited the server keeps their history and stops their pass.
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [deleteProgress, setDeleteProgress] = useState<{ done: number; total: number } | null>(null);
  const deleteSelected = async (removal: RemovalDetails) => {
    const ids = selectedIds.slice();
    if (!ids.length) return;
    setBulkDeleting(true);
    // a few hundred at a time, so that a whole list can be deleted and the person sees how far it has got
    const CHUNK = 200;
    let deleted = 0;
    let failed = 0;
    setDeleteProgress({ done: 0, total: ids.length });
    for (let from = 0; from < ids.length; from += CHUNK) {
      const part = ids.slice(from, from + CHUNK);
      const res = await inviteeService.bulkDeleteInvitees(eventId, part, removal).catch(() => ({ success: false, data: undefined }));
      if (res.success && res.data) { deleted += res.data.deleted; failed += res.data.failed.length; } else failed += part.length;
      setDeleteProgress({ done: Math.min(ids.length, from + CHUNK), total: ids.length });
    }
    setDeleteProgress(null);
    setBulkDeleting(false);
    setSelectedIds([]);
    if (failed) showAlert(`${deleted} deleted; ${failed} could not be deleted. Please try again.`, "warning");
    else showAlert(`${deleted} ${deleted === 1 ? "invitee" : "invitees"} deleted.`, "success");
    await load();
    notifyDbUpdate();
  };

  const btn = "inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-md transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";
  // Figma send button: outlined orange, 16px semibold, washed out until something can be sent
  const primaryOutline = "inline-flex items-center gap-2 px-6 py-[11px] border border-[#1F65FF] text-[#1F65FF] bg-white hover:bg-[#EEF3FF] text-base font-semibold rounded-lg cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed";
  // Figma 195:1154 main buttons: filled blue, 16px semibold
  const primaryFilled = "inline-flex items-center justify-center gap-2 px-4 py-[11px] bg-[#1F65FF] hover:bg-[#1A56DB] rounded-lg text-base font-semibold text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";
  // The Action menu: the list's working tools (only the ones that apply to this event). How invitations are delivered is chosen in the send window.
  const actionItems: ActionItem[] = [
    { key: "sample", icon: <ButtonIcon name="download" />, label: "Download Excel Sample", onClick: () => downloadInviteeTemplate(fieldConfig) },
    { key: "preview", icon: <ButtonIcon name="eye" />, label: "Preview List", onClick: () => setShowListPreview(true), disabled: invitees.length === 0 },
    { key: "lists", icon: <ButtonIcon name="history" />, label: "Uploaded Lists", onClick: () => setListsOpen(true), hidden: !canManageInviteeLists(user?.role), title: "Every Excel file you upload becomes a list: how many guests came from it and whether invitations were sent" },
    { key: "resend", icon: <ButtonIcon name="resend" />, label: `Resend Invitation${resendTargets.length ? ` (${resendTargets.length})` : ""}`, onClick: () => askResend(), disabled: !canIssue || busy !== null || resendTargets.length === 0, hidden: !digitalInvites || !(notInvited.length > 0 || !lifecycleStarted), title: !canIssue ? "This event is over, so invitations can no longer be sent" : lifecycleStarted ? (resendTargets.length ? undefined : "Select guests who were already invited") : "Available after invitations have been sent" },
    { key: "history", icon: <ButtonIcon name="history" />, label: "History", onClick: () => setShowHistory(true), disabled: visibleHistory.length === 0 },
  ];
  // one definition of the event's invitee fields drives the Excel sample, this preview, and the manual Add Invitee form
  const fieldConfig = inviteeConfigFor({ food: typeof event?.templateId === "object" && event?.templateId?.cardDesign === "ROTARY_MUKTODHARA", cardInfo: event?.cardInfo, dietaryEnabled: !!event?.dietaryPreference?.enabled, corporate: isCorporate });
  const sampleColumns = excelColumnsFor(fieldConfig);
  const showCompany = fieldConfig.company;
  // The food questions the event asks (shown whenever food preference is switched on for it); one column, the question picked in its header
  const dietaryTitles = dietaryQuestionTitles(event?.dietaryPreference);
  const foodTitle = dietaryTitles.includes(foodView) ? foodView : dietaryTitles[0] || "";

  return (
    <div className="w-full min-h-full bg-white">
      <PageHeader title={user?.role === "ORGANIZER" ? "Invitees Management" : sidebarFlow ? "Add Invitees" : "Event"} icon={<svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg>} />
      <div className="px-4 sm:px-6 py-4 sm:py-6 w-full space-y-5 pb-24">
        {!sidebarFlow && eventId && <EventHeader eventId={eventId} />}
        {!sidebarFlow && eventId && <EventSubNav eventId={eventId} activeTab="invitees" inviteesCount={loading ? undefined : invitees.length} />}

        <PopupMessage message={feedback ? [feedback.message, ...(feedback.details || []).map((d) => `• ${d}`)].join("\n") : null} type={feedback?.type === "success" ? "success" : feedback?.type === "info" ? "info" : "error"} onClose={() => setFeedback(null)} />

        {!eventId ? (
          // Figma 431:550 (Add Invitation step 1): the toolbar with nothing chosen yet, then the "No invitees yet" state
          <>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-[1_1_300px] items-center gap-2.5 min-w-0">
                <label htmlFor="invitee-search-empty" className="text-[17px] font-medium text-black shrink-0">Invitees</label>
                <div className="relative flex-1 min-w-0">
                  <Icon name="events/search" width={18} height={18} className="absolute left-4 top-1/2 -translate-y-1/2 opacity-60" />
                  <input id="invitee-search-empty" type="search" value="" readOnly disabled placeholder="Search invitees" className="w-full h-[47px] pl-12 pr-4 bg-[#FAFAFA] border border-[#E0E0E0] rounded-md text-xs font-medium placeholder:text-[#6B6B6B] cursor-not-allowed" />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 min-w-0 max-w-full ml-auto">
                <PlainSelect
                  ariaLabel="Select event"
                  value=""
                  placeholder="Select Event"
                  onChange={(v) => router.replace(`/events/select/invitees?from=sidebar${v ? `&event=${v}` : ""}`)}
                  options={eventsOptions}
                />
                <PlainSelect className="!w-[170px] 2xl:!w-[200px] !max-w-full" ariaLabel="Select session" value="" placeholder="Select Session" onChange={() => {}} options={[]} disabled />
                <button type="button" onClick={() => setPickerOpen(true)} className="inline-flex items-center gap-2 px-6 py-[11px] bg-[#1F65FF] hover:bg-[#1A56DB] text-white text-base font-semibold rounded-lg cursor-pointer">
                  <Icon name="events/add-white" width={24} height={24} />
                  Add Invitees
                </button>
                <button type="button" disabled className={primaryOutline}>
                  <ButtonIcon name="send" />
                  Send Invitation
                </button>
              </div>
            </div>
            <div className="py-[110px] flex flex-col items-center text-center gap-4">
              <svg className="w-20 h-20 text-[#BDBDBD]" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
                <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" />
              </svg>
              <p className="max-w-[300px] text-base text-[#4B4F52]">Select an event to check its invitee list.</p>
              <button type="button" onClick={() => setPickerOpen(true)} className="px-6 py-2 rounded-md bg-[#F6F6F6] hover:bg-gray-200 text-base font-medium text-[#1F65FF] cursor-pointer">Select Event</button>
            </div>
            {pickerOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setPickerOpen(false)}>
                <div role="dialog" aria-modal="true" aria-label="Select an event" className="relative w-full max-w-md rounded-xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
                  <ModalClose onClick={() => setPickerOpen(false)} />
                  <h2 className="pr-8 text-base font-semibold text-[#15191C]">Select an event</h2>
                  <p className="mt-1 text-xs text-[#6B6B6B]">{isAdmin ? "Every event on the platform." : "Your events."} Pick one to see its invitees or add some.</p>
                  <input type="search" autoFocus value={pickerSearch} onChange={(e) => setPickerSearch(e.target.value)} placeholder="Search events" className="mt-4 w-full h-[42px] px-3 bg-[#FAFAFA] border border-[#E0E0E0] rounded-md text-xs focus:outline-none focus:border-black" />
                  <ul className="mt-3 max-h-[50vh] overflow-y-auto divide-y divide-[#EEE] border border-[#EEE] rounded-md">
                    {eventsOptions.filter((o) => o.label.toLowerCase().includes(pickerSearch.trim().toLowerCase())).map((o) => (
                      <li key={o.value}>
                        <button type="button" onClick={() => { setPickerOpen(false); router.replace(`/events/select/invitees?from=sidebar&event=${o.value}`); }} className="w-full text-left px-4 py-3 text-sm text-[#15191C] hover:bg-[#EAF1FF] cursor-pointer break-words">{o.label}</button>
                      </li>
                    ))}
                    {eventsOptions.length === 0 && <li className="px-4 py-6 text-center text-xs text-[#6B6B6B]">No events yet. Create one first.</li>}
                  </ul>
                </div>
              </div>
            )}
          </>
        ) : loadError ? (
          <div role="alert" className="py-12 text-center space-y-3">
            <p className="text-sm text-rose-600 break-words">{loadError}</p>
            <button type="button" onClick={load} className="text-sm font-medium underline cursor-pointer">Retry</button>
          </div>
        ) : (
          <>
            <ClosedEventNotice status={event?.status} endsAt={event?.schedule?.end} />
            {/* Controls (Figma 217:21076 / 217:20587): Invitees + search, event, session, Add Invitees, then Send — or Resend
                once everyone has been invited */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-[1_1_300px] items-center gap-2.5 min-w-0">
                <label htmlFor="invitee-search" className="text-[17px] font-medium text-black shrink-0">Invitees</label>
                <div className="relative flex-1 min-w-0">
                  <Icon name="events/search" width={18} height={18} className="absolute left-4 top-1/2 -translate-y-1/2 opacity-60" />
                  <input
                    id="invitee-search"
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search invitees"
                    className="w-full h-[47px] pl-12 pr-4 bg-[#FAFAFA] border border-[#E0E0E0] rounded-md text-xs font-medium text-gray-900 placeholder:text-[#6B6B6B] focus:outline-none focus:border-black"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 min-w-0 max-w-full ml-auto">
                {/* The Super Admin frame (2114:6535) has no event picker on an event's own tab */}
                {sidebarFlow && eventsOptions.length > 0 && (
                  <PlainSelect
                    className="!w-[170px] 2xl:!w-[200px] !max-w-full"
                    ariaLabel="Event"
                    value={eventId}
                    onChange={(v) => router.replace(`/events/select/invitees?from=sidebar${v ? `&event=${v}` : ""}`)}
                    options={eventsOptions}
                  />
                )}
                {!sidebarFlow && !isAdmin && eventsOptions.length > 0 && (
                  <PlainSelect
                    className="!w-[170px] 2xl:!w-[200px] !max-w-full"
                    ariaLabel="Event"
                    value={eventId}
                    onChange={(v) => router.push(`/events/${v}/invitees`)}
                    options={eventsOptions.some((o) => o.value === eventId) ? eventsOptions : [{ value: eventId, label: event?.title || "This event" }, ...eventsOptions]}
                  />
                )}
                <PlainSelect className="!w-[170px] 2xl:!w-[200px] !max-w-full" ariaLabel="Filter by session" value={sessionFilter} onChange={(v) => { setSessionFilter(v); setSelectedIds([]); /* ticks never carry over to guests no longer shown */ }} options={sessions.length === 1 ? [{ value: "", label: sessions[0].name }] /* one session is the whole event: its name, not "All" */ : [{ value: "", label: "All Session" }, ...sessions.map((s) => ({ value: s._id!, label: s.name }))]} />
                <button type="button" onClick={() => setFiltersOpen(true)} aria-label={`Filter and sorting${activeFilterCount(filtersInForce) ? ` (${activeFilterCount(filtersInForce)} active)` : ""}`} className="relative inline-flex items-center justify-center gap-2 h-[46px] px-4 2xl:px-6 bg-white border border-[#1F65FF] rounded-lg text-base font-semibold text-[#1F65FF] hover:bg-[#EEF3FF] cursor-pointer">
                  <Icon name="events/inv-filter-button" width={22} height={13} />
                  Filter
                  {activeFilterCount(filtersInForce) > 0 && <span className="absolute -top-2 -right-2 size-5 rounded-full bg-[#1F65FF] text-white text-[11px] flex items-center justify-center">{activeFilterCount(filtersInForce)}</span>}
                </button>
                {!historical && (
                <button type="button" onClick={() => openChooser()} disabled={busy !== null || !event} className="inline-flex items-center gap-2 px-4 2xl:px-6 py-[11px] whitespace-nowrap bg-[#1F65FF] hover:bg-[#1A56DB] text-white text-base font-semibold rounded-lg cursor-pointer disabled:opacity-50">
                  <Icon name="events/add-white" width={24} height={24} />
                  Add Invitees
                </button>
                )}
              </div>
            </div>

            {owed?.owed && (
              <div role="status" className={`flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3 text-sm ${owed.payBy && new Date(owed.payBy).getTime() < pageOpenedAt ? "border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]" : "border-[#FDE68A] bg-[#FFFBEB] text-[#854D0E]"}`}>
                <span className="min-w-0 break-words">
                  <b>{owed.organizerName || "The organizer"}</b> owes {formatMoney(owed.owed.total)} for {owed.owed.invitees} invitation{owed.owed.invitees === 1 ? "" : "s"} (Pay Later).
                  {owed.payBy ? ` ${new Date(owed.payBy).getTime() < pageOpenedAt ? "Overdue since" : "Due by"} ${formatDeadline(owed.payBy)}.` : ""}
                </span>
                <button type="button" onClick={() => { setBillError(null); setRecordOpen(true); }} className="shrink-0 rounded-md bg-white px-4 py-2 text-sm font-semibold text-[#1F65FF] border border-[#1F65FF] hover:bg-[#EEF4FF] cursor-pointer">Mark settled</button>
              </div>
            )}

            {/* The list's tools (Figma 195:1154): Select All and Delete on the left; Action menu, the main button for this event's invitation
                type and the guest count on the right */}
            <input ref={fileInput} type="file" accept=".xlsx,.xls" aria-label="Upload invitee Excel file" className="sr-only" onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ""; }} />
            <UploadProgressBar />
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-[#4B4F52]">
              <div className="flex flex-wrap items-center gap-4">
                {invitees.length > 0 && (
                  <label className="inline-flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      aria-label="Select all visible invitees"
                      checked={allVisibleSelected}
                      onChange={(e) => setSelectedIds(e.target.checked ? [...new Set([...selectedIds, ...visible.map((i) => i._id)])] : selectedIds.filter((id) => !visible.some((v) => v._id === id)))}
                      className="size-4 cursor-pointer check-green"
                    />
                    Select All
                  </label>
                )}
                {!historical && invitees.length > 0 && <InviteeActionMenu small label="Select…" items={selectItems} />}
                {!historical && selectedIds.length > 0 && (
                  <button type="button" onClick={() => void askRemove(selectedIds, () => setBulkOpen(true))} disabled={bulkDeleting || busy !== null} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium border border-rose-200 text-rose-700 bg-white hover:bg-rose-50 cursor-pointer disabled:opacity-50">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5" /></svg>
                    {bulkDeleting ? (deleteProgress && deleteProgress.total > 200 ? `Deleting… ${deleteProgress.done} of ${deleteProgress.total}` : "Deleting…") : `Delete selected (${selectedIds.length})`}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3">
                <InviteeActionMenu items={actionItems} />
                {digitalInvites && (notInvited.length > 0 || !lifecycleStarted ? (
                  <button type="button" onClick={() => startAction(printableCards ? "both" : "send")} disabled={!canIssue || busy !== null || sendTargets.length === 0} title={!canIssue ? "This event is over, so invitations can no longer be sent" : sendTargets.length ? undefined : "Tick the guests to invite, or filter by Not Sent"} className={primaryFilled}>
                    {busy === "send" ? <ButtonIcon name="spinner" /> : <Icon name="events/inv-send-white" width={16} height={16} />}
                    {busy === "send" ? "Sending..." : `Send Invitation${sendTargets.length ? ` (${sendTargets.length})` : ""}`}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => askResend()}
                    disabled={!canIssue || busy !== null || resendTargets.length === 0}
                    title={!canIssue ? "This event is over, so invitations can no longer be sent" : resendTargets.length ? undefined : "Only guests whose invitation failed to send can be resent. Select one of them."}
                    className={primaryFilled}
                  >
                    <ButtonIcon name={busy === "resend" ? "spinner" : "resend"} />
                    {busy === "resend" ? "Resending..." : `Resend Invitation${resendTargets.length ? ` (${resendTargets.length})` : ""}`}
                  </button>
                ))}
                {printableCards && (
                  <button type="button" onClick={() => startAction("download")} disabled={!canIssue || busy !== null || selectedIds.length === 0} title={!canIssue ? "This event is over, so cards can no longer be produced" : selectedIds.length === 0 ? "Tick the guests to make cards for" : invitationType === "BOTH" ? "Download the printable cards of the ticked guests (their invitations are sent first)" : `Download printable cards for the ${selectedIds.length} ticked guest(s)`} className={primaryFilled}>
                    <Icon name="events/inv-download-white" width={16} height={16} />
                    Download Cards
                  </button>
                )}
                {invitees.length > 0 && (
                  <span>
                    {/* with a filter or a search in force the number is what is listed, and the event's whole list is named beside it */}
                    {filteredInvitees.length === invitees.length
                      ? <>{invitees.length} invitee{invitees.length === 1 ? "" : "s"}</>
                      : <>{filteredInvitees.length} invitee{filteredInvitees.length === 1 ? "" : "s"} shown · {invitees.length} on the event</>}
                    {lifecycleStarted && <> · {invitees.length - notInvited.length} invited · {notInvited.length} not yet invited</>}
                    {selectedIds.length > 0 && <> · {selectedIds.length} selected</>}
                  </span>
                )}
              </div>
            </div>

            {/* Select All ticks the page shown; this offers every guest the filters leave, however many pages that is (as in a mail list) */}
            {!historical && allVisibleSelected && filteredInvitees.length > visible.length && (
              <p className="flex flex-wrap items-center gap-2 rounded-md bg-[#EEF3FF] px-3 py-2 text-sm text-[#15191C]" role="status">
                {allFilteredSelected
                  ? <>All {filteredInvitees.length} invitees{filteredInvitees.length === invitees.length ? "" : " shown"} are selected.</>
                  : <>All {visible.length} invitees on this page are selected.</>}
                {allFilteredSelected
                  ? <button type="button" onClick={() => setSelectedIds([])} className="font-semibold text-[#1F65FF] hover:underline cursor-pointer">Clear selection</button>
                  : <button type="button" onClick={() => setSelectedIds(filteredInvitees.map((i) => i._id))} className="font-semibold text-[#1F65FF] hover:underline cursor-pointer">Select all {filteredInvitees.length} invitees{filteredInvitees.length === invitees.length ? "" : " shown"}</button>}
              </p>
            )}

            {filterSession && selectedIds.length > 0 && ownLists.some((s) => s._id === filterSession._id) && (
              <button type="button" onClick={handleGrantAccess} disabled={busy !== null} className={`${btn} bg-[#262A2D] text-white hover:bg-black`}>
                Give selected access to {filterSession.name}
              </button>
            )}

            {loading ? (
              <TableSkeleton rows={6} cols={7} label="Loading invitees" />
            ) : invitees.length === 0 ? (
              // Figma 217:17674: grey people mark, 16px message and a light "Add Invitees" button, centred in the page
              <div className="py-[120px] flex flex-col items-center text-center gap-4">
                <svg className="w-20 h-20 text-[#BDBDBD]" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
                  <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" />
                </svg>
                <p className="max-w-[300px] text-base text-[#4B4F52]">No invitees yet. Add invitees manually or upload an Excel sheet to get started.</p>
                <button type="button" onClick={() => openChooser()} disabled={!event || historical} className="px-6 py-2 rounded-md bg-[#F6F6F6] hover:bg-gray-200 text-base font-medium text-[#1F65FF] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">Add Invitees</button>
              </div>
            ) : (
              <div>
              <div className="overflow-x-auto">
                {/* Figma 217:20587: one Status pill (delivery, or the guest's RSVP once given), Dietary, a ✓/✗ column per
                    session and a "⋯" menu */}
                <table className="w-full text-left text-sm min-w-[760px]">
                  <thead className="text-[#6B6B6B] border-b border-[#D3D3D3]">
                    <tr>
                      <th className="relative h-[46px] px-2.5 w-10"><span className="sr-only">Select</span></th>
                      <th className="h-[46px] px-2.5 font-medium">Name</th>
                      <th className="h-[46px] px-2.5 font-medium">Email</th>
                      <th className="h-[46px] px-2.5 font-medium whitespace-nowrap">Phone Number</th>
                      {showCompany && <th className="h-[46px] px-2.5 font-medium whitespace-nowrap">Company Name</th>}
                      <th className="h-[46px] px-2.5 font-medium">Status</th>
                      {isAdmin && <th className="h-[46px] px-2.5 font-medium whitespace-nowrap">RSVP Status</th>}
                      <th className="h-[46px] px-2.5 font-medium whitespace-nowrap">No of Guests</th>
                      {accessSession && (
                        <th className="h-[46px] px-2.5 py-1 font-medium whitespace-nowrap align-middle">
                          <ColumnPicker label="Access Control" ariaLabel="Session shown in the Access Control column" value={accessSession._id!} options={sessions.map((x) => ({ value: x._id!, label: x.name }))} onChange={(v) => setAccessView({ session: v, filter: sessionFilter })} />
                        </th>
                      )}
                      {foodTitle && (
                        <th className="h-[46px] px-2.5 py-1 font-medium whitespace-nowrap align-middle">
                          <ColumnPicker ariaLabel="Food question shown in this column" value={foodTitle} options={dietaryTitles.map((t) => ({ value: t, label: t }))} onChange={setFoodView} />
                        </th>
                      )}
                      <th className="h-[46px] px-2.5 font-medium text-right sticky right-0 bg-white shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.12)]">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D3D3D3] text-[#15191C] border-b border-[#D3D3D3]">
                    {visible.map((i) => {
                      const failure = historyByInvitee.get(i._id)?.failureReason;
                      const sentRecord = historyByInvitee.get(i._id);
                      return (
                        <tr key={i._id} className="group hover:bg-gray-50/70">
                          <td className="py-3 px-2.5">
                            <input
                              type="checkbox"
                              aria-label={`Select ${i.name}`}
                              checked={selectedIds.includes(i._id)}
                              onChange={() => setSelectedIds((p) => (p.includes(i._id) ? p.filter((x) => x !== i._id) : [...p, i._id]))}
                              className="size-4 cursor-pointer check-green"
                            />
                          </td>
                          <td className="py-3 px-2.5 whitespace-nowrap">{i.name}</td>
                          <td className="py-3 px-2.5 whitespace-nowrap">{i.email || "—"}</td>
                          <td className="py-3 px-2.5 whitespace-nowrap">{formatPhoneNumber(i.mobile) || "—"}</td>
                          {showCompany && <td className="py-3 px-2.5 whitespace-nowrap">{i.companyName || i.company || "—"}</td>}
                          <td className="py-3 px-2.5">
                            <span className="flex flex-col gap-0.5 items-start">
                              {/* Print only: nothing is sent, so the status says whether the guest's card was downloaded */}
                              {invitationType === "PRINT"
                                ? (i.cardDownloadedAt ? pill("bg-[#C0FFD5] text-[#0F7A33]", "Downloaded") : pill("bg-[#EDEDED] text-[#6E6E6E]", "Not Downloaded"))
                                : <InviteeStatusPill invitationStatus={i.invitationStatus} rsvpStatus={isAdmin ? "PENDING" : i.rsvpStatus} />}
                              {/* One line keeps the row height steady; the full reason is on hover */}
                              {i.invitationStatus === "FAILED" && failure && <span title={failure} className="text-xs text-rose-600 truncate max-w-[200px]">{failure}</span>}
                            </span>
                          </td>
                          {isAdmin && (
                            <td className="py-3 px-2.5">
                              {!rsvpEnabled ? <span className="text-[#6B6B6B]" aria-label="RSVP not requested">--</span>
                                : i.rsvpStatus === "ACCEPTED" ? pill("bg-[#15803D] text-white", "Accepted")
                                : i.rsvpStatus === "DECLINED" ? pill("bg-[#FFE9C0] text-[#6F5600]", "Declined")
                                : pill("bg-[#FFF3C4] text-[#B38A00]", "Pending")}
                            </td>
                          )}
                          <td className="py-3 px-2.5">{i.guestCount || 1}</td>
                          {accessSession && (
                            <td className="py-3 px-2.5 whitespace-nowrap">
                              {allowedIn(i, accessSession)
                                ? <span aria-label={`Has access to ${accessSession.name}`} className="inline-flex items-center gap-1.5 text-[#0F7A33]"><b aria-hidden>✓</b>Allowed</span>
                                : <span aria-label={`No access to ${accessSession.name}`} className="inline-flex items-center gap-1.5 text-[#6B6B6B]"><b aria-hidden>✕</b>No access</span>}
                            </td>
                          )}
                          {foodTitle && (
                            <td className="py-3 px-2.5 whitespace-nowrap">
                              {dietaryAnswer(i, foodTitle, dietaryTitles)
                                ? <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 border border-[#D3D3D3] rounded-full text-xs"><span className="size-1 rounded-full bg-[#15191C]" />{dietaryAnswer(i, foodTitle, dietaryTitles)}</span>
                                : "--"}
                            </td>
                          )}
                          <td className="py-3 px-2.5 text-right sticky right-0 bg-white group-hover:bg-gray-50 shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.12)]">
                            <InviteeRowMenu
                              name={i.name}
                              onEdit={historical || (i.invitationStatus !== "PENDING" && i.invitationStatus !== "FAILED") ? undefined : () => setEditing({ id: i._id, name: i.name, email: i.email || "", phone: i.mobile || "", guestCount: i.guestCount })}
                              onResend={digitalInvites && canIssue && sentRecord?._id && i.invitationStatus === "FAILED" ? () => askResend([sentRecord]) : undefined}
                              onRemove={historical ? undefined : () => void askRemove([i._id], () => setDeletingId(i._id))}
                            />
                          </td>
                        </tr>
                      );
                    })}
                    {visible.length === 0 && (
                      <tr><td colSpan={11} className="py-10 text-center text-[#6B6B6B]">No invitees match the current filters.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E0E0E0] px-3 py-2.5 text-xs text-[#4B4F52]">
                  <span>
                    {filteredInvitees.length === 0 ? "No matching invitees" : `Showing ${(inviteePage - 1) * INVITEE_PAGE_SIZE + 1}–${Math.min(inviteePage * INVITEE_PAGE_SIZE, filteredInvitees.length)} of ${filteredInvitees.length}`}
                  </span>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => setInviteePage((page) => Math.max(1, page - 1))} disabled={inviteePage <= 1} className="rounded border border-[#E0E0E0] px-2.5 py-1.5 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40">Previous</button>
                    <span>Page {inviteePage} of {inviteePageCount}</span>
                    <button type="button" onClick={() => setInviteePage((page) => Math.min(inviteePageCount, page + 1))} disabled={inviteePage >= inviteePageCount} className="rounded border border-[#E0E0E0] px-2.5 py-1.5 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40">Next</button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* The two list windows come first: whatever they open (add invitees, the file preview, the import choice) must appear above them */}
      {showListPreview && (
        <InviteeListPreviewModal eventId={eventId} subtitle={event?.title} showCompany={showCompany} readOnly={historical} reloadSignal={listsReload + invitees.length} onAddInvitees={historical ? undefined : () => openChooser()} onChanged={() => { void load(); notifyDbUpdate(); }} onClose={() => setShowListPreview(false)} />
      )}
      {listsOpen && (
        <InviteeListsModal eventId={eventId} reloadSignal={listsReload + invitees.length} onAddInvitees={historical ? undefined : () => openChooser()} onClose={() => setListsOpen(false)} onChanged={async () => { await load(); notifyDbUpdate(); }} />
      )}
      {importChoice && (
        <ImportModeDialog
          fileName={importChoice.fileName}
          rowCount={importChoice.rows.length}
          sentSets={importChoice.sentSets}
          previews={importChoice.previews}
          previewError={importChoice.previewError}
          busy={busy === "import"}
          sessionName={targetListId ? sessions.find((s) => s._id === targetListId)?.name ?? null : null}
          severalSessions={sessions.length > 1}
          onCancel={() => setImportChoice(null)}
          onChoose={(mode) => runImport(importChoice.rows, importChoice.fileName, mode, mode === "REPLACE" ? importChoice.previews?.replace : importChoice.previews?.append)}
        />
      )}
      {upload && (
        <InviteesPreviewModal
          title="Invitees List Preview"
          subtitle={`${upload.file.name} · Invitees who are already on the list or already invited are never imported twice.`}
          rows={upload.rows}
          showCompany={fieldConfig.company || upload.rows.some((r) => r.company)}
          showIdentity={fieldConfig.identity || upload.rows.some((r) => r.identity)}
          identityLabel={fieldConfig.identityLabel}
          identity2Label={fieldConfig.identity2 ? headerFor("identity2", fieldConfig) : undefined}
          onClose={() => setUpload(null)}
          onSave={handleImport}
        />
      )}
      {sentPopup && <SendSuccessModal title={sentPopup.title} message={sentPopup.message} details={sentPopup.details} onClose={() => setSentPopup(null)} />}
      {actionPopup && (
        <SendWarningModal
          eventId={eventId}
          eventTitle={event?.title || "this event"}
          mode={actionPopup}
          firstTime={firstTimeFor(actionPopup)}
          count={actionPopup === "download" ? downloadIds.length : sendTargets.length}
          billNote={billNote}
          channel={channel}
          onChannelChange={(c) => { setChannel(c); rememberChannel(eventId, c); void noteFor(actionPopup, sendTargets.map((t) => t._id), c); }}
          onCancel={() => setActionPopup(null)}
          onConfirm={() => void confirmAction()}
        />
      )}
      {resendAsk && (
        <SendWarningModal
          eventId={eventId}
          eventTitle={event?.title || "this event"}
          mode="resend"
          firstTime={false}
          count={resendAsk.length}
          billNote={billNote}
          channel={channel}
          onChannelChange={(c) => { setChannel(c); rememberChannel(eventId, c); void noteFor("resend", resendAsk.map(guestOf), c); }}
          onCancel={() => setResendAsk(null)}
          onConfirm={() => { const targets = resendAsk; setResendAsk(null); void confirmResend(targets); }}
        />
      )}
      {needSendFirst > 0 && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="send-first-title">
          <div className="w-full max-w-[460px] bg-white border border-[#E5E5E5] rounded-lg overflow-hidden">
            <div className="flex items-end gap-5 px-6 py-5 border-b border-[#E0E0E0]">
              <h2 id="send-first-title" className="flex-1 text-base font-medium text-[#15191C]">Send the invitations first</h2>
              <button type="button" onClick={() => setNeedSendFirst(0)} aria-label="Close" className="shrink-0 cursor-pointer"><Icon name="events/inv-panel-close" width={16} height={16} /></button>
            </div>
            <div className="flex flex-col items-center gap-4 px-6 py-8 text-center">
              <Icon name="events/warning" width={34} height={32} />
              <p className="text-sm text-[#15191C]/80 max-w-[360px]">
                {needSendFirst === 1 ? "1 of the selected guests has" : `${needSendFirst} of the selected guests have`} not been sent an invitation yet. On this event the invitation goes out first, then the card is made. Send the invitations to the selected guests, then download their cards.
              </p>
            </div>
            <div className="flex items-center justify-end gap-3 p-4 border-t border-[#E5E5E5]">
              <button type="button" onClick={() => setNeedSendFirst(0)} className="px-6 py-[11px] bg-white border border-[#DDD] rounded-lg text-base font-semibold text-black cursor-pointer">Close</button>
              <button type="button" onClick={() => { setNeedSendFirst(0); startAction("send"); }} className="px-6 py-[11px] bg-[#1F65FF] hover:bg-[#1A56DB] rounded-lg text-base font-semibold text-white cursor-pointer">Send invitations</button>
            </div>
          </div>
        </div>
      )}
      <InviteeFilterPanel
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        eventTitle={event?.title || "This event"}
        sessions={sessions.map((x) => ({ id: x._id!, name: x.name }))}
        value={filtersInForce}
        showInvitation={digitalInvites}
        showCards={printableCards}
        // guests answer on their digital invitation, so print-only events have no answers
        showFood={digitalInvites}
        food={foodQuestions}
        showRsvp={rsvpEnabled && digitalInvites}
        onApply={(f) => { setSessionFilter(f.session); setInvitationFilter(f.invitation); setPanelFilters({ cards: f.cards, food: f.food, rsvp: f.rsvp, sort: f.sort }); setSelectedIds([]); }}
      />
      <UploadTooLargeModal count={tooLarge} onClose={() => setTooLarge(null)} />
      <RepeatedGuestsModal
        repeats={repeats}
        onFix={() => { setRepeats(null); setUpload(null); }}
        onConfirm={() => { setRepeats(null); if (upload) void importPreviewFlight.current.run(() => prepareImport(upload.rows)); }}
      />
      {downloadOpen && downloadIds.length > 0 && <DownloadCardsModal eventId={eventId} eventTitle={event?.title || "this event"} inviteeIds={downloadIds} sessionId={filterSession?._id} onClose={() => setDownloadOpen(false)} />}
      {bill && (
        <SendBillModal quote={bill.quote} kind={bill.kind} busy={billBusy} error={billError} onCancel={() => setBill(null)} onFinish={payAndSend}
          onRequestPayment={isAdmin && bill.kind !== "download" ? () => void requestPayment() : undefined}
          onPayLater={() => void sendOnCredit()}
          onSettle={(note) => void settleAndSend(note)}
        />
      )}
      {recordOpen && owed && (
        <SendBillModal quote={owed} settleOnly busy={billBusy} error={billError} onCancel={() => setRecordOpen(false)} onFinish={() => undefined} onSettle={(note) => void recordPayment(note)} />
      )}
      <EditInviteeModal isOpen={!!editing} onClose={() => setEditing(null)} invitee={editing} onSave={saveEdit} />
      <DeleteInviteeModal isOpen={!!deletingId} askReason={needsReason(deletingId ? [deletingId] : [])} defaultChannels={removalDefaults(deletingId ? [deletingId] : [])} onClose={() => setDeletingId(null)} onConfirm={confirmDelete} />
      <DeleteInviteeModal isOpen={bulkOpen} askReason={needsReason(selectedIds)} defaultChannels={removalDefaults(selectedIds)} count={selectedIds.length} onClose={() => setBulkOpen(false)} onConfirm={deleteSelected} />
      {sampleReminder && (
        <SampleReminderModal
          columns={sampleColumns}
          onCancel={() => setSampleReminder(false)}
          onDownload={() => downloadInviteeTemplate(fieldConfig)}
          onContinue={() => { acknowledgeSampleReminder(eventId, sampleColumns); setSampleReminder(false); fileInput.current?.click(); }}
        />
      )}
      <AddInviteeChooserModal
        isOpen={showChooser}
        onClose={() => setShowChooser(false)}
        sessionOptions={sessionPickOptions}
        sessionId={targetSessionId}
        onSessionChange={setTargetSessionId}
        onChooseExcel={() => { setShowChooser(false); if (stillLoading()) return; if (sampleReminderAcknowledged(eventId, sampleColumns)) fileInput.current?.click(); else setSampleReminder(true); }}
        onChooseManual={() => { setShowChooser(false); setShowManualAdd(true); }}
      />
      <AddInviteeManualModal
        isOpen={showManualAdd}
        eventId={eventId}
        existingInvitees={invitees}
        fields={inviteeFieldsFor(fieldConfig)}
        sessionOptions={sessionPickOptions}
        sessionId={targetSessionId}
        onSessionChange={setTargetSessionId}
        identityLabel={fieldConfig.identityLabel}
        identity2Label={fieldConfig.identity2 ? headerFor("identity2", fieldConfig) : undefined}
        onClose={() => setShowManualAdd(false)}
        onSaved={async () => { await load(); notifyDbUpdate(); setListsReload((n) => n + 1); }}
      />

      {showHistory && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="history-title">
          <div className="bg-white rounded-lg max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl">
            <div className="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
              <h2 id="history-title" className="text-base font-medium text-gray-900">Delivery History</h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleClearHistory}
                  disabled={busy !== null || visibleHistory.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ButtonIcon name={busy === "clear" ? "spinner" : "trash"} className="w-3.5 h-3.5" />
                  {busy === "clear" ? "Clearing..." : "Clear history"}
                </button>
                <button type="button" onClick={() => setShowHistory(false)} aria-label="Close" className="text-gray-500 hover:text-gray-600 cursor-pointer">✕</button>
              </div>
            </div>
            <div className="p-6 overflow-auto flex-1">
              <table className="w-full text-left text-sm min-w-[560px]">
                <thead className="text-[#6B6B6B] border-b border-[#D3D3D3]">
                  <tr><th className="py-2 pr-3 font-medium">Invitee</th><th className="py-2 pr-3 font-medium">Channel</th><th className="py-2 pr-3 font-medium">Status</th><th className="py-2 pr-3 font-medium">Reason</th><th className="py-2 font-medium">When</th></tr>
                </thead>
                <tbody className="divide-y divide-[#EEEEEE] text-[#4B4F52]">
                  {visibleHistory.map((h) => (
                    <tr key={h._id}>
                      <td className="py-2.5 pr-3 text-gray-900">{typeof h.inviteeId === "object" && h.inviteeId ? h.inviteeId.name : "—"}</td>
                      <td className="py-2.5 pr-3">{h.channel}</td>
                      <td className="py-2.5 pr-3">{h.status === "SENT" ? pill("bg-[#C0FFD5] text-[#0F7A33]", "Sent") : h.status === "FAILED" ? pill("bg-rose-100 text-rose-700", "Failed") : pill("bg-gray-100 text-gray-700", h.status)}</td>
                      <td className="py-2.5 pr-3 text-rose-600 text-xs break-words max-w-[220px]">{h.failureReason || "—"}</td>
                      <td className="py-2.5 text-xs whitespace-nowrap">{formatDateTime(h.sentAt || h.createdAt, "—")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

            </div>
          </div>
        </div>
      )}
    </div>
  );
}
