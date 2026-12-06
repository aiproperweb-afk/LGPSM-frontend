"use client";

import { formatDate } from "@/utils/dateTime";
import { csvRow, csvBlob } from "@/utils/csv";
import PopupMessage from "@/components/common/PopupMessage";
import PageHeader from "@/components/common/PageHeader";
import React, { useState, useEffect } from "react";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { EarningsRecord } from "@/types/earnings";
import ChannelRatesCard from "@/components/settings/ChannelRatesCard";
import type { ChannelRates } from "@/utils/channelRates";
import EarningsStatsRow from "@/components/earnings/EarningsStatsRow";
import EarningsTable from "@/components/earnings/EarningsTable";
import { EarningsData, platformSettingsService } from "@/services/platformSettingsService";
import { parseEventDate } from "@/utils/eventUtils";
import { groupByOrganizer, matchesSearch, showPickedEvent } from "@/utils/earnings";

export default function EarningsPage() {
  const [activeTab, setActiveTab] = useState<"organizer" | "event">("organizer");
  // The platform's prices in force for new events. Each row below uses the prices of that event.
  const [rates, setRates] = useState<ChannelRates | null>(null);
  const [savingRate, setSavingRate] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  // By Organizer: the event each row is showing, by row id (none = the totals of all its events)
  const [pickedEvents, setPickedEvents] = useState<Record<string, string>>({});

  const [earnings, setEarnings] = useState<EarningsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Worked out on the server: invitations actually sent x the rate locked on each event. The figures refresh themselves (quietly, and
  // without touching a rate that is being typed).
  const [liveTick, setLiveTick] = useState(0);
  useLiveRefresh(() => setLiveTick((n) => n + 1), 30_000);
  useEffect(() => {
    let cancelled = false;
    const quiet = liveTick > 0;
    platformSettingsService.getEarnings().then((res) => {
      if (cancelled) return;
      if (res.success && res.data) {
        setEarnings(res.data);
      } else if (!quiet) {
        setLoadError(res.message || "Failed to load earnings.");
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [liveTick]);

  useEffect(() => {
    let cancelled = false;
    platformSettingsService.getPricing().then((res) => { if (!cancelled && res.success && res.data) setRates(res.data.channelRates); });
    return () => { cancelled = true; };
  }, [liveTick]);

  const fromDate = startDate.trim() ? parseEventDate(startDate) : null;
  const toDate = endDate.trim() ? parseEventDate(endDate) : null;
  if (toDate) toDate.setHours(23, 59, 59, 999);
  const inRange = (iso?: string) => {
    if (!fromDate && !toDate) return true;
    if (!iso) return false;
    const d = new Date(iso);
    return (!fromDate || d >= fromDate) && (!toDate || d <= toDate);
  };

  const eventRecords: EarningsRecord[] = (earnings?.events ?? [])
    .filter((ev) => inRange(ev.eventStart))
    .map((ev) => ({
      id: `evt_${ev.eventId}`,
      eventName: ev.eventName,
      organizer: ev.organizerName || "Organizer",
      dateOfPayment: ev.lastPaidAt ? formatDate(ev.lastPaidAt) : "—",
      paidAt: ev.lastPaidAt ?? null,
      invites: ev.invitesSent,
      rate: ev.ratePerInvitee,
      rates: ev.rates ?? undefined,
      amount: ev.amount ?? 0,
      eventStart: ev.eventStart,
    }));

  const organizerRecords = groupByOrganizer(eventRecords);

  const currentRecords = (activeTab === "organizer" ? organizerRecords.map((r) => showPickedEvent(r, pickedEvents[r.id])) : eventRecords).filter(
    (r) => !hiddenIds.includes(r.id)
  );
  const estimatedTotal = eventRecords.reduce((sum, r) => sum + r.amount, 0);
  const organizersBilled = organizerRecords.filter((r) => r.invites > 0).length;

  const handleSaveRates = async (next: ChannelRates) => {
    if (savingRate) return;
    setSavingRate(true);
    const res = await platformSettingsService.updateRates(next);
    setSavingRate(false);
    if (!res.success || !res.data) {
      setLoadError(res.message || "The prices could not be saved, so they are unchanged.");
      return;
    }
    setRates(res.data.channelRates);
    setSavedNotice("The new prices apply to new events and to events with nothing sent yet.");
    setLiveTick((n) => n + 1); // the rows are read again with the new prices
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === currentRecords.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(currentRecords.map((r) => r.id));
    }
  };

  const toggleSelectRow = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((i) => i !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  // Hides rows from this view only; nothing is deleted on the server
  const handleDeleteSelected = () => {
    setHiddenIds((prev) => [...prev, ...selectedIds]);
    setSelectedIds([]);
  };

  const exportCSV = () => {
    const headers = activeTab === "organizer"
      ? "Organizer,Event Name,Date of Payment,Invites,Rate (INR),Amount (INR)\n"
      : "Event Name,Organizer,Date of Payment,Invites,Rate (INR),Amount (INR)\n";

    const rows = currentRecords
      .map((r) =>
        activeTab === "organizer"
          ? csvRow([r.organizer, r.eventName, r.dateOfPayment, r.invites, r.mixedRates ? "Varies by event" : r.rate === null ? "Not set" : r.rate, r.amount])
          : csvRow([r.eventName, r.organizer, r.dateOfPayment, r.invites, r.rate === null ? "Not set" : r.rate, r.amount])
      )
      .join("\n");

    const blob = csvBlob(headers + rows);
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `earnings_${activeTab}_report.csv`;
    a.click();
  };

  const filteredRecords = currentRecords.filter((r) => matchesSearch(r, searchQuery));

  return (
    <div className="w-full min-h-full bg-white">
      <PageHeader title="Earnings" />

      <div className="px-4 sm:px-6 pt-7 w-full space-y-6 bg-white pb-24">
        {rates && <ChannelRatesCard key={JSON.stringify(rates)} title="Earnings Overview" rates={rates} saving={savingRate} onSave={handleSaveRates} />}
        <PopupMessage message={savedNotice} type="success" title="Prices updated" onClose={() => setSavedNotice(null)} />

        <p className="text-[11px] text-gray-500 font-medium -mt-2">
          Amounts are what each event&apos;s guests actually received, at that event&apos;s prices, before GST. An event with nothing sent yet follows the
          current prices; once invitations go out it keeps the prices they were sent at. An organizer with prices of their own is charged those.
          The Date of Payment is when the organizer last paid for that event online; “—” means nothing has been paid yet.
        </p>

        <PopupMessage message={loadError} onClose={() => setLoadError(null)} />

        <EarningsStatsRow estimatedTotal={estimatedTotal} organizersBilled={organizersBilled} loading={loading} />

        <EarningsTable
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          records={filteredRecords}
          onPickEvent={(rowId, eventId) => setPickedEvents((prev) => ({ ...prev, [rowId]: eventId }))}
          loading={loading}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          startDate={startDate}
          setStartDate={setStartDate}
          endDate={endDate}
          setEndDate={setEndDate}
          selectedIds={selectedIds}
          toggleSelectAll={toggleSelectAll}
          toggleSelectRow={toggleSelectRow}
          onDeleteSelected={handleDeleteSelected}
          onHideRow={(id) => { setHiddenIds((prev) => [...prev, id]); setSelectedIds((prev) => prev.filter((x) => x !== id)); }}
          onExportCSV={exportCSV}
        />
      </div>
    </div>
  );
}
