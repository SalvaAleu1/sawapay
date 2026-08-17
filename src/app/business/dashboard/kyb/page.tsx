"use client";

import { useFormState, useFormStatus } from "react-dom";
import { submitBusinessKybAction, type FormState } from "@/app/actions/kyc";

const initialState: FormState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">
      {pending ? "Submitting..." : "Submit for review"}
    </button>
  );
}

export default function KybPage() {
  const [state, formAction] = useFormState(submitBusinessKybAction, initialState);

  return (
    <div className="max-w-lg">
      <h1 className="text-xl font-bold text-ink-900 mb-1">Business Verification (KYB)</h1>
      <p className="text-sm text-ink-800/60 mb-6">
        Verification unlocks merchant payments, withdrawals, and settlement.
      </p>

      <form action={formAction} className="card p-6 space-y-4">
        <div>
          <label className="text-sm font-medium text-ink-800">Legal business name</label>
          <input name="legalBusinessName" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Trading name (optional)</label>
          <input name="tradingName" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Registration number</label>
          <input name="registrationNumber" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Business address</label>
          <input name="businessAddress" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>

        <p className="text-xs text-ink-800/50">
          Supporting document upload (registration certificate, director ID) requires object
          storage to be configured — see KycDocument in the schema.
        </p>

        {state.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state.success && <p className="text-sm text-brand-700">{state.success}</p>}

        <SubmitButton />
      </form>
    </div>
  );
}
