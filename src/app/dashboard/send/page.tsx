"use client";

import { useState } from "react";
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
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [description, setDescription] = useState("");
  const [firstPin, setFirstPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinError, setPinError] = useState("");
  const preview = previewState.preview;

  function continueToConfirmation() {
    if (!/^\d{4}$/.test(firstPin)) { setPinError("Enter your 4-digit transaction PIN."); return; }
    setPinError("");
    setStep(2);
  }
  function confirmPinMatch() {
    if (!/^\d{4}$/.test(confirmPin)) { setPinError("Re-enter your 4-digit PIN to confirm."); return; }
    if (firstPin !== confirmPin) { setPinError("The PINs do not match. Please enter them again."); setFirstPin(""); setConfirmPin(""); setStep(1); return; }
    setPinError("");
    setStep(3 as 0 | 1 | 2);
  }

  return (
    <div className="w-full max-w-lg space-y-5">
      <div><h1 className="text-2xl font-extrabold tracking-tight text-ink-950">Send money</h1><p className="mt-2 text-sm leading-6 text-ink-800/55">Enter the recipient and amount, review every detail, then verify your PIN before sending.</p></div>
      {!preview && (
        <form action={previewAction} className="card space-y-4 p-4 sm:p-6">
          <div><label htmlFor="recipient-account" className="text-sm font-semibold text-ink-800">Recipient account number</label><input id="recipient-account" name="recipientAccountNumber" autoComplete="off" required className={field + " font-mono"} /></div>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <div><label htmlFor="transfer-amount" className="text-sm font-semibold text-ink-800">Amount</label><input id="transfer-amount" name="amount" type="number" inputMode="decimal" step="0.01" min="0.01" required className={field} /></div>
            <div><label htmlFor="transfer-currency" className="text-sm font-semibold text-ink-800">Currency</label><select id="transfer-currency" name="currencyCode" className={field}>{SUPPORTED_CURRENCIES.map((c)=><option key={c.code} value={c.code}>{c.code}</option>)}</select></div>
          </div>
          {previewState.error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{previewState.error}</p>}
          <ReviewButton />
        </form>
      )}
      {preview && (
        <>
          <section className="card space-y-3 p-4 sm:p-6">
            <div className="flex flex-col gap-3 min-[360px]:flex-row min-[360px]:items-start min-[360px]:justify-between">
              <div className="min-w-0"><p className="text-xs text-ink-800/45">Recipient</p><p className="break-words font-bold text-ink-950">{preview.recipientName}</p><p className="break-all font-mono text-xs text-ink-800/45">{preview.recipientAccountNumber}</p></div>
              <span className="w-fit shrink-0 rounded-full bg-sand-100 px-3 py-1 text-xs font-bold">{preview.classification.replace("_"," ")}</span>
            </div>
            <div className="grid gap-3 border-t border-black/5 pt-4 text-sm sm:grid-cols-2">
              <div><p className="text-xs text-ink-800/45">Amount</p><p className="font-semibold">{preview.currencyCode} {preview.amount}</p></div>
              <div><p className="text-xs text-ink-800/45">Charge</p><p className="font-semibold">{preview.currencyCode} {preview.estimatedFeeAmount}</p></div>
              <div><p className="text-xs text-ink-800/45">Total debit</p><p className="font-semibold">{preview.currencyCode} {preview.estimatedTotalDebit}</p></div>
              <div><p className="text-xs text-ink-800/45">Available balance</p><p className="font-semibold">{preview.currencyCode} {preview.availableBalance}</p></div>
            </div>
            <p className="text-xs leading-5 text-ink-800/55">Check the recipient, amount, fee and total carefully. No money is sent at this stage.</p>
          </section>
          <form action={sendAction} className="card space-y-4 p-4 sm:p-6">
            <input type="hidden" name="recipientAccountNumber" value={preview.recipientAccountNumber} />
            <input type="hidden" name="amount" value={preview.amount} />
            <input type="hidden" name="currencyCode" value={preview.currencyCode} />
            <input type="hidden" name="description" value={description} />
            <input type="hidden" name="pin" value={confirmPin} />
            {step === 0 && <>
              <label htmlFor="transfer-note" className="block text-sm font-semibold text-ink-800">Note <span className="font-normal text-ink-800/40">(optional)</span></label>
              <input id="transfer-note" value={description} onChange={(e)=>setDescription(e.target.value)} maxLength={280} className={field} />
              <button type="button" onClick={()=>setStep(1)} className="btn-primary w-full">Continue to PIN verification</button>
              <button type="button" onClick={()=>{window.location.reload();}} className="btn-secondary w-full">Edit transfer details</button>
            </>}
            {step === 1 && <>
              <div><p className="text-xs font-bold uppercase tracking-wide text-brand-700">Final verification · 1 of 2</p><label htmlFor="transaction-pin-first" className="mt-2 block text-sm font-semibold text-ink-800">Enter transaction PIN</label><input id="transaction-pin-first" type="password" inputMode="numeric" pattern="[0-9]{4}" autoComplete="off" maxLength={4} value={firstPin} onChange={(e)=>setFirstPin(e.target.value.replace(/\D/g,"").slice(0,4))} required className={field + " tracking-[0.4em]"} /></div>
              <button type="button" onClick={continueToConfirmation} className="btn-primary w-full">Continue</button>
              <button type="button" onClick={()=>{setStep(0);setFirstPin("");setConfirmPin("");setPinError("");}} className="btn-secondary w-full">Back to review</button>
            </>}
            {(step as number) === 2 && <>
              <div><p className="text-xs font-bold uppercase tracking-wide text-brand-700">Final verification · 2 of 2</p><label htmlFor="transaction-pin-confirm" className="mt-2 block text-sm font-semibold text-ink-800">Confirm transaction PIN</label><input id="transaction-pin-confirm" type="password" inputMode="numeric" pattern="[0-9]{4}" autoComplete="off" maxLength={4} value={confirmPin} onChange={(e)=>setConfirmPin(e.target.value.replace(/\D/g,"").slice(0,4))} required className={field + " tracking-[0.4em]"} /></div>
              <button type="button" onClick={confirmPinMatch} className="btn-primary w-full">Verify PINs</button>
              <button type="button" onClick={()=>{setStep(1);setConfirmPin("");setPinError("");}} className="btn-secondary w-full">Back</button>
            </>}
            {(step as number) === 3 && <>
              <div className="rounded-xl bg-brand-50 p-4"><p className="font-bold text-brand-900">PINs match</p><p className="mt-1 text-sm leading-5 text-brand-900/70">Your transfer details have been reviewed. Confirm below to submit the transfer.</p></div>
              {sendState.error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{sendState.error}</p>}
              {sendState.success && <p role="status" className="rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{sendState.success}</p>}
              <SendButton />
              <button type="button" onClick={()=>{setStep(2);setConfirmPin("");}} className="btn-secondary w-full">Cancel confirmation</button>
            </>}
            {pinError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{pinError}</p>}
          </form>
        </>
      )}
    </div>
  );
}
