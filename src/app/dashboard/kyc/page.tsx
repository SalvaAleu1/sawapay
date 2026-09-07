"use client";

import { useFormState, useFormStatus } from "react-dom";
import { submitPersonalKycAction, type FormState } from "@/app/actions/kyc";

const initialState: FormState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">
      {pending ? "Submitting..." : "Submit for review"}
    </button>
  );
}

export default function KycPage() {
  const [state, formAction] = useFormState(submitPersonalKycAction, initialState);

  return (
    <div className="max-w-lg">
      <h1 className="text-xl font-bold text-ink-900 mb-1">Identity Verification (KYC)</h1>
      <p className="text-sm text-ink-800/60 mb-6">
        Completing KYC unlocks your SawaPay account number, sending, receiving, and withdrawals.
      </p>

      <form action={formAction} className="card p-6 space-y-4">
        <div>
          <label className="text-sm font-medium text-ink-800">Date of birth</label>
          <input name="dateOfBirth" type="date" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Nationality</label>
          <input name="nationality" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">ID type</label>
          <select name="idType" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm">
            <option value="national_id">National ID</option>
            <option value="passport">Passport</option>
            <option value="drivers_license">Driver's licence</option>
            <option value="resident_card">Resident card</option>
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">ID number</label>
          <input name="idNumber" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Address</label>
          <input name="addressLine" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>

        <p className="text-xs text-ink-800/50">
          Your permanent SP account number is generated only after KYC approval. Identity documents and selfie/liveness evidence attach through the KycDocument storage adapter; the current sandbox uses manual review until an external verification provider is activated.
        </p>

        {state.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state.success && <p className="text-sm text-brand-700">{state.success}</p>}

        <SubmitButton />
      </form>
    </div>
  );
}
