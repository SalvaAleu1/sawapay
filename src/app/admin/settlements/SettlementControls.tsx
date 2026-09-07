"use client";

import { useFormState, useFormStatus } from "react-dom";
import {
  createBankSettlementAccountAction,
  reconcileBankDepositAction,
  createSettlementBatchAction,
  submitSettlementBatchAction,
  settleSettlementItemAction,
  type FormState
} from "@/app/actions/admin";

const initial: FormState = {};
function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button disabled={pending} className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold disabled:opacity-50">{pending ? "Saving..." : label}</button>;
}
function State({ state }: { state: FormState }) {
  return <>{state.error && <p className="mt-2 text-sm text-red-300">{state.error}</p>}{state.success && <p className="mt-2 text-sm text-brand-300">{state.success}</p>}</>;
}

export function SettlementAccountForm() {
  const [state, action] = useFormState(createBankSettlementAccountAction, initial);
  return <form action={action} className="rounded-xl2 border border-white/10 bg-white/5 p-5">
    <h2 className="font-semibold">Register SawaPay bank account</h2>
    <div className="mt-4 grid gap-3 md:grid-cols-3">
      <input name="bankName" required placeholder="Bank name" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
      <input name="accountName" required placeholder="Account name" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
      <input name="accountNumber" required placeholder="Account number" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
      <input name="currencyCode" required placeholder="USD" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm uppercase"/>
      <input name="countryCode" required placeholder="SS" maxLength={2} className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm uppercase"/>
      <input name="bankCode" placeholder="Bank code (optional)" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
      <input name="branchCode" placeholder="Branch code (optional)" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
      <input name="swiftCode" placeholder="SWIFT (optional)" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
    </div>
    <State state={state}/><div className="mt-4"><Submit label="Register account"/></div>
  </form>;
}

export function BankReconcileForm() {
  const [state, action] = useFormState(reconcileBankDepositAction, initial);
  return <form action={action} className="rounded-xl2 border border-white/10 bg-white/5 p-5">
    <h2 className="font-semibold">Reconcile bank deposit</h2>
    <div className="mt-4 grid gap-3 md:grid-cols-4">
      <input name="fundingReference" required placeholder="SPB-..." className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
      <input name="externalReference" required placeholder="Bank statement reference" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
      <input name="amount" type="number" step="0.00000001" min="0" required placeholder="Amount" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
      <input name="currencyCode" required placeholder="USD" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm uppercase"/>
    </div>
    <State state={state}/><div className="mt-4"><Submit label="Match & settle"/></div>
  </form>;
}

export function BatchForm({ accounts }: { accounts: Array<{ id: string; label: string; currencyCode: string }> }) {
  const [state, action] = useFormState(createSettlementBatchAction, initial);
  return <form action={action} className="rounded-xl2 border border-white/10 bg-white/5 p-5">
    <h2 className="font-semibold">Create payout settlement batch</h2>
    <div className="mt-4 grid gap-3 md:grid-cols-2">
      <select name="bankSettlementAccountId" required className="rounded-lg bg-ink-950 border border-white/10 px-3 py-2 text-sm">
        {accounts.map(a=><option key={a.id} value={a.id}>{a.label}</option>)}
      </select>
      <input name="currencyCode" required placeholder="USD" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm uppercase"/>
    </div>
    <State state={state}/><div className="mt-4"><Submit label="Create batch"/></div>
  </form>;
}

export function BatchSubmit({ batchId }: { batchId: string }) {
  const [state, action] = useFormState(submitSettlementBatchAction, initial);
  return <form action={action}><input type="hidden" name="batchId" value={batchId}/><Submit label="Mark submitted"/><State state={state}/></form>;
}

export function SettleItem({ itemId }: { itemId: string }) {
  const [state, action] = useFormState(settleSettlementItemAction, initial);
  return <form action={action} className="flex flex-wrap gap-2 items-center">
    <input type="hidden" name="itemId" value={itemId}/>
    <input name="externalReference" required placeholder="Bank payout ref" className="rounded bg-white/5 border border-white/10 px-2 py-1 text-xs"/>
    <button className="rounded border border-white/20 px-2 py-1 text-xs">Settle</button>
    <State state={state}/>
  </form>;
}
