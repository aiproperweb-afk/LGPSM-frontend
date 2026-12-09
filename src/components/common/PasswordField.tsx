"use client";

import React, { useState } from "react";

interface PasswordFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  /** Classes for the box around the field (margins, width); `className` styles the input itself */
  wrapperClassName?: string;
}

/** A password input with an eye button to show or hide what was typed. */
export default function PasswordField({ className = "", wrapperClassName = "", disabled, ...props }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  return (
    <div className={`relative ${wrapperClassName}`}>
      <input {...props} disabled={disabled} type={visible ? "text" : "password"} className={`${className} pr-11`} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        disabled={disabled}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        title={visible ? "Hide password" : "Show password"}
        className="absolute right-3 top-1/2 flex -translate-y-1/2 cursor-pointer p-1 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {/* the same icon files as the sign-in screen, so the eye looks the same everywhere: crossed out while the password is hidden */}
        {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
        <img src={`/images/auth/signin/${visible ? "eye" : "eye-off"}.svg`} alt="" width={20} height={20} className="block" />
      </button>
    </div>
  );
}
