"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { verifyEmailAction, type FormState } from "@/app/actions/auth";
import AuthShell from "@/components/AuthShell";

const initialState: FormState = {};
function Submit() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending ? "Verifying..." : "Verify email"}</button>;
}
function VerifyForm() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, action] = useFormState(verifyEmailAction, initialState);
  if (!token) return <p className="text-sm leading-6 text-ink-800/60">Open the verification link sent to your email address to continue.</p>;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      {state.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      {state.success && <p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{state.success}</p>}
      <Submit />
    </form>
  );
}
export default function VerifyEmailPage() {
  return (
    <AuthShell eyebrow="Verification" title="Verify your email" description="Email verification helps protect your account and important account actions.">
      <Suspense fallback={<p className="text-sm text-ink-800/50">Loading...</p>}><VerifyForm /></Suspense>
      <Link href="/dashboard" className="mt-5 block text-center text-sm font-bold text-brand-700">Continue to SawaPay</Link>
    </AuthShell>
  );
}
