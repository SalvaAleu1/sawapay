"use client";
import { useFormState, useFormStatus } from "react-dom";
import { createPaymentLinkAction, type FormState } from "@/app/actions/business";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";

const initialState: FormState = {};
const field = "mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-3 text-sm";
function SubmitButton(){const {pending}=useFormStatus();return <button type="submit" disabled={pending} className="btn-primary disabled:opacity-60">{pending?"Creating...":"Create link"}</button>;}
export default function PaymentLinkForm(){
  const [state,formAction]=useFormState(createPaymentLinkAction,initialState);
  return (
    <form action={formAction} className="card grid max-w-3xl items-end gap-4 p-6 sm:grid-cols-2">
      <div><label className="text-sm font-semibold text-ink-800">Title</label><input name="title" required className={field}/><p className="mt-1.5 text-xs text-ink-800/40">Use a short name customers will recognize.</p></div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="text-sm font-semibold text-ink-800">Amount</label><input name="amount" type="number" step="any" min="0.01" required className={field}/></div>
        <div><label className="text-sm font-semibold text-ink-800">Currency</label><select name="currencyCode" className={field}>{SUPPORTED_CURRENCIES.map((c)=><option key={c.code} value={c.code}>{c.code}</option>)}</select></div>
      </div>
      <div className="sm:col-span-2"><label className="text-sm font-semibold text-ink-800">Description <span className="font-normal text-ink-800/40">(optional)</span></label><input name="description" maxLength={280} className={field}/></div>
      <div className="sm:col-span-2"><label className="text-sm font-semibold text-ink-800">Expiry <span className="font-normal text-ink-800/40">(optional)</span></label><input name="expiresAt" type="datetime-local" className={field}/><p className="mt-1.5 text-xs text-ink-800/40">Leave empty if the link should stay available until you deactivate it.</p></div>
      {state.error&&<p className="sm:col-span-2 rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      {state.success&&<p className="sm:col-span-2 rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{state.success}</p>}
      <SubmitButton/>
    </form>
  );
}
