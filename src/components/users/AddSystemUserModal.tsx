"use client";

import React, { useState } from "react";
import PopupMessage from "@/components/common/PopupMessage";
import ContactPhoneInput from "@/components/common/ContactPhoneInput";
import PasswordField from "@/components/common/PasswordField";
import CustomDropdown from "@/components/common/CustomDropdown";
import { userService } from "@/services/userService";
import type { UserData } from "@/services/tokenStorage";

interface Props {
  /** Admins add a system user for one organizer: the Organizer field is shown and must be chosen */
  isAdmin: boolean;
  organizers?: UserData[];
  /** Pre-selected organizer (the one already chosen on the page, or the event's own organizer) */
  initialOrganizerId?: string;
  /** The organizer cannot be changed here (opened from an event: it is that event's organizer) */
  lockOrganizer?: boolean;
  onClose: () => void;
  /** "Assign User" after adding: on to choosing the event and sessions for the person just added */
  onAssign: (userId: string, organizerId: string) => void;
  /** Called with the new account and the organizer it was added for */
  onCreated: (user: UserData, organizerId: string) => void | Promise<void>;
}

const organizerLabel = (o: UserData) => `${(o.profile?.organizationName as string) || o.fullName}${(o.profile?.organizationName as string) ? ` · ${o.fullName}` : ""}`;

