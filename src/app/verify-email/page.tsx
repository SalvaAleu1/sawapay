"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { verifyEmailAction, type FormState } from "@/app/actions/auth";

const initialState: FormState = {};

function Submit() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending ? "Verifying..." : "Verify email"}</button>;
}

function VerifyForm() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, action] = useFormState(verifyEmailAction, initialState);

  if (!token) {
    return <p className="mt-6 text-sm text-ink-800/60">Your verification is pending. In production, SawaPay will send the verification link to your email address.</p>;
  }

  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="token" value={token} />
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && <p className="text-sm text-brand-700">{state.success}</p>}
      <Submit />
    </form>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="min-h-screen bg-sand-50 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md card p-8">
        <Link href="/" className="font-bold text-ink-900">SawaPay</Link>
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Verify your email</h1>
        <Suspense fallback={<p className="mt-6 text-sm text-ink-800/60">Loading...</p>}><VerifyForm /></Suspense>
        <Link href="/dashboard" className="mt-5 inline-block text-sm text-brand-700">Continue to SawaPay</Link>
      </div>
    </div>
  );
}
