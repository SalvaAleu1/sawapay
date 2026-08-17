"use client";

import { useFormState, useFormStatus } from "react-dom";
import { adminLoginAction, type FormState } from "@/app/actions/admin";

const initialState: FormState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">
      {pending ? "Signing in..." : "Sign in"}
    </button>
  );
}

export default function AdminLoginPage() {
  const [state, formAction] = useFormState(adminLoginAction, initialState);

  return (
    <div className="min-h-screen bg-ink-950 flex items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-xl2 bg-white p-8">
        <div className="font-bold text-ink-900">SawaPay Admin</div>
        <h1 className="mt-3 text-xl font-bold text-ink-900">Administrator sign in</h1>

        <form action={formAction} className="mt-6 space-y-4">
          <div>
            <label className="text-sm font-medium text-ink-800">Email</label>
            <input name="email" type="email" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-sm font-medium text-ink-800">Password</label>
            <input name="password" type="password" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
          </div>
          {state.error && <p className="text-sm text-red-600">{state.error}</p>}
          <SubmitButton />
        </form>
      </div>
    </div>
  );
}
