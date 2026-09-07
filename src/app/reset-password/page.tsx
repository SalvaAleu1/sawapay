"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { resetPasswordAction, type FormState } from "@/app/actions/auth";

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
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="token" value={token} />
      <input name="password" type="password" autoComplete="new-password" minLength={10} required placeholder="New password" className="w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && <p className="text-sm text-brand-700">{state.success}</p>}
      <Submit />
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="min-h-screen bg-sand-50 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md card p-8">
        <Link href="/" className="font-bold text-ink-900">SawaPay</Link>
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Choose a new password</h1>
        <Suspense fallback={<p className="mt-6 text-sm text-ink-800/60">Loading...</p>}><ResetForm /></Suspense>
        <Link href="/login" className="mt-5 inline-block text-sm text-brand-700">Back to sign in</Link>
      </div>
    </div>
  );
}
