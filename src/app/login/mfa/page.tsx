"use client";
import { use } from "react";
import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { mfaLoginAction, type FormState } from "@/app/actions/auth";
import AuthShell from "@/components/AuthShell";

const initialState: FormState = {};
function Submit() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending ? "Verifying..." : "Verify"}</button>;
}
export default function MfaLoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const query = use(searchParams);
  const [state, action] = useFormState(mfaLoginAction, initialState);
  const next = typeof query.next === "string" ? query.next : "";
  return (
    <AuthShell eyebrow="Account security" title="Two-factor verification" description="Enter the six-digit code from your authenticator app.">
      <form action={action} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <input name="code" aria-label="Authentication code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required className="w-full rounded-xl border border-black/10 px-3 py-3 text-center text-xl tracking-[0.4em]" />
        {state.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
        <Submit />
      </form>
      <Link href={next ? "/login?next=" + encodeURIComponent(next) : "/login"} className="mt-5 block text-center text-sm font-bold text-brand-700">Back to sign in</Link>
    </AuthShell>
  );
}
