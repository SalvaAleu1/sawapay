"use client";

import { useState, Suspense } from "react";
import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { registerAction, type FormState } from "@/app/actions/auth";
import AuthShell from "@/components/AuthShell";

const initialState: FormState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending ? "Creating account..." : "Create account"}</button>;
}

const field = "mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-3 text-sm";

function RegisterForm() {
  const [state, formAction] = useFormState(registerAction, initialState);
  const searchParams = useSearchParams();
  const defaultType = searchParams.get("type") === "business" ? "BUSINESS" : "PERSONAL";
  const [accountType, setAccountType] = useState(defaultType);

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label className="text-sm font-semibold text-ink-800">Account type</label>
        <select name="accountType" value={accountType} onChange={(event) => setAccountType(event.target.value as "PERSONAL" | "BUSINESS")} className={field}>
          <option value="PERSONAL">Personal</option>
          <option value="BUSINESS">Business</option>
        </select>
      </div>
      <div>
        <label className="text-sm font-semibold text-ink-800">Full legal name</label>
        <input name="fullName" required minLength={2} autoComplete="name" className={field} />
      </div>
      {accountType === "BUSINESS" && (
        <div>
          <label className="text-sm font-semibold text-ink-800">Business name</label>
          <input name="businessName" required minLength={2} autoComplete="organization" className={field} />
        </div>
      )}
      <div>
        <label className="text-sm font-semibold text-ink-800">Country</label>
        <select name="countryCode" defaultValue="SS" required className={field}>
          <option value="SS">South Sudan</option><option value="KE">Kenya</option><option value="UG">Uganda</option><option value="TZ">Tanzania</option><option value="RW">Rwanda</option><option value="BI">Burundi</option><option value="CD">DR Congo</option><option value="SO">Somalia</option>
        </select>
      </div>
      <div>
        <label className="text-sm font-semibold text-ink-800">Email</label>
        <input name="email" type="email" required autoComplete="email" className={field} />
      </div>
      <div>
        <label className="text-sm font-semibold text-ink-800">Phone <span className="font-normal text-ink-800/40">(optional)</span></label>
        <input name="phone" type="tel" autoComplete="tel" className={field} />
      </div>
      <div>
        <label className="text-sm font-semibold text-ink-800">Password</label>
        <input name="password" type="password" required minLength={10} autoComplete="new-password" className={field} />
        <p className="mt-1.5 text-xs text-ink-800/45">Use at least 10 characters.</p>
      </div>
      {state.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      <SubmitButton />
    </form>
  );
}

export default function RegisterPage() {
  return (
    <AuthShell eyebrow="Get started" title="Create your SawaPay account" description="Choose the account that fits how you want to use SawaPay. Verification continues securely after account creation.">
      <Suspense fallback={<div className="text-sm text-ink-800/50">Loading account form...</div>}><RegisterForm /></Suspense>
      <p className="mt-5 text-center text-sm text-ink-800/55">Already have an account? <Link href="/login" className="font-bold text-brand-700">Sign in</Link></p>
    </AuthShell>
  );
}
