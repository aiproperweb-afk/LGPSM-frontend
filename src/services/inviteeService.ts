import { listAllPages } from "./listAll";
import { whileLoadingExcel } from "@/utils/excelLoading";
import { apiClient, ApiResponse } from "./apiClient";

export interface SessionAccessItem {
  sessionId: string;
  allowed: boolean;
}

export interface InviteeData {
  _id?: string;
  id?: string;
  eventId: string;
  name: string;
  email?: string;
  mobile?: string;
  company?: string;
  /** e.g. "Employee ID: 4521" */
  professionalIdentity?: string;
  guestCount?: number;
  dietaryPreference?: string;
  dietarySelections?: { title: string; value: string }[];
  category?: string;
  qrCode?: string;
  registrationStatus?: "pending" | "confirmed" | "checked_in" | "cancelled";
  sessionAccess?: SessionAccessItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateInviteePayload {
  name: string;
  /** "No of Guests": how many people this guest's pass admits */
  guestCount?: number;
  email?: string;
  mobile?: string;
  company?: string;
  companyName?: string;
  professionalIdentity?: string;
  secondaryIdentity?: string;
  /** the Rotary card prints it */
  foodType?: "VEG" | "NON_VEG" | "NONE";
  category?: string;
  dietaryPreference?: string;
  dietarySelections?: { title: string; value: string }[];
  rsvpStatus?: "PENDING" | "ACCEPTED" | "DECLINED";
  sessionAccess?: SessionAccessItem[];
}

export interface BulkSessionAccessPayload {
  inviteeIds: string[];
  sessionAccess: SessionAccessItem[];
}

export type ImportMode = "REPLACE" | "APPEND";

/** An uploaded list the organizer deleted once it had no guests: kept as history */
export interface RemovedInviteeList {
  id: string;
  name: string;
  createdAt?: string | null;
  importedCount: number | null;
  removedAt: string;
  uploadedBy?: { name: string } | null;
  removedBy?: { name: string } | null;
}

export interface InviteeSetInfo {
  /** "legacy" is the list of guests added by hand or before lists were tracked */
  id: string;
  name: string;
  /** SESSION: a session's own view of the guests who come from other lists (not an upload) */
  source: "EXCEL" | "MANUAL" | "SESSION";
  /** The session the list was uploaded for; null for the whole event */
  sessionId?: string | null;
  mode: ImportMode;
  createdAt: string | null;
  uploadedBy: { id: string; name: string; role: string } | null;
  importedCount: number | null;
  /** When the first and the latest invitation from this list were handed over (null when none was sent) */
  firstSentAt?: string | null;
  lastSentAt?: string | null;
  /** Active guests now in the list */
  total: number;
  sent: number;
  notSent: number;
  /** Alias of notSent (older responses) */
  unsent: number;
  failed: number;
  /** Delivery attempted, outcome never settled: not failed, not "never invited" */
  unknown: number;
  rsvp: number;
  checkedIn: number;
  /** Decided by the server */
  locked: boolean;
  lockReasons: { sentGuests: number; answeredRsvp: number; checkedIn: number } | null;
  replaceableGuests: number;
  /** Whether the list can be deleted now, and why not */
  deletable?: boolean;
  deleteBlockedReason?: string | null;
  /** A session that keeps another session's guests: changed through that session */
  shared?: boolean;
}

export type DeliveryState = "NOT_SENT" | "SENT" | "FAILED" | "UNKNOWN";

export interface InviteeSetMember {
  id: string;
  name: string;
  email: string | null;
  mobile: string | null;
  company?: string | null;
  guestCount?: number;
  delivery: DeliveryState;
  rsvpStatus: "PENDING" | "ACCEPTED" | "DECLINED";
  checkedIn: boolean;
  /** the uploaded list the guest belongs to */
  setId?: string;
  setName?: string;
  /** the sessions the guest can enter, and how many sessions the event has */
  sessions?: string[];
  sessionCount?: number;
}

/** What an import would do, worked out by the server from the same checks as the real import; nothing is written */
export interface ImportPreview {
  totalRows: number;
  validNew: number;
  duplicateRows: number;
  matchedExistingGuests: number;
  /** Of the matched guests, how many were already invited (or sit in a list that was sent) */
  alreadyInvited?: number;
  existingActive: number;
  lockedGuestsKept: number;
  /** Of those, guests who were actually invited / not yet invited but in an already-sent (locked) list */
  lockedInvitedKept?: number;
  lockedNotInvitedKept?: number;
  failedKept: number;
  unknownKept: number;
  wouldSetAside: number;
  /** guests who would leave the chosen session but stay in others */
  removedFromSession?: number;
  preservedSets: number;
  rejectedRows: number;
  errors: { row: number; error: string }[];
}

export interface ImportExcelResult {
  dryRun?: boolean;
  preview?: ImportPreview;
  totalRows: number;
  imported: number;
  updated?: number;
  // Not-yet-invited invitees of an earlier list that this upload replaced (archived, never deleted)
  removed?: number;
  /** Guests whose delivery failed or never settled: always kept */
  failedKept?: number;
  unknownKept?: number;
  archived?: number;
  /** Rows that matched a guest who has already been invited: they are not imported again */
  alreadyInvited?: number;
  /** Lists an invitation was already sent from; kept whole */
  preservedSets?: number;
  setId?: string | null;
  mode?: ImportMode;
  rejected: number;
  duplicateCount: number;
  /** Rows that matched an existing guest whose differing details were kept */
  notices?: { row: number; message: string }[];
  errors?: { row: number; error: string }[];
}

export const inviteeService = {
  /**
   * Create invitee
   * POST /api/v1/events/:eventId/invitees
   */
  async createInvitee(eventId: string, payload: CreateInviteePayload): Promise<ApiResponse<InviteeData>> {
    return apiClient<InviteeData>(`/api/v1/events/${eventId}/invitees`, {
      method: "POST",
      body: JSON.stringify(payload),
    }, true);
  },

  /**
   * List invitees for event
   * GET /api/v1/events/:eventId/invitees
   */
  async getInvitees(eventId: string, options: { page?: number; limit?: number } = {}): Promise<ApiResponse<InviteeData[]>> {
    const onePage = (page: number, limit: number) => {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      return apiClient<InviteeData[]>(`/api/v1/events/${eventId}/invitees?${params}`, { method: "GET" }, true);
    };
    // No page asked for: the whole list (screens that filter, count and select in the browser need every guest)
    if (options.page === undefined && options.limit === undefined) return listAllPages((page) => onePage(page, 100));
    return onePage(options.page ?? 1, options.limit ?? 100);
  },

  /**
   * Get invitee by ID
   * GET /api/v1/invitees/:inviteeId
   */
  async getInvitee(inviteeId: string): Promise<ApiResponse<InviteeData>> {
    return apiClient<InviteeData>(`/api/v1/invitees/${inviteeId}`, {
      method: "GET",
    }, true);
  },

  /**
   * Update invitee
   * PATCH /api/v1/invitees/:inviteeId
   */
  async updateInvitee(inviteeId: string, payload: Partial<CreateInviteePayload>): Promise<ApiResponse<InviteeData>> {
    return apiClient<InviteeData>(`/api/v1/invitees/${inviteeId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }, true);
  },

  /**
   * Delete invitee
   * DELETE /api/v1/invitees/:inviteeId
   */
  /** The reason (and where to send it) is told to the guest when a channel is chosen */
  async deleteInvitee(inviteeId: string, removal?: { reason: string; email: boolean; whatsapp: boolean }): Promise<ApiResponse> {
    return apiClient(`/api/v1/invitees/${inviteeId}`, {
      method: "DELETE",
      ...(removal ? { body: JSON.stringify({ reason: removal.reason, notify: { email: removal.email, whatsapp: removal.whatsapp } }) } : {}),
    }, true);
  },

  /** Deletes many guests of one event in one request (the same rules as deleting one: a guest with history is set aside, not erased) */
  async bulkDeleteInvitees(eventId: string, inviteeIds: string[], removal?: { reason: string; email: boolean; whatsapp: boolean }): Promise<ApiResponse<{ requested: number; deleted: number; setAside: number; failed: { inviteeId: string; code: string }[] }>> {
    return apiClient(`/api/v1/events/${eventId}/invitees/bulk-delete`, {
      method: "POST",
      body: JSON.stringify({ inviteeIds, ...(removal ? { reason: removal.reason, notify: { email: removal.email, whatsapp: removal.whatsapp } } : {}) }),
    }, true);
  },

  /** Takes guests out of one session only; those who can attend no other session come back in `onlyThisSession` */
  async removeFromSession(eventId: string, sessionId: string, inviteeIds: string[]): Promise<ApiResponse<{ removed: number; onlyThisSession: string[]; notInSession: number }>> {
    return apiClient(`/api/v1/events/${eventId}/invitees/session-access/remove`, { method: "POST", body: JSON.stringify({ sessionId, inviteeIds }) }, true);
  },

  /**
   * Import invitees from Excel file (.xlsx / .xls)
   * POST /api/v1/events/:eventId/invitees/import
   */
  // The latest upload replaces the not-yet-invited list (for the event, or for one session when sessionId is given)
  async getInviteeSets(eventId: string): Promise<ApiResponse<{ sets: InviteeSetInfo[]; sessionLists?: InviteeSetInfo[]; removedLists?: RemovedInviteeList[]; hasSent: boolean; archivedCount: number; /** every active guest of the event */ totalGuests?: number }>> {
    return apiClient(`/api/v1/events/${eventId}/invitees/sets`, { method: "GET" }, true);
  },

  /** Deletes a list: guests with no other list or session leave the event. The server refuses it before the event is over once guests were contacted. */
  async removeList(eventId: string, setId: string): Promise<ApiResponse<{ guestsRemoved: number; guestsKept: number; session: string | null }>> {
    return apiClient(`/api/v1/events/${eventId}/invitees/sets/${setId}`, { method: "DELETE" }, true);
  },

  /** Renames an open uploaded list */
  async renameList(eventId: string, setId: string, name: string): Promise<ApiResponse> {
    return apiClient(`/api/v1/events/${eventId}/invitees/sets/${setId}`, { method: "PATCH", body: JSON.stringify({ name }) }, true);
  },


  /** Deletes all of the event's invitee lists, only while nothing has been sent (the card's guest details changed after the Excel sample was downloaded) */
  async clearUnusedLists(eventId: string): Promise<ApiResponse<{ deletedInvitees: number; deletedLists: number }>> {
    return apiClient(`/api/v1/events/${eventId}/invitees/sets/clear`, { method: "POST" }, true);
  },

  /** One page (50) of the guests in a list; setId "all" covers every list. `q` searches name, email, mobile and company on the server. */
  async getSetMembers(eventId: string, setId: string, page = 1, q = "", limit?: number): Promise<ApiResponse<{ members: InviteeSetMember[]; total: number; page: number; limit: number }>> {
    return apiClient(`/api/v1/events/${eventId}/invitees/sets/${setId}/members?page=${page}${limit ? `&limit=${limit}` : ""}${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ""}`, { method: "GET" }, true);
  },

  async importExcel(eventId: string, file: File, sessionId?: string, mode: ImportMode = "REPLACE", options: { dryRun?: boolean } = {}): Promise<ApiResponse<ImportExcelResult>> {
    const formData = new FormData();
    formData.append("mode", mode);
    if (options.dryRun) formData.append("dryRun", "true");
    if (sessionId) formData.append("sessionId", sessionId);
    formData.append("file", file);

    // the loading bar covers every upload, from wherever it was started
    return whileLoadingExcel(file.name, () => apiClient<ImportExcelResult>(
      `/api/v1/events/${eventId}/invitees/import`,
      {
        method: "POST",
        body: formData,
      },
      true
    ));
  },

  /**
   * Update single invitee session access
   * PUT /api/v1/invitees/:inviteeId/session-access
   */
  async updateSessionAccess(
    inviteeId: string,
    sessionAccess: SessionAccessItem[]
  ): Promise<ApiResponse<InviteeData>> {
    return apiClient<InviteeData>(
      `/api/v1/invitees/${inviteeId}/session-access`,
      {
        method: "PUT",
        body: JSON.stringify({ sessionAccess }),
      },
      true
    );
  },

  /**
   * Bulk update session access for multiple invitees
   * PUT /api/v1/events/:eventId/invitees/session-access/bulk
   */
  async bulkUpdateSessionAccess(
    eventId: string,
    payload: BulkSessionAccessPayload
  ): Promise<ApiResponse<{ updatedCount: number }>> {
    return apiClient<{ updatedCount: number }>(
      `/api/v1/events/${eventId}/invitees/session-access/bulk`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
      true
    );
  },
};
