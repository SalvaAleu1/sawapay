"use client";

import { useFormState, useFormStatus } from "react-dom";
import { setPinAction, type FormState } from "@/app/actions/wallet";

const initialState: FormState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">
      {pending ? "Saving..." : "Set PIN"}
    </button>
  );
}

export default function SettingsPage() {
  const [state, formAction] = useFormState(setPinAction, initialState);

  return (
    <div className="max-w-md space-y-8">
      <div>
        <h1 className="text-xl font-bold text-ink-900 mb-1">Settings</h1>
        <p className="text-sm text-ink-800/60">Manage your security settings.</p>
      </div>

      <div className="card p-6">
        <div className="font-semibold text-ink-900">Transaction PIN</div>
        <p className="mt-1 text-sm text-ink-800/60">
          A 4-digit PIN required for every payment. It is separate from your login password. Once
          set, it can only be changed by contacting SawaPay support for identity verification.
        </p>

        <form action={formAction} className="mt-4 space-y-3">
          <div>
            <label className="text-sm font-medium text-ink-800">Current password</label>
            <input name="currentPassword" type="password" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-sm font-medium text-ink-800">New 4-digit PIN</label>
            <input name="pin" type="password" inputMode="numeric" maxLength={4} required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm tracking-widest" />
          </div>

          {state.error && <p className="text-sm text-red-600">{state.error}</p>}
          {state.success && <p className="text-sm text-brand-700">{state.success}</p>}

          <SubmitButton />
        </form>
      </div>
    </div>
  );
}
