"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { resetPasswordAction, type FormState } from "@/app/actions/auth";
import AuthShell from "@/components/AuthShell";

const initialState: FormState = {};
function Submit() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending ? "Saving..." : "Set new password"}</button>;
}
function ResetForm() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, action] = useFormState(resetPasswordAction, initialState);
  const [showPassword, setShowPassword] = useState(false);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <div>
        <label htmlFor="reset-password" className="text-sm font-semibold text-ink-800">New password</label>
        <div className="relative mt-1.5"><input id="reset-password" name="password" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={10} required className="w-full rounded-xl border border-black/10 px-3.5 py-3 pr-20 text-sm" /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} className="absolute inset-y-0 right-2 my-auto min-h-10 px-2 text-xs font-bold text-brand-700">{showPassword ? "Hide" : "Show"}</button></div>
      </div>
      {state.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      {state.success && <p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{state.success}</p>}
      <Submit />
    </form>
  );
}
export default function ResetPasswordPage() {
  return (
    <AuthShell eyebrow="Account recovery" title="Choose a new password" description="Use a strong password you do not use on another service.">
      <Suspense fallback={<p className="text-sm text-ink-800/50">Loading...</p>}><ResetForm /></Suspense>
      <Link href="/login" className="mt-5 block text-center text-sm font-bold text-brand-700">Back to sign in</Link>
    </AuthShell>
  );
}
