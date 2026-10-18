"use client";
import { use, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { loginAction, type FormState } from "@/app/actions/auth";
import AuthShell from "@/components/AuthShell";

const initialState: FormState = {};
function SubmitButton() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending ? "Signing in..." : "Sign in"}</button>;
}

export default function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const query = use(searchParams);
  const [state, formAction] = useFormState(loginAction, initialState);
  const [showPassword, setShowPassword] = useState(false);
  const next = typeof query.next === "string" ? query.next : "";
  return (
    <AuthShell eyebrow="Welcome back" title="Sign in to SawaPay" description="Access your wallet, transaction history, security controls and payment tools.">
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <div>
          <label htmlFor="login-email" className="text-sm font-semibold text-ink-800">Email</label>
          <input id="login-email" name="email" type="email" autoComplete="email" required className="mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-3 text-sm" />
        </div>
        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="login-password" className="text-sm font-semibold text-ink-800">Password</label>
            <Link href="/forgot-password" className="text-xs font-bold text-brand-700">Forgot password?</Link>
          </div>
          <div className="relative mt-1.5">
            <input id="login-password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required className="w-full rounded-xl border border-black/10 bg-white px-3.5 py-3 pr-20 text-sm" />
            <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} className="absolute inset-y-0 right-3 my-auto min-h-10 px-2 text-xs font-bold text-brand-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600">{showPassword ? "Hide" : "Show"}</button>
          </div>
        </div>
        {state.error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
        <SubmitButton />
      </form>
      <p className="mt-5 text-center text-sm text-ink-800/55">New to SawaPay? <Link href="/register" className="font-bold text-brand-700">Create an account</Link></p>
    </AuthShell>
  );
}
