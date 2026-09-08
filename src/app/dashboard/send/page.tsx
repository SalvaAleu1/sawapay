"use client";

import { useFormState, useFormStatus } from "react-dom";
import { previewTransferAction, sendMoneyAction, type FormState, type TransferPreviewState } from "@/app/actions/wallet";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";

const previewInitial: TransferPreviewState = {};
const sendInitial: FormState = {};
const field = "mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-3 text-sm";
function ReviewButton(){const {pending}=useFormStatus();return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending?"Checking...":"Review transfer"}</button>;}
function SendButton(){const {pending}=useFormStatus();return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending?"Sending...":"Confirm and send"}</button>;}

export default function SendMoneyPage() {
  const [previewState, previewAction] = useFormState(previewTransferAction, previewInitial);
  const [sendState, sendAction] = useFormState(sendMoneyAction, sendInitial);
  const preview = previewState.preview;
  return (
    <div className="max-w-lg space-y-5">
      <div><h1 className="text-2xl font-extrabold tracking-tight text-ink-950">Send money</h1><p className="mt-2 text-sm leading-6 text-ink-800/55">Enter the recipient and amount, then review everything before you approve the transfer.</p></div>
      {!preview && (
        <form action={previewAction} className="card space-y-4 p-6">
          <div><label className="text-sm font-semibold text-ink-800">Recipient account number</label><input name="recipientAccountNumber" required className={field + " font-mono"} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="text-sm font-semibold text-ink-800">Amount</label><input name="amount" type="number" step="0.01" min="0.01" required className={field} /></div>
            <div><label className="text-sm font-semibold text-ink-800">Currency</label><select name="currencyCode" className={field}>{SUPPORTED_CURRENCIES.map((c)=><option key={c.code} value={c.code}>{c.code}</option>)}</select></div>
          </div>
          {previewState.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{previewState.error}</p>}
          <ReviewButton />
        </form>
      )}
      {preview && (
        <>
          <section className="card space-y-3 p-6">
            <div className="flex items-start justify-between gap-4">
              <div><p className="text-xs text-ink-800/45">Recipient</p><p className="font-bold text-ink-950">{preview.recipientName}</p><p className="font-mono text-xs text-ink-800/45">{preview.recipientAccountNumber}</p></div>
              <span className="rounded-full bg-sand-100 px-3 py-1 text-xs font-bold">{preview.classification.replace("_"," ")}</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 border-t border-black/5 pt-4 text-sm">
              <div><p className="text-xs text-ink-800/45">Amount</p><p className="font-semibold">{preview.currencyCode} {preview.amount}</p></div>
              <div><p className="text-xs text-ink-800/45">Charge</p><p className="font-semibold">{preview.currencyCode} {preview.estimatedFeeAmount}</p></div>
              <div><p className="text-xs text-ink-800/45">Total</p><p className="font-semibold">{preview.currencyCode} {preview.estimatedTotalDebit}</p></div>
              <div><p className="text-xs text-ink-800/45">Available</p><p className="font-semibold">{preview.currencyCode} {preview.availableBalance}</p></div>
            </div>
            <p className="text-xs leading-5 text-ink-800/45">Transaction details are refreshed again when you confirm.</p>
          </section>
          <form action={sendAction} className="card space-y-4 p-6">
            <input type="hidden" name="recipientAccountNumber" value={preview.recipientAccountNumber} />
            <input type="hidden" name="amount" value={preview.amount} />
            <input type="hidden" name="currencyCode" value={preview.currencyCode} />
            <div><label className="text-sm font-semibold text-ink-800">Note <span className="font-normal text-ink-800/40">(optional)</span></label><input name="description" maxLength={280} className={field} /></div>
            <div><label className="text-sm font-semibold text-ink-800">Transaction PIN</label><input name="pin" type="password" inputMode="numeric" maxLength={4} required className={field + " tracking-[0.28em]"} /></div>
            {sendState.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{sendState.error}</p>}
            {sendState.success && <p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{sendState.success}</p>}
            <SendButton />
          </form>
        </>
      )}
    </div>
  );
}
