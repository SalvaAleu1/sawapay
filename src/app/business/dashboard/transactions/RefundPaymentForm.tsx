"use client";
import { useFormState, useFormStatus } from "react-dom";
import { refundMerchantPaymentAction, type FormState } from "@/app/actions/business";

function Submit(){const {pending}=useFormStatus();return <button type="submit" disabled={pending} className="rounded-xl bg-ink-950 px-3 py-2 text-xs font-bold text-white disabled:opacity-60">{pending?"Refunding...":"Refund"}</button>;}
export default function RefundPaymentForm({transactionId,currencyCode,maxAmount,attemptId}:{transactionId:string;currencyCode:string;maxAmount:string;attemptId:string;}){
  const [state,action]=useFormState<FormState,FormData>(refundMerchantPaymentAction,{});
  return (
    <form action={action} className="min-w-[270px] space-y-3">
      <input type="hidden" name="originalTransactionId" value={transactionId}/>
      <input type="hidden" name="attemptId" value={attemptId}/>
      <div className="grid grid-cols-[1fr_84px] gap-2">
        <label className="text-[11px] font-semibold text-ink-800/55">Amount <span className="block"><input name="amount" type="number" step="any" min="0.01" max={maxAmount} required className="mt-1 w-full rounded-lg border border-black/10 px-2.5 py-2 text-xs"/></span></label>
        <label className="text-[11px] font-semibold text-ink-800/55">PIN <span className="block"><input name="pin" type="password" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required className="mt-1 w-full rounded-lg border border-black/10 px-2.5 py-2 text-xs tracking-widest"/></span></label>
      </div>
      <p className="text-[11px] text-ink-800/40">Available to refund: {maxAmount} {currencyCode}</p>
      <label className="block text-[11px] font-semibold text-ink-800/55">Reason <span className="font-normal text-ink-800/35">(optional)</span><input name="reason" maxLength={280} className="mt-1 w-full rounded-lg border border-black/10 px-2.5 py-2 text-xs"/></label>
      {state.error&&<p className="text-xs text-red-600">{state.error}</p>}
      {state.success&&<p className="text-xs text-brand-700">{state.success}</p>}
      {!state.success&&<Submit/>}
    </form>
  );
}
