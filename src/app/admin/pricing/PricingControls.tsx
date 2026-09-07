"use client";

import { useFormState, useFormStatus } from "react-dom";
import {
  createPricingRuleAction,
  togglePricingRuleAction,
  type FormState
} from "@/app/actions/admin";

const initialState: FormState = {};

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button disabled={pending} className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold disabled:opacity-50">{pending ? "Saving..." : label}</button>;
}

export function PricingRuleForm() {
  const [state, action] = useFormState(createPricingRuleAction, initialState);
  return (
    <form action={action} className="rounded-xl2 border border-white/10 bg-white/5 p-5">
      <h2 className="font-semibold">Create pricing rule</h2>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        <input name="name" required placeholder="Rule name" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm" />
        <select name="operation" className="rounded-lg bg-ink-950 border border-white/10 px-3 py-2 text-sm">
          {["STANDARD_TRANSFER","CROSS_BORDER_TRANSFER","MERCHANT_PAYMENT","DEPOSIT","WITHDRAWAL","CARD_PAYMENT","PAYOUT"].map((v)=><option key={v}>{v}</option>)}
        </select>
        <select name="chargeMode" className="rounded-lg bg-ink-950 border border-white/10 px-3 py-2 text-sm">
          <option>SENDER_ADDED</option><option>RECIPIENT_DEDUCTED</option><option>PLATFORM_ABSORBED</option>
        </select>
        <input name="providerKey" placeholder="Provider key (optional)" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm" />
        <input name="currencyCode" placeholder="Currency (optional)" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm uppercase" />
        <input name="countryCode" placeholder="Country ISO2 (optional)" maxLength={2} className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm uppercase" />
        <input name="networkCostBps" type="number" min="0" defaultValue="0" placeholder="Network bps" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm" />
        <input name="operationalCostBps" type="number" min="0" defaultValue="0" placeholder="Operational bps" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm" />
        <input name="operationalCostFlat" type="number" min="0" step="0.00000001" defaultValue="0" placeholder="Operational flat" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm" />
        <input name="riskBufferMaxBps" type="number" min="0" defaultValue="0" placeholder="Max risk bps" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm" />
        <input name="marginBps" type="number" min="0" defaultValue="0" placeholder="Margin bps" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm" />
        <input name="priority" type="number" defaultValue="0" placeholder="Priority" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm" />
        <input name="minimumEffectiveBps" type="number" min="0" defaultValue="0" placeholder="Min fee bps" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm" />
        <input name="maximumEffectiveBps" type="number" min="0" defaultValue="300" placeholder="Max fee bps" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm" />
      </div>
      {state.error && <p className="mt-3 text-sm text-red-300">{state.error}</p>}
      {state.success && <p className="mt-3 text-sm text-brand-300">{state.success}</p>}
      <div className="mt-4"><Submit label="Create rule" /></div>
    </form>
  );
}

export function PricingToggle({ id, active }: { id: string; active: boolean }) {
  const [state, action] = useFormState(togglePricingRuleAction, initialState);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <button className="rounded border border-white/20 px-2 py-1 text-xs">{active ? "Disable" : "Enable"}</button>
      {state.error && <p className="mt-1 text-xs text-red-300">{state.error}</p>}
    </form>
  );
}
