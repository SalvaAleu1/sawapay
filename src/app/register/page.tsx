"use client";

import { useState, Suspense } from "react";
import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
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
  const [accountType, setAccountType] = useState(defaultType);

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <div>
        <label className="text-sm font-medium text-ink-800">Account type</label>
        <select
          name="accountType"
          value={accountType}
          onChange={(event) => setAccountType(event.target.value as "PERSONAL" | "BUSINESS")}
          className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm"
        >
          <option value="PERSONAL">Personal</option>
          <option value="BUSINESS">Business</option>
        </select>
      </div>

      <div>
        <label className="text-sm font-medium text-ink-800">Your full legal name</label>
        <input name="fullName" required minLength={2} className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
      </div>

      {accountType === "BUSINESS" && (
        <div>
          <label className="text-sm font-medium text-ink-800">Business name</label>
          <input name="businessName" required minLength={2} className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
          <p className="mt-1 text-xs text-ink-800/50">Your merchant code is issued only after KYB approval.</p>
        </div>
      )}

      <div>
        <label className="text-sm font-medium text-ink-800">Country</label>
        <select name="countryCode" defaultValue="SS" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm">
          <option value="SS">South Sudan</option>
          <option value="KE">Kenya</option>
          <option value="UG">Uganda</option>
          <option value="TZ">Tanzania</option>
          <option value="RW">Rwanda</option>
          <option value="BI">Burundi</option>
          <option value="CD">DR Congo</option>
          <option value="SO">Somalia</option>
        </select>
      </div>

      <div>
        <label className="text-sm font-medium text-ink-800">Email</label>
        <input name="email" type="email" required autoComplete="email" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
      </div>
      <div>
        <label className="text-sm font-medium text-ink-800">Phone (optional)</label>
        <input name="phone" type="tel" autoComplete="tel" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
      </div>
      <div>
        <label className="text-sm font-medium text-ink-800">Password</label>
        <input name="password" type="password" required minLength={10} autoComplete="new-password" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        <p className="mt-1 text-xs text-ink-800/50">At least 10 characters. Your transaction PIN is created separately.</p>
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
        <p className="mt-1 text-sm text-ink-800/60">Account and merchant identifiers are issued after verification.</p>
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
