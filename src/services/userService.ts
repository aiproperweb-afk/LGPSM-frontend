import type { ChannelRates } from "@/utils/channelRates";
import { listAllPages } from "./listAll";
import { apiClient, ApiResponse } from "./apiClient";
import { UserData, tokenStorage } from "./tokenStorage";
import { mediaService } from "./mediaService";

// Fields accepted by PATCH /api/users/profile
export interface UpdateProfilePayload {
  fullName?: string;
  phone?: string;
  profile?: Record<string, unknown>;
  organization?: { name: string; phone?: string; whatsapp?: string; email?: string; address?: string; website?: string; /** optional and not verified yet; omitted = leave the saved one */ gstNumber?: string };
}

export interface OrganizerEraseSummary { name: string; email: string; events: number; openEvents: number; invitees: number; checkIns: number; invoices: number; systemUsers: number; templates: number; amountDue: number; currency: string }

export interface OrganizerRate { customRate: number | null; defaultRate: number | null; effectiveRate: number | null; currency: string; channelRates: ChannelRates; defaultChannelRates: ChannelRates; customChannelRates: boolean }

export const userService = {
  getTemporaryPassword: (id: string) => apiClient<{ password: string | null }>(`/api/users/${id}/temporary-password`, { method: "GET" }, true),

  /** Admin: the rate charged per invitee to one organizer (their own when set, otherwise the platform rate) */
  getOrganizerRate: (id: string) => apiClient<OrganizerRate>(`/api/users/${id}/rate`, { method: "GET" }, true),
  /** Admin: set the organizer's own price per channel; null removes it so the platform prices apply again */
  setOrganizerRates: (id: string, channelRates: ChannelRates | null) => apiClient<OrganizerRate>(`/api/users/${id}/rate`, { method: "PUT", body: JSON.stringify({ channelRates }) }, true),

  async getProfile(): Promise<ApiResponse<UserData>> {
    const response = await apiClient<UserData>("/api/users/profile", { method: "GET" }, true);
    if (response.success && response.data) {
      tokenStorage.setUser(response.data);
    }
    return response;
  },

  async updateProfilePhoto(file: File): Promise<ApiResponse<UserData>> {
    const uploaded = await mediaService.uploadImage(file, "AVATAR");
    if (!uploaded.success || !uploaded.data?.key) {
      return {
        success: false,
        message: uploaded.message || "Failed to upload profile photo.",
        ...(uploaded.status !== undefined ? { status: uploaded.status } : {}),
      };
    }

    const existingProfile = tokenStorage.getUser()?.profile || {};
    const saved = await this.updateProfile({
      profile: { ...existingProfile, avatarKey: uploaded.data.key },
    });
    if (saved.success && saved.data) {
      saved.data.profile = {
        ...saved.data.profile,
        avatarKey: uploaded.data.key,
        ...(uploaded.data.publicUrl ? { avatarUrl: uploaded.data.publicUrl } : {}),
      };
      tokenStorage.setUser(saved.data);
    }
    return saved;
  },

  async updateProfile(payload: UpdateProfilePayload): Promise<ApiResponse<UserData>> {
    const response = await apiClient<UserData>(
      "/api/users/profile",
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
      true
    );

    if (response.success && response.data) {
      tokenStorage.setUser(response.data);
    }
    return response;
  },

  /** A code to the profile's mobile number, and typing it in */
  sendPhoneCode: () => apiClient<{ sent: boolean }>("/api/users/me/phone/send", { method: "POST", body: "{}" }, true),
  verifyPhone: (code: string) => apiClient<{ verified: boolean }>("/api/users/me/phone/verify", { method: "POST", body: JSON.stringify({ code }) }, true),
  /** Verifying the sign-in email of an account an administrator created: a code to it, and typing it in */
  sendEmailCode: () => apiClient<{ sentTo: string }>("/api/users/me/email/verify/send", { method: "POST", body: "{}" }, true),
  verifyEmail: (code: string) => apiClient<{ verified: boolean }>("/api/users/me/email/verify/confirm", { method: "POST", body: JSON.stringify({ code }) }, true),
  /** Changing the sign-in email: the password and the new address, then the code sent there */
  requestEmailChange: (newEmail: string, password: string) => apiClient<{ sentTo: string }>("/api/users/me/email", { method: "POST", body: JSON.stringify({ newEmail, password }) }, true),
  confirmEmailChange: (code: string) => apiClient<{ email: string }>("/api/users/me/email/confirm", { method: "POST", body: JSON.stringify({ code }) }, true),

  /**
   * Change own password (verifies the current password)
   * PATCH /api/users/me/password
   */
  async changePassword(currentPassword: string, newPassword: string): Promise<ApiResponse<{ updated: boolean }>> {
    return apiClient<{ updated: boolean }>(
      "/api/users/me/password",
      {
        method: "PATCH",
        body: JSON.stringify({ currentPassword, newPassword }),
      },
      true
    );
  },

  /**
   * Create sub-user (ADMIN / ORGANIZER requirement)
   * POST /api/users/
   */
  async createUser(payload: {
    fullName: string;
    email: string;
    password?: string;
    role?: "ADMIN" | "ORGANIZER" | "SYSTEM_USER";
    phone?: string;
    profile?: { organizationName?: string; organizationType?: "INDIVIDUAL" | "ORGANIZATION"; logoKey?: string; invitationChannel?: "EMAIL" | "WHATSAPP" | "BOTH" };
    /** Admin only: the organizer the new staff account is added for */
    organizerId?: string;
  }): Promise<ApiResponse<UserData>> {
    return apiClient<UserData>(
      "/api/users/",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      true
    );
  },

  /** `organizerId` (admin only) narrows the list to the staff of that one organizer */
  async getUsers(role?: string, organizerId?: string, options: { includeInactive?: boolean } = {}): Promise<ApiResponse<UserData[]>> {
    return listAllPages((page) => {
      const params = new URLSearchParams({ page: String(page), limit: "100" });
      if (role) params.set("role", role);
      if (organizerId) params.set("organizerId", organizerId);
      // admins only: deactivated accounts as well (the server ignores it for anyone else)
      if (options.includeInactive) params.set("includeInactive", "true");
      return apiClient<UserData[]>(`/api/users?${params.toString()}`, { method: "GET" }, true);
    });
  },

  async deleteUser(userId: string): Promise<ApiResponse<any>> {
    return apiClient<any>(`/api/users/${userId}`, { method: "DELETE" }, true);
  },

  /** Admin: what deleting an organizer would erase, for the warning shown first */
  getEraseSummary: (id: string) => apiClient<OrganizerEraseSummary>(`/api/users/${id}/erase-summary`, { method: "GET" }, true),
  /** Admin: delete an organizer permanently, with their events, invitees, check-ins and invoices */
  eraseOrganizer: (id: string) => apiClient<OrganizerEraseSummary>(`/api/users/${id}/erase`, { method: "POST", body: JSON.stringify({ confirm: true }) }, true),

  async updateUser(
    userId: string,
    payload: { fullName?: string; email?: string; phone?: string; password?: string; isActive?: boolean; profile?: { organizationName?: string; organizationType?: "INDIVIDUAL" | "ORGANIZATION" } }
  ): Promise<ApiResponse<UserData>> {
    return apiClient<UserData>(
      `/api/users/${userId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
      true
    );
  },
};
