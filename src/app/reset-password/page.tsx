"use client";

import { Suspense } from "react";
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
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <div>
        <label className="text-sm font-semibold text-ink-800">New password</label>
        <input name="password" type="password" autoComplete="new-password" minLength={10} required className="mt-1.5 w-full rounded-xl border border-black/10 px-3.5 py-3 text-sm" />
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
