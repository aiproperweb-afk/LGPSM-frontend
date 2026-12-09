"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useAlert } from "@/context/AlertContext";
import { usePageTitle } from "@/context/PageTitleContext";
import SocialSignIn from "@/components/auth/SocialSignIn";
import PhoneField from "@/components/auth/PhoneField";
import VerificationFlow from "@/components/auth/VerificationFlow";
import {
  AuthAlert,
  AuthBackLink,
  AuthHeader,
  AuthPage,
  OrDivider,
  PasswordInput,
  Required,
  Spinner,
  authInputClass,
  authLabelClass,
  authLinkClass,
  authPrimaryButtonClass,
} from "@/components/auth/AuthLayouts";
import { signinHref } from "@/components/auth/authPortal";
import { INPUT_PLACEHOLDERS } from "@/constants/placeholders";
import { ERROR_MESSAGES } from "@/constants/errorMessages";
import { cleanEmail, collapseSpaces, emailProblem, nameProblem, passwordProblem, PASSWORD_HINT } from "@/utils/formRules";
import { clearPendingVerification, readPendingVerification, savePendingVerification, type VerificationStep } from "@/utils/pendingVerification";

type OrganizerType = "INDIVIDUAL" | "ORGANIZATION";

const legalLink = "font-semibold text-white underline";
/** the message under a field once the person has left it */
const FieldError = ({ text }: { text: string | null }) => (text ? <p role="alert" className="mt-1.5 text-xs font-medium text-[#D92D20]">{text}</p> : null);

