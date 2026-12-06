"use client";

import { useEffect, useState } from "react";
import CustomAlertModal from "@/components/common/CustomAlertModal";
import { notificationService, notifyNotificationsChanged } from "@/services/notificationService";
import { formatDateTime } from "@/utils/dateTime";

/**
 * Tells a person whose account an administrator switched back on, once, the next time they are signed in.
 * The notice is marked as read when shown, so it does not come back.
 */
export default function AccountReactivatedNotice() {
  const [when, setWhen] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const res = await notificationService.getUserNotifications(true, 1, 50);
      if (!alive || !res.success || !Array.isArray(res.data)) return;
      const found = res.data.filter((n) => n.type === "ACCOUNT_REACTIVATED");
      if (found.length === 0) return;
      const latest = found.reduce((a, b) => (new Date(b.createdAt) > new Date(a.createdAt) ? b : a));
      setWhen(formatDateTime(latest.createdAt));
      await Promise.all(found.map((n) => notificationService.markAsRead(n._id)));
      notifyNotificationsChanged();
    })();
    return () => { alive = false; };
  }, []);

  return (
    <CustomAlertModal
      isOpen={when !== null}
      onClose={() => setWhen(null)}
      type="success"
      title="Your account is active again"
      message={`An administrator turned your account back on on ${when ?? ""}. You can use EventQRapp as before.`}
      buttonText="Got it"
    />
  );
}
