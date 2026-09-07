"use client";

import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { forgotPasswordAction, type FormState } from "@/app/actions/auth";

const initialState: FormState = {};

function Submit() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending ? "Creating request..." : "Reset password"}</button>;
}

export default function ForgotPasswordPage() {
  const [state, action] = useFormState(forgotPasswordAction, initialState);
  return (
    <div className="min-h-screen bg-sand-50 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md card p-8">
        <Link href="/" className="font-bold text-ink-900">SawaPay</Link>
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Reset your password</h1>
        <p className="mt-1 text-sm text-ink-800/60">Enter your account email. Production delivery will use SawaPay's transactional email provider.</p>
        <form action={action} className="mt-6 space-y-4">
          <input name="email" type="email" autoComplete="email" required placeholder="you@example.com" className="w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
          {state.error && <p className="text-sm text-red-600">{state.error}</p>}
          {state.success && <p className="text-sm text-brand-700">{state.success}</p>}
          {state.debugUrl && (
            <a href={state.debugUrl} className="block break-all rounded-lg bg-sand-50 p-3 text-xs font-medium text-brand-700">
              Sandbox reset link
            </a>
          )}
          <Submit />
        </form>
        <Link href="/login" className="mt-5 inline-block text-sm text-brand-700">Back to sign in</Link>
      </div>
    </div>
  );
}