/** The "Add User" form, used by the Add User page and by All Users, so a system user can be added from either without leaving the page. */
export default function AddSystemUserModal({ isAdmin, organizers = [], initialOrganizerId = "", lockOrganizer = false, onClose, onCreated, onAssign }: Props) {
  // the person just added: the window then offers the two ways on, as the app does
  const [added, setAdded] = useState<{ id: string; name: string; email: string; organizerId: string; notice?: string } | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  // From an event the organizer is that event's own and is not asked. Otherwise the one chosen here, else the one already chosen on the
  // page (which can arrive after this window opens: the event is still being loaded)
  const organizerId = lockOrganizer ? initialOrganizerId : picked ?? initialOrganizerId;
  const setOrganizerId = (id: string) => setPicked(id);
  const [form, setForm] = useState({ userName: "", contactNo: "", email: "", password: "" });
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const missingOrganizer = isAdmin && !organizerId;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (missingOrganizer) { setFormError("Select the organizer this user is being added for."); return; }
    if (!form.userName.trim()) { setFormError("Enter the user name."); return; }
    if (form.userName.trim().length < 2) { setFormError("The name must be at least 2 characters."); return; }
    if (form.contactNo.length !== 10) { setFormError("Enter a valid 10-digit contact number."); return; }
    setIsSubmitting(true);
    setFormError(null);
    const res = await userService.createUser({
      fullName: form.userName.trim(),
      email: form.email.trim(),
      phone: form.contactNo.trim() || undefined,
      password: form.password,
      role: "SYSTEM_USER",
      ...(isAdmin ? { organizerId } : {}),
    });
    setIsSubmitting(false);
    if (!res.success || !res.data) { setFormError(res.message || "Failed to create user."); return; }
    await onCreated(res.data, organizerId);
    setAdded({ id: res.data._id || "", name: form.userName.trim(), email: form.email.trim(), organizerId, notice: res.notice });
  };

  const addAnother = () => {
    setForm({ userName: "", contactNo: "", email: "", password: "" });
    setFormError(null);
    setAdded(null);
  };

  if (added) {
    return (
      <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 animate-overlay" role="dialog" aria-modal="true" aria-labelledby="user-added-title">
        <div className="bg-white rounded-lg shadow-2xl max-w-[486px] w-full p-6 space-y-4 overflow-y-auto animate-modal max-h-[calc(100dvh-2rem)]">
          <h3 id="user-added-title" className="text-lg font-semibold text-[#15191C]">User added</h3>
          <p className="text-sm text-[#4B4F52] break-words">{added.name} was added and can sign in with {added.email} and the temporary password you set. Share it with them and ask them to change it after signing in.</p>
          {added.notice && <p role="alert" className="text-sm font-medium text-[#854D0E] bg-[#FFFBEB] border border-[#FDE68A] rounded-md p-3">{added.notice}</p>}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-[11px] text-sm font-semibold text-[#595D60] hover:underline cursor-pointer mr-auto">Done</button>
            <button type="button" onClick={addAnother} className="px-5 py-[11px] bg-[#E6EAED] hover:bg-[#DCE1E5] rounded-lg text-base font-semibold text-[#595D60] cursor-pointer">Add another user</button>
            <button type="button" autoFocus onClick={() => onAssign(added.id, added.organizerId)} className="px-5 py-[11px] bg-[#1F65FF] hover:bg-[#1A56DB] rounded-lg text-base font-semibold text-white cursor-pointer">Assign User</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 animate-overlay" role="dialog" aria-modal="true" aria-labelledby="add-user-title">
      <div className="bg-white rounded-lg shadow-2xl max-w-[486px] w-full overflow-y-auto animate-modal max-h-[calc(100dvh-2rem)]">
        <div className="px-6 py-5 border-b border-[#E0E0E0] flex items-center justify-between">
          <h3 id="add-user-title" className="text-base font-medium text-[#15191C]">Add User</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-500 hover:text-gray-600 cursor-pointer">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={submit} noValidate={false} className="px-6 pt-5 space-y-5">
          {/* Admins: which organizer the new system user belongs to (required) */}
          {isAdmin && !lockOrganizer && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#15191C]">Organizer<span className="text-red-500 ml-0.5">*</span></label>
              <CustomDropdown
                portal
                value={organizerId}
                onChange={(v) => { setOrganizerId(v); setFormError(null); }}
                options={organizers.map((o) => ({ value: o._id, label: organizerLabel(o) }))}
                placeholder="Select an organizer"
                ariaLabel="Organizer this user is added for"
                invalid={!!formError && missingOrganizer}
                emptyMessage="No organizers yet"
              />
              <p className="text-xs text-[#6B6B6B]">The user is added to this organizer's system users.</p>
            </div>
          )}

              {/* User Name */}
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-[#15191C]">
                  User Name<span className="text-red-500 ml-0.5">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Enter User Name"
                  value={form.userName}
                  onChange={(e) => setForm({ ...form, userName: e.target.value })}
                  className="w-full min-h-[47px] px-3.5 py-3 bg-[#FAFAFA] border border-[#E0E0E0] rounded-md text-xs text-gray-800 placeholder:text-[#6B6B6B] focus:outline-none focus:border-black transition-colors"
                />
              </div>

              {/* Contact No */}
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-[#15191C]">
                  Contact No<span className="text-red-500 ml-0.5">*</span>
                </label>
                <ContactPhoneInput
                  required
                  placeholder="Enter Contact No"
                  value={form.contactNo}
                  onValueChange={(v) => setForm((f) => ({ ...f, contactNo: v }))}
                  onPicked={(c) => setForm((f) => ({ ...f, userName: f.userName.trim() ? f.userName : c.name, email: f.email.trim() ? f.email : c.email }))}
                  className="w-full min-h-[47px] px-3.5 py-3 bg-[#FAFAFA] border border-[#E0E0E0] rounded-md text-xs text-gray-800 placeholder:text-[#6B6B6B] focus:outline-none focus:border-black transition-colors"
                />
              </div>

              {/* Email */}
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-[#15191C]">
                  Email<span className="text-red-500 ml-0.5">*</span>
                </label>
                <input
                  type="email"
                  required
                  placeholder="Enter Email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full min-h-[47px] px-3.5 py-3 bg-[#FAFAFA] border border-[#E0E0E0] rounded-md text-xs text-gray-800 placeholder:text-[#6B6B6B] focus:outline-none focus:border-black transition-colors"
                />
              </div>

              {/* Temporary Password */}
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-[#15191C]">
                  Temporary Password<span className="text-red-500 ml-0.5">*</span>
                </label>
                <PasswordField
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full min-h-[47px] px-3.5 py-3 bg-[#FAFAFA] border border-[#E0E0E0] rounded-md text-xs text-gray-800 placeholder:text-[#6B6B6B] focus:outline-none focus:border-black transition-colors"
                />
              </div>

              <PopupMessage message={formError} />

              <div className="-mx-6 mt-6 px-6 py-4 border-t border-[#E0E0E0] flex items-center justify-end gap-3">
                <button type="submit" disabled={isSubmitting || missingOrganizer} title={missingOrganizer ? (lockOrganizer ? "Loading this event's organizer…" : "Select an organizer first") : undefined} className="px-6 py-[11px] bg-[#1F65FF] hover:bg-[#1A56DB] text-white text-base font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                  {isSubmitting ? "Adding..." : "Add"}
                </button>
              </div>
        </form>
      </div>
    </div>
  );
}
