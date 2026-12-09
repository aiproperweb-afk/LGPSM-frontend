"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { authService } from "@/services/authService";
import {
  AuthAlert,
  AuthBackLink,
  AuthHeader,
  AuthLoadingShell,
  AuthPage,
  PasswordInput,
  Spinner,
  authInputClass,
  authLabelClass,
  authLinkClass,
  authPrimaryButtonClass,
} from "@/components/auth/AuthLayouts";
import { parsePortalMode, portalRole, signinHref } from "@/components/auth/authPortal";
import CodeEntry from "@/components/auth/CodeEntry";
import type { ApiResponse } from "@/services/apiClient";
import { cleanEmail, emailProblem, passwordProblem, PASSWORD_HINT } from "@/utils/formRules";
import { INPUT_PLACEHOLDERS } from "@/constants/placeholders";
import { ERROR_MESSAGES } from "@/constants/errorMessages";

type ForgotStage = "request" | "code" | "reset" | "done";

function ForgotPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenFromUrl = searchParams.get("token") || "";
  const { mode } = parsePortalMode(searchParams.get("mode"), "organizer");
  const loginHref = signinHref(mode);
  const role = portalRole(mode);

  // An older emailed link (with its token) still goes straight to the new password; the usual way is the emailed code
  const [stage, setStage] = useState<ForgotStage>(tokenFromUrl ? "reset" : "request");
  const [email, setEmail] = useState("");
  const [resetToken, setResetToken] = useState(tokenFromUrl);
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [touched, setTouched] = useState({ password: false, repeat: false });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const goBack = () => {
    setErrorMessage("");
    if (stage === "code") setStage("request");
    else if (stage === "reset" && !tokenFromUrl) setStage("code");
    else router.push(loginHref);
  };

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    const problem = emailProblem(email);
    if (problem) { setErrorMessage(problem); return; }
    setIsSubmitting(true);
    try {
      const res = await authService.requestResetCode(cleanEmail(email), role);
      if (res.success) { setEmail(cleanEmail(email)); setStage("code"); }
      else setErrorMessage(res.message || "Failed to process request. Please try again.");
    } catch {
      setErrorMessage(ERROR_MESSAGES.network.genericFailure);
    } finally {
      setIsSubmitting(false);
    }
  };

  // The code boxes ask for these: a right code moves on to the new password; "Resend code" sends a fresh code to the same address
  const verifyCode = async (code: string): Promise<ApiResponse<unknown>> => {
    const res = await authService.verifyResetCode(email, code, role);
    if (res.success && res.data?.resetToken) { setResetToken(res.data.resetToken); setStage("reset"); }
    return res;
  };
  const resendCode = () => authService.requestResetCode(email, role);

  const passwordMessage = touched.password ? passwordProblem(newPassword) : null;
  const repeatMessage = repeatPassword && newPassword !== repeatPassword ? "Passwords do not match." : touched.repeat && !repeatPassword ? "Repeat your new password." : null;

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setTouched({ password: true, repeat: true });
    if (passwordProblem(newPassword) || newPassword !== repeatPassword || !repeatPassword) return;
    if (!resetToken.trim()) {
      setErrorMessage("This reset has expired. Please ask for a new code.");
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await authService.resetPassword(resetToken.trim(), newPassword);
      if (res.success) setStage("done");
      else setErrorMessage(res.message === "Invalid token" ? "This reset has expired or was already used. Please ask for a new code." : res.message || "Failed to reset password. Please ask for a new code.");
    } catch {
      setErrorMessage(ERROR_MESSAGES.network.genericFailure);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthPage>
      {errorMessage && <AuthAlert tone="error">{errorMessage}</AuthAlert>}

      {stage === "request" && (
        <>
          <AuthHeader title="Forgot Password" prompt="No worries! Enter your email address below and we'll send you a code to reset your password." />
          <form onSubmit={handleRequest} noValidate className="flex flex-col gap-6">
            <div>
              <label htmlFor="forgot-email" className={authLabelClass}>
                Email Address<span className="text-[#D92D20]">*</span>
              </label>
              <input id="forgot-email" type="email" required autoComplete="email" placeholder={INPUT_PLACEHOLDERS.auth.email}
                value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => setEmail(cleanEmail(email))} disabled={isSubmitting} className={authInputClass} />
            </div>
            <button type="submit" disabled={isSubmitting} className={authPrimaryButtonClass}>
              {isSubmitting ? (<><Spinner /> Sending…</>) : "Send Code"}
            </button>
          </form>
        </>
      )}

      {stage === "code" && (
        <>
          <AuthHeader title="Check Your Email" prompt={`If an account uses ${email}, we have sent it a 4-digit code. It works for 10 minutes. Check your spam folder too.`} />
          <CodeEntry length={4} resendSeconds={30} submitLabel="Verify Code" onVerify={verifyCode} onResend={resendCode} />
          <button type="button" onClick={() => setStage("request")} className={`w-full text-sm ${authLinkClass}`}>
            Use a different email address
          </button>
        </>
      )}

      {stage === "reset" && (
        <>
          <AuthHeader title="Create a New Password" prompt="Enter your new password below to complete the reset process. Make it strong and secure." />
          <form onSubmit={handleReset} noValidate className="space-y-4">
            <div>
              <label htmlFor="reset-new" className={authLabelClass}>
                New Password<span className="text-[#D92D20]">*</span>
              </label>
              <div onBlur={() => setTouched((t) => ({ ...t, password: true }))}>
                <PasswordInput id="reset-new" value={newPassword} onChange={setNewPassword} placeholder={INPUT_PLACEHOLDERS.auth.password}
                  autoComplete="new-password" disabled={isSubmitting} />
              </div>
              {passwordMessage ? <p role="alert" className="mt-1.5 text-xs font-medium text-[#D92D20]">{passwordMessage}</p> : <p className="mt-1.5 text-xs text-[#5C5C5C]">{PASSWORD_HINT}</p>}
            </div>
            <div>
              <label htmlFor="reset-repeat" className={authLabelClass}>
                Repeat New Password<span className="text-[#D92D20]">*</span>
              </label>
              <div onBlur={() => setTouched((t) => ({ ...t, repeat: true }))}>
                <PasswordInput id="reset-repeat" value={repeatPassword} onChange={setRepeatPassword} placeholder={INPUT_PLACEHOLDERS.auth.password}
                  autoComplete="new-password" disabled={isSubmitting} />
              </div>
              {repeatMessage && <p role="alert" className="mt-1.5 text-xs font-medium text-[#D92D20]">{repeatMessage}</p>}
            </div>
            <button type="submit" disabled={isSubmitting} className={`${authPrimaryButtonClass} mt-2`}>
              {isSubmitting ? (<><Spinner /> Resetting…</>) : "Reset Password"}
            </button>
          </form>
        </>
      )}

      {stage === "done" && (
        <>
          <div className="flex h-14 w-14 items-center justify-center self-center rounded-full bg-[#C7F5D9]">
            <svg className="w-7 h-7 text-[#15803D]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <AuthHeader title="Your password has been reset!" prompt="You can now login with your new password. If you have any trouble, please contact support." />
          <Link href={loginHref} className={authPrimaryButtonClass}>
            Back to Login
          </Link>
        </>
      )}
      {stage !== "done" && <AuthBackLink label={stage === "request" ? "Back to Login" : "Back"} onClick={goBack} />}
    </AuthPage>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<AuthLoadingShell />}>
      <ForgotPasswordContent />
    </Suspense>
  );
}
