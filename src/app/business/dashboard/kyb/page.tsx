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
    <div className="max-w-2xl">
      <h1 className="text-xl font-bold text-ink-900 mb-1">Business Verification (KYB)</h1>
      <p className="text-sm text-ink-800/60 mb-6">
        Verification covers the legal entity and an authorized representative. Your SPM merchant code is issued only after approval.
      </p>

      <form action={formAction} className="card p-6 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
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
          <label className="text-sm font-medium text-ink-800">Registration country</label>
          <select name="registrationCountry" defaultValue="SS" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm">
            <option value="SS">South Sudan</option>
            <option value="KE">Kenya</option>
            <option value="UG">Uganda</option>
            <option value="TZ">Tanzania</option>
            <option value="RW">Rwanda</option>
            <option value="BI">Burundi</option>
            <option value="CD">DR Congo</option>
            <option value="SO">Somalia</option>
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Business type</label>
          <input name="businessType" required placeholder="Company, NGO, sole trader..." className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Industry</label>
          <input name="industry" required placeholder="Retail, technology, agriculture..." className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Website (optional)</label>
          <input name="website" type="url" placeholder="https://" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>
        <div className="sm:col-span-2">
          <label className="text-sm font-medium text-ink-800">Business address</label>
          <input name="businessAddress" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>

        <div className="sm:col-span-2 border-t border-sand-100 pt-4">
          <h2 className="font-semibold text-ink-900">Authorized representative</h2>
          <p className="mt-1 text-xs text-ink-800/50">At least one director, beneficial owner, or authorized signatory is required.</p>
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Full name</label>
          <input name="representativeName" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Role</label>
          <select name="representativeRole" defaultValue="DIRECTOR" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm">
            <option value="DIRECTOR">Director</option>
            <option value="BENEFICIAL_OWNER">Beneficial owner</option>
            <option value="AUTHORIZED_SIGNATORY">Authorized signatory</option>
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Ownership % (if applicable)</label>
          <input name="ownershipPercentage" type="number" min="0" max="100" step="0.01" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>

        <p className="sm:col-span-2 text-xs text-ink-800/50">
          Registration certificates, representative IDs and ownership documents attach through the KybDocument storage adapter. Sandbox review can proceed manually; production activation will require the configured verification provider and document storage.
        </p>

        {state.error && <p className="sm:col-span-2 text-sm text-red-600">{state.error}</p>}
        {state.success && <p className="sm:col-span-2 text-sm text-brand-700">{state.success}</p>}
        <div className="sm:col-span-2"><SubmitButton /></div>
      </form>
    </div>
  );
}
