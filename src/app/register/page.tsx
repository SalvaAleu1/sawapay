"use client";

import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { registerAction, type FormState } from "@/app/actions/auth";

const initialState: FormState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">
      {pending ? "Creating account..." : "Create account"}
    </button>
  );
}

function RegisterForm() {
  const [state, formAction] = useFormState(registerAction, initialState);
  const searchParams = useSearchParams();
  const defaultType = searchParams.get("type") === "business" ? "BUSINESS" : "PERSONAL";

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <div>
        <label className="text-sm font-medium text-ink-800">Account type</label>
        <select name="accountType" defaultValue={defaultType} className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm">
          <option value="PERSONAL">Personal</option>
          <option value="BUSINESS">Business</option>
        </select>
      </div>
      <div>
        <label className="text-sm font-medium text-ink-800">Full name</label>
        <input name="fullName" required minLength={2} className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
      </div>
      <div>
        <label className="text-sm font-medium text-ink-800">Email</label>
        <input name="email" type="email" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
      </div>
      <div>
        <label className="text-sm font-medium text-ink-800">Phone (optional)</label>
        <input name="phone" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
      </div>
      <div>
        <label className="text-sm font-medium text-ink-800">Password</label>
        <input name="password" type="password" required minLength={10} className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        <p className="mt-1 text-xs text-ink-800/50">At least 10 characters. This is not your transaction PIN.</p>
      </div>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}

      <SubmitButton />
    </form>
  );
}

export default function RegisterPage() {
  return (
    <div className="min-h-screen bg-sand-50 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md card p-8">
        <Link href="/" className="font-bold text-ink-900">SawaPay</Link>
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Create your account</h1>
        <p className="mt-1 text-sm text-ink-800/60">Personal or business — you can add KYC details after signing up.</p>

        <Suspense fallback={<div className="mt-6 text-sm text-ink-800/60">Loading...</div>}>
          <RegisterForm />
        </Suspense>

        <p className="mt-5 text-sm text-ink-800/60">
          Already have an account? <Link href="/login" className="font-semibold text-brand-700">Sign in</Link>
        </p>
      </div>
    </div>
  );
}