"use client";

import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { forgotPasswordAction, type FormState } from "@/app/actions/auth";
import AuthShell from "@/components/AuthShell";

const initialState: FormState = {};
function Submit() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending ? "Submitting..." : "Continue"}</button>;
}

export default function ForgotPasswordPage() {
  const [state, action] = useFormState(forgotPasswordAction, initialState);
  return (
    <AuthShell eyebrow="Account recovery" title="Reset your password" description="Enter the email address connected to your SawaPay account.">
      <form action={action} className="space-y-4">
        <div>
          <label className="text-sm font-semibold text-ink-800">Email</label>
          <input name="email" type="email" autoComplete="email" required className="mt-1.5 w-full rounded-xl border border-black/10 px-3.5 py-3 text-sm" />
        </div>
        {state.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
        {state.success && <p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{state.success}</p>}
        <Submit />
      </form>
      <Link href="/login" className="mt-5 block text-center text-sm font-bold text-brand-700">Back to sign in</Link>
    </AuthShell>
  );
}
