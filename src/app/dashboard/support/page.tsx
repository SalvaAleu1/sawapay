"use client";

import { useFormState, useFormStatus } from "react-dom";
import { createSupportTicketAction, type SupportFormState } from "@/app/actions/support";

function Submit() { const { pending } = useFormStatus(); return <button disabled={pending} className="btn-primary disabled:opacity-60">{pending ? "Sending…" : "Contact support"}</button>; }
export default function SupportPage() {
  const [state, action] = useFormState<SupportFormState, FormData>(createSupportTicketAction, {});
  return <div className="max-w-2xl space-y-6"><div><h1 className="text-2xl font-bold text-ink-900">SawaPay support</h1><p className="mt-1 text-sm text-ink-800/60">Get help with payments, verification, account access, or security.</p></div><section className="card p-6"><form action={action} className="space-y-4"><div><label className="text-sm font-medium">Category</label><select name="category" className="mt-1 w-full rounded-xl border border-sand-200 px-3 py-3"><option value="payment">Payment issue</option><option value="account">Account</option><option value="kyc">KYC / verification</option><option value="security">Security</option><option value="other">Other</option></select></div><div><label className="text-sm font-medium">Subject</label><input name="subject" required maxLength={120} className="mt-1 w-full rounded-xl border border-sand-200 px-3 py-3" /></div><div><label className="text-sm font-medium">Message</label><textarea name="body" required maxLength={3000} rows={6} className="mt-1 w-full rounded-xl border border-sand-200 px-3 py-3" /></div>{state.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}{state.success && <p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{state.success}</p>}<Submit /></form></section></div>;
}
