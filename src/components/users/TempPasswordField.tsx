"use client";

import React, { useEffect, useState } from "react";
import PasswordField from "@/components/common/PasswordField";
import { userService } from "@/services/userService";

/** The password set for a system user, on the Edit window: it can be shown but not changed. It is gone once the user chooses their own. */
export default function TempPasswordField({ userId }: { userId: string }) {
  // undefined: still loading
  const [result, setResult] = useState<{ password: string | null; failed?: boolean }>();

  useEffect(() => {
    let live = true;
    userService.getTemporaryPassword(userId)
      .then((r) => { if (live) setResult(r.success && r.data ? { password: r.data.password } : { password: null, failed: true }); })
      .catch(() => { if (live) setResult({ password: null, failed: true }); });
    return () => { live = false; };
  }, [userId]);

  const input = "w-full min-h-[47px] px-3.5 py-3 bg-[#F0F0F0] border border-[#E0E0E0] rounded-md text-xs text-gray-800 placeholder:text-[#6B6B6B] focus:outline-none cursor-default";
  return (
    <div className="space-y-1.5">
      <label htmlFor="temp-password" className="text-sm font-medium text-[#15191C]">Temporary Password</label>
      {result?.password
        ? <PasswordField id="temp-password" readOnly value={result.password} autoComplete="off" className={input} />
        : <input id="temp-password" readOnly value="" placeholder={!result ? "Loading..." : result.failed ? "Could not be loaded" : "Not available"} className={input} />}
      {result && !result.password && !result.failed && (
        <p className="text-xs text-[#6B6B6B]">The user has set their own password, or this account was added before passwords could be viewed.</p>
      )}
    </div>
  );
}
