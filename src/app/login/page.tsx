"use client";
import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { loginAction, type FormState } from "@/app/actions/auth";

const initialState: FormState = {};
function SubmitButton() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending ? "Signing in..." : "Sign in"}</button>;
}

export default function LoginPage({ searchParams }: { searchParams: { next?: string } }) {
  const [state, formAction] = useFormState(loginAction, initialState);
  const next = typeof searchParams.next === "string" ? searchParams.next : "";
  return (
    <div className="min-h-screen bg-sand-50 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md card p-8">
        <Link href="/" className="font-bold text-ink-900">SawaPay</Link>
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Sign in</h1>
        <form action={formAction} className="mt-6 space-y-4">
          <input type="hidden" name="next" value={next} />
          <div><label className="text-sm font-medium text-ink-800">Email</label><input name="email" type="email" autoComplete="email" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" /></div>
          <div><div className="flex items-center justify-between"><label className="text-sm font-medium text-ink-800">Password</label><Link href="/forgot-password" className="text-xs font-semibold text-brand-700">Forgot password?</Link></div><input name="password" type="password" autoComplete="current-password" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" /></div>
          {state.error && <p className="text-sm text-red-600">{state.error}</p>}
          <SubmitButton />
        </form>
        <p className="mt-5 text-sm text-ink-800/60">New to SawaPay? <Link href="/register" className="font-semibold text-brand-700">Create an account</Link></p>
        <p className="mt-2 text-xs text-ink-800/40">Administrator? <Link href="/admin/login" className="underline">Admin sign in</Link></p>
      </div>
    </div>
  );
}