// Only organizers can self-register; admin accounts are provisioned and assigned users are created by organizers.
export default function SignupPage() {
  const router = useRouter();
  const { register, googleLogin } = useAuth();
  const { showAlert } = useAlert();

  const [verifying, setVerifying] = useState<{ email: string; step: VerificationStep } | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  // Individual, or an Organization (then its name is required)
  const [orgType, setOrgType] = useState<OrganizerType>("INDIVIDUAL");
  const [orgName, setOrgName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const inFlight = useRef(false);
  // a field shows its message once the person has left it (or pressed Register), not while they are still typing
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const touch = (field: string) => setTouched((t) => (t[field] ? t : { ...t, [field]: true }));
  const problems = {
    name: nameProblem(fullName, "Full name"),
    email: emailProblem(email),
    phone: phone.length === 10 ? null : "Enter your 10-digit mobile number.",
    org: orgType === "ORGANIZATION" && collapseSpaces(orgName).length < 2 ? "Enter the organization name." : null,
    password: passwordProblem(password),
    confirm: confirmPassword && password !== confirmPassword ? "Passwords do not match." : confirmPassword ? null : "Confirm your password.",
  };
  const shown = (field: keyof typeof problems) => (touched[field] ? problems[field] : null);

  // Restore browser-only state after hydration so server and first client renders match.
  useEffect(() => {
    const pending = readPendingVerification();
    const passedAlong = new URLSearchParams(window.location.search).get("email");
    void Promise.resolve().then(() => {
      if (pending) setVerifying(pending);
      else if (passedAlong) setEmail(passedAlong);
    });
  }, []);

  usePageTitle(verifying ? "Verify your account" : "Register");

  // "Sign up with Google": the account is made from the Google profile and the organizer completes the rest on the dashboard
  const handleGoogle = async (credential: string) => {
    setErrorMessage("");
    setIsSubmitting(true);
    try {
      const res = await googleLogin(credential);
      if (res.success) {
        try { sessionStorage.setItem("lgpsm_signing_in", "1"); } catch { /* the dashboard opens without the loader */ }
        router.push("/dashboard");
      } else {
        showAlert(res.message || "Google sign-up did not work. Please try again.", "error", "Google sign-up");
      }
    } catch {
      setErrorMessage(ERROR_MESSAGES.network.genericFailure);
    } finally {
      setIsSubmitting(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlight.current) return;
    setErrorMessage("");
    // every message is shown at its field; the page scrolls to the first one
    const firstBad = (Object.keys(problems) as (keyof typeof problems)[]).find((k) => problems[k]);
    if (firstBad) {
      setTouched({ name: true, email: true, phone: true, org: true, password: true, confirm: true });
      const id = { name: "signup-name", email: "signup-email", phone: "signup-phone", org: "signup-org-name", password: "signup-password", confirm: "signup-confirm" }[firstBad];
      document.getElementById(id)?.focus();
      return;
    }

    inFlight.current = true;
    setIsSubmitting(true);
    try {
      const res = await register({
        fullName: collapseSpaces(fullName),
        email: cleanEmail(email),
        password,
        phone,
        role: "ORGANIZER",
        channel: "web",
        marketingConsent: consent,
        organizationType: orgType,
        ...(orgType === "ORGANIZATION" ? { organizationName: collapseSpaces(orgName) } : {}),
      });
      if (res.success) {
        const registered = res.data?.email || cleanEmail(email);
        savePendingVerification(registered, "email");
        setVerifying({ email: registered, step: "email" });
      } else if (res.code === "EMAIL_VERIFICATION_PENDING") {
        setVerifying({ email: cleanEmail(email), step: "email" });
      } else {
        setErrorMessage(res.message || "Registration failed. Please check your inputs.");
      }
    } catch {
      setErrorMessage(ERROR_MESSAGES.network.genericFailure);
    } finally {
      inFlight.current = false;
      setIsSubmitting(false);
    }
  };

  if (verifying) {
    return (
      <AuthPage>
        <VerificationFlow initialEmail={verifying.email} initialStep={verifying.step} knownPassword={password || undefined} knownPhone={phone || undefined} />
        <AuthBackLink label="Back to registration" onClick={() => { clearPendingVerification(); setVerifying(null); }} />
      </AuthPage>
    );
  }

  return (
    <AuthPage
      below={
        <>
          By continuing you agree with our <Link href="/terms" target="_blank" rel="noopener noreferrer" className={legalLink}>Terms of Service</Link> and confirm that you have read our{" "}
          <Link href="/privacy-policy" target="_blank" rel="noopener noreferrer" className={legalLink}>Privacy Policy</Link>. We may send you product updates and special offers via email. You can opt out anytime (see{" "}
          <Link href="/privacy-policy" target="_blank" rel="noopener noreferrer" className={legalLink}>Privacy Policy</Link>).
        </>
      }
    >
      <AuthHeader title="Register" prompt={<>Already have an account? <Link href={signinHref("organizer")} className={authLinkClass}>Login</Link></>} />
      <SocialSignIn mode="signup" onGoogle={handleGoogle} disabled={isSubmitting} />
      <OrDivider />
      {errorMessage && <AuthAlert tone="error">{errorMessage}</AuthAlert>}
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <div>
          <label htmlFor="signup-name" className={authLabelClass}>Full Name<Required /></label>
          <input id="signup-name" type="text" required minLength={2} maxLength={120} autoComplete="name" placeholder={INPUT_PLACEHOLDERS.auth.name} value={fullName} onChange={(e) => setFullName(e.target.value)} onBlur={() => { setFullName(collapseSpaces(fullName)); touch("name"); }} aria-invalid={!!shown("name")} disabled={isSubmitting} className={authInputClass} />
          <FieldError text={shown("name")} />
        </div>
        <div>
          <label htmlFor="signup-email" className={authLabelClass}>Email Address<Required /></label>
          <input id="signup-email" type="email" required autoComplete="email" placeholder={INPUT_PLACEHOLDERS.auth.email} value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => { setEmail(cleanEmail(email)); touch("email"); }} aria-invalid={!!shown("email")} disabled={isSubmitting} className={authInputClass} />
          <FieldError text={shown("email")} />
        </div>
        <div>
          <label htmlFor="signup-phone" className={authLabelClass}>Phone Number<Required /></label>
          <div onBlur={() => touch("phone")}><PhoneField id="signup-phone" value={phone} onChange={setPhone} disabled={isSubmitting} /></div>
          <FieldError text={shown("phone")} />
        </div>
        <fieldset disabled={isSubmitting}>
          <legend className={authLabelClass}>Organizer Type<Required /></legend>
          <div className="grid grid-cols-2 gap-3">
            {([["INDIVIDUAL", "Individual"], ["ORGANIZATION", "Organization"]] as const).map(([value, label]) => (
              <label key={value} className={`flex h-[47px] cursor-pointer items-center gap-2 rounded-md px-3.5 text-sm has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-[#1F65FF]/30 ${orgType === value ? "border-[1.5px] border-[#1F65FF] bg-[#E5ECFF] font-semibold" : "border border-[#E0E0E0] bg-white font-medium hover:border-gray-400"}`}>
                <input type="radio" name="signup-org-type" value={value} checked={orgType === value} onChange={() => setOrgType(value)} className="sr-only" />
                {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
                <img src={`/images/auth/signin/radio-${orgType === value ? "on" : "off"}.svg`} alt="" width={18} height={18} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        {orgType === "ORGANIZATION" && (
          <div>
            <label htmlFor="signup-org-name" className={authLabelClass}>Organization Name<Required /></label>
            <input id="signup-org-name" type="text" required minLength={2} maxLength={150} placeholder="e.g. Iconic Event Planner" value={orgName} onChange={(e) => setOrgName(e.target.value)} onBlur={() => { setOrgName(collapseSpaces(orgName)); touch("org"); }} aria-invalid={!!shown("org")} disabled={isSubmitting} className={authInputClass} />
            <FieldError text={shown("org")} />
          </div>
        )}
        <div>
          <label htmlFor="signup-password" className={authLabelClass}>Password<Required /></label>
          <div onBlur={() => touch("password")}><PasswordInput id="signup-password" value={password} onChange={setPassword} placeholder={INPUT_PLACEHOLDERS.auth.password} autoComplete="new-password" disabled={isSubmitting} /></div>
          {shown("password") ? <FieldError text={shown("password")} /> : <p className="mt-1.5 text-xs text-[#5C5C5C]">{PASSWORD_HINT}</p>}
        </div>
        <div>
          <label htmlFor="signup-confirm" className={authLabelClass}>Confirm Password<Required /></label>
          <div onBlur={() => touch("confirm")}><PasswordInput id="signup-confirm" value={confirmPassword} onChange={setConfirmPassword} placeholder={INPUT_PLACEHOLDERS.auth.confirmPassword} autoComplete="new-password" disabled={isSubmitting} /></div>
          {/* the mismatch shows as soon as both are typed, not only after leaving the box */}
          <FieldError text={confirmPassword && password !== confirmPassword ? "Passwords do not match." : shown("confirm")} />
        </div>
        <label className="flex cursor-pointer items-start gap-3 text-sm font-medium leading-[22px]">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} disabled={isSubmitting} className="mt-0.5 size-5 shrink-0 cursor-pointer rounded accent-[#1F65FF]" />
          <span>
            I agree to receive product updates and special offers via WhatsApp and SMS. You can withdraw consent anytime.
            <br />
            More info in <Link href="/privacy-policy" target="_blank" rel="noopener noreferrer" className="font-semibold text-[#1F65FF] underline">Privacy Policy</Link>.
          </span>
        </label>
        <button type="submit" disabled={isSubmitting} className={`${authPrimaryButtonClass} mt-1`}>
          {isSubmitting ? <><Spinner /> Creating account…</> : "Register"}
        </button>
      </form>
    </AuthPage>
  );
}
