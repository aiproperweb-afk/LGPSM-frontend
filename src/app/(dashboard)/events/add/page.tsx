"use client";

import { forgetEventCounts } from "@/components/EventSubNav";
import { isStaticTemplate, titleLimitOf } from "@/components/add-event/eventDraft";
import React, { Suspense, useEffect, useRef, useState } from "react";
import { createSingleFlight, keyForAttempt } from "@/utils/singleFlight";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useAlert } from "@/context/AlertContext";
import { eventService } from "@/services/eventService";
import { templateService } from "@/services/templateService";
import { useCategories } from "@/hooks/useCategories";
import { eventTypeForTemplate } from "@/utils/templateEventType";
import { useFormDraft } from "@/hooks/useFormDraft";
import EventWizard, { EventWizardSubmit } from "@/components/add-event/EventWizard";
import {
  EVENT_DRAFT_VERSION,
  EventDraft,
  createEmptyEventDraft,
  draftToCreatePayload,
  hasMeaningfulContent,
  normalizeEventDraft,
} from "@/components/add-event/eventDraft";
import { persistSessionsAndInvitees } from "@/components/add-event/persistEventExtras";

function AddEventContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { showAlert } = useAlert();

  // The draft is scoped to the signed-in user and kept until the backend confirms creation
  const draftState = useFormDraft<EventDraft>(`lgpsm:event-create-draft:${user?._id || "anonymous"}`, createEmptyEventDraft, {
    version: EVENT_DRAFT_VERSION,
    enabled: !!user?._id,
    normalize: normalizeEventDraft,
  });
  const { hydrated, update } = draftState;

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // "Add Event" beside an organizer opens the form already made out to them
  const askedFor = searchParams.get("organizer") || "";
  const organizerParam = user?.role === "ADMIN" && /^[0-9a-f]{24}$/i.test(askedFor) ? askedFor : "";
  const organizerChosen = !!draftState.value.organizerChosen;
  const appliedOrganizer = useRef<string | null>(null);
  useEffect(() => {
    // applied once, and again if the draft is discarded (the fresh one has not been made out to anyone)
    if (!hydrated || !organizerParam || (appliedOrganizer.current === organizerParam && organizerChosen)) return;
    appliedOrganizer.current = organizerParam;
    update((prev: EventDraft) => prev.organizerIds[0] === organizerParam
      ? { ...prev, organizerChosen: true }
      // a template chosen for someone else may not be this organizer's to use: it is chosen again
      : { ...prev, organizerIds: [organizerParam], organizerChosen: true, template: null });
  }, [hydrated, organizerParam, organizerChosen, update]);

  // "Create an Event" from the Templates page preselects that template (applied once the draft is loaded)
  const templateParam = searchParams.get("template");
  const appliedTemplate = useRef<string | null>(null);
  // true while a template named in the address is still being fetched: the "choose a template" dialog waits for it
  const categories = useCategories();
  const [templateLoading, setTemplateLoading] = useState(!!templateParam);
  useEffect(() => {
    // wait for the event categories too: a template with no event type of its own is matched to one of them
    if (!hydrated || categories.loading || !templateParam || appliedTemplate.current === templateParam) return;
    appliedTemplate.current = templateParam;
    templateService.getTemplateById(templateParam).then((res) => {
      if (res.success && res.data && res.data.isPublished !== false) {
        const t = res.data;
        const found = eventTypeForTemplate(t, categories.categoryOptions, categories.subcategoryOptionsFor);
        const cat = found?.categoryId || "";
        // the template also sets the event category and subcategory (a general template leaves them as they are)
        update((prev: EventDraft) => ({ ...prev, template: { id: t._id, name: t.name, previewKey: t.previewImageKey || null, staticCard: isStaticTemplate(t.templateData), cardDesign: t.cardDesign, titleMaxChars: titleLimitOf(t.templateData) }, ...(cat ? { categoryId: cat, subcategoryId: found?.subcategoryId || "" } : {}) }));
      }
    }).finally(() => setTemplateLoading(false));
  }, [hydrated, templateParam, update, categories.loading, categories.categoryOptions]);

  // One key per distinct request: sending the same event again (double click, retry after a lost answer, even after a reload) returns the
  // first result instead of creating a second event; a changed form is a new request and gets a new key
  const attemptName = `lgpsm:event-create-attempt:${user?._id || "anonymous"}`;
  const submitFlight = useRef(createSingleFlight());
  const handleSubmit = async (submission: EventWizardSubmit) => {
    await submitFlight.current.run((keepClosed) => createFromDraft(submission, keepClosed));
  };
  const createFromDraft = async ({ draft, sessionFiles }: EventWizardSubmit, keepClosed: () => void) => {
    let made = false;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const payload = draftToCreatePayload(draft);
      const key = keyForAttempt(window.localStorage, attemptName, JSON.stringify(payload), () => crypto.randomUUID());
      const res = await eventService.createEvent(payload, key);
      // POST /api/v1/events responds with { eventId, status, createdAt }
      const created = res.data as { eventId?: string } | undefined;
      const createdId = res.success ? created?.eventId : undefined;
      if (!createdId) {
        // Keep the draft so nothing typed is lost
        setSubmitError(res.message || "Failed to create event.");
        return;
      }

      // The event now exists. From here the button stays closed until this page is gone: the sessions and the next page take a moment, and
      // the filled form is still on screen meanwhile, so a second click there made a second event
      made = true;
      keepClosed();
      window.localStorage.removeItem(attemptName);
      draftState.clearDraft();

      try {
        const problems = await persistSessionsAndInvitees(createdId, draft, sessionFiles);
        if (problems.length > 0) {
          showAlert(`Event created, but some items were not saved: ${problems.join("; ")}`, "warning");
        }
      } catch {
        showAlert("Event created, but its sessions or invitees may not all be saved. Please check them on the event.", "warning");
      }
      forgetEventCounts(createdId); // the tab counts (sessions, guests) are re-read, not shown from before this save
      router.push(`/events/${createdId}`);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "An error occurred while creating the event.");
    } finally {
      if (!made) setSubmitting(false);
    }
  };

  return (
    <EventWizard
      heading="Add Event"
      draftHydrated={draftState.hydrated && !templateLoading && !(organizerParam && !organizerChosen)}
      draft={draftState.value}
      setDraft={draftState.update}
      draftStatus={draftState.status}
      draftSavedAt={hasMeaningfulContent(draftState.value) ? draftState.savedAt : null}
      onDismissDraftStatus={draftState.dismissStatus}
      onDiscardDraft={draftState.discardDraft}
      canDiscard
      submitLabel="Create Event"
      submitting={submitting}
      submitError={submitError}
      onSubmit={handleSubmit}
      onCancel={() => {
        if (hasMeaningfulContent(draftState.value)) {
          showAlert("Your draft is saved on this device. You can continue it from Add Event later.", "info");
        }
        router.push("/events");
      }}
    />
  );
}

export default function AddEventPage() {
  return (
    <Suspense fallback={null}>
      <AddEventContent />
    </Suspense>
  );
}
