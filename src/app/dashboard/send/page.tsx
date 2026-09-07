"use client";

import { useFormState, useFormStatus } from "react-dom";
import {
  previewTransferAction,
  sendMoneyAction,
  type FormState,
  type TransferPreviewState
} from "@/app/actions/wallet";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";

const previewInitial: TransferPreviewState = {};
const sendInitial: FormState = {};

function ReviewButton() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending ? "Checking..." : "Review transfer"}</button>;
}

function SendButton() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending ? "Sending..." : "Confirm & send"}</button>;
}

export default function SendMoneyPage() {
  const [previewState, previewAction] = useFormState(previewTransferAction, previewInitial);
  const [sendState, sendAction] = useFormState(sendMoneyAction, sendInitial);
  const preview = previewState.preview;

  return (
    <div className="max-w-md space-y-5">
      <div>
        <h1 className="text-xl font-bold text-ink-900 mb-1">Send Money</h1>
        <p className="text-sm text-ink-800/60">Review the verified recipient and SawaPay pricing before authorizing with your transaction PIN.</p>
      </div>

      {!preview && (
        <form action={previewAction} className="card p-6 space-y-4">
          <div>
            <label className="text-sm font-medium text-ink-800">Recipient account number</label>
            <input name="recipientAccountNumber" placeholder="SP100042" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm font-mono" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium text-ink-800">Amount</label>
              <input name="amount" type="number" step="0.01" min="0.01" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-medium text-ink-800">Currency</label>
              <select name="currencyCode" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm">
                {SUPPORTED_CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
              </select>
            </div>
          </div>
          {previewState.error && <p className="text-sm text-red-600">{previewState.error}</p>}
          <ReviewButton />
        </form>
      )}

      {preview && (
        <>
          <section className="card p-6 space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div><p className="text-xs text-ink-800/50">Verified recipient</p><p className="font-semibold text-ink-900">{preview.recipientName}</p><p className="font-mono text-xs text-ink-800/50">{preview.recipientAccountNumber}</p></div>
              <span className="rounded-full bg-sand-100 px-3 py-1 text-xs font-semibold">{preview.classification.replace("_", " ")}</span>
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-sand-100 pt-4 text-sm">
              <div><p className="text-xs text-ink-800/50">Amount</p><p>{preview.currencyCode} {preview.amount}</p></div>
              <div><p className="text-xs text-ink-800/50">Estimated fee</p><p>{preview.currencyCode} {preview.estimatedFeeAmount}</p></div>
              <div><p className="text-xs text-ink-800/50">Estimated total debit</p><p>{preview.currencyCode} {preview.estimatedTotalDebit}</p></div>
              <div><p className="text-xs text-ink-800/50">Available balance</p><p>{preview.currencyCode} {preview.availableBalance}</p></div>
            </div>
            <p className="text-xs text-ink-800/45">The final fee is recalculated at authorization time and can include transaction-time risk adjustments.</p>
          </section>

          <form action={sendAction} className="card p-6 space-y-4">
            <input type="hidden" name="recipientAccountNumber" value={preview.recipientAccountNumber} />
            <input type="hidden" name="amount" value={preview.amount} />
            <input type="hidden" name="currencyCode" value={preview.currencyCode} />
            <div>
              <label className="text-sm font-medium text-ink-800">Note (optional)</label>
              <input name="description" maxLength={280} className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-medium text-ink-800">Transaction PIN</label>
              <input name="pin" type="password" inputMode="numeric" maxLength={4} required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm tracking-widest" />
            </div>
            {sendState.error && <p className="text-sm text-red-600">{sendState.error}</p>}
            {sendState.success && <p className="text-sm text-brand-700">{sendState.success}</p>}
            <SendButton />
          </form>
        </>
      )}
    </div>
  );
}
