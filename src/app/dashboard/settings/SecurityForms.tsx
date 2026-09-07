"use client";

import { useFormState, useFormStatus } from "react-dom";
import { setPinAction, type FormState } from "@/app/actions/wallet";
import { beginMfaSetupAction, confirmMfaSetupAction, disableMfaAction, type SecurityFormState } from "@/app/actions/security";

const formInitial: FormState = {};
const securityInitial: SecurityFormState = {};
const field = "mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-3 text-sm";
function Button({label,pendingLabel="Saving..."}:{label:string;pendingLabel?:string}){const {pending}=useFormStatus();return <button type="submit" disabled={pending} className="btn-primary disabled:opacity-60">{pending?pendingLabel:label}</button>;}

export default function SecurityForms({twoFactorEnabled,pinConfigured,emailVerified}:{twoFactorEnabled:boolean;pinConfigured:boolean;emailVerified:boolean;}){
  const [pinState,pinAction]=useFormState(setPinAction,formInitial);
  const [setupState,setupAction]=useFormState(beginMfaSetupAction,securityInitial);
  const [confirmState,confirmAction]=useFormState(confirmMfaSetupAction,securityInitial);
  const [disableState,disableAction]=useFormState(disableMfaAction,securityInitial);
  return (
    <div className="max-w-xl space-y-6">
      <div><h1 className="text-2xl font-extrabold tracking-tight text-ink-950">Security settings</h1><p className="mt-2 text-sm text-ink-800/55">Email {emailVerified?"verified":"verification pending"} · Two-factor authentication {twoFactorEnabled?"enabled":"not enabled"}</p></div>
      <section className="card p-6">
        <h2 className="font-bold text-ink-950">Transaction PIN</h2>
        <p className="mt-1 text-sm leading-6 text-ink-800/55">{pinConfigured?"Your transaction PIN is active. Contact SawaPay support if you need to reset it.":"Set the four-digit PIN used to approve financial actions."}</p>
        {!pinConfigured&&(
          <form action={pinAction} className="mt-4 space-y-3">
            <label className="block text-sm font-semibold text-ink-800">Current password<input name="currentPassword" type="password" autoComplete="current-password" required className={field}/></label>
            <label className="block text-sm font-semibold text-ink-800">Four-digit PIN<input name="pin" type="password" inputMode="numeric" maxLength={4} required className={field+" tracking-[0.28em]"}/></label>
            {pinState.error&&<p className="text-sm text-red-600">{pinState.error}</p>}{pinState.success&&<p className="text-sm text-brand-700">{pinState.success}</p>}<Button label="Set PIN"/>
          </form>
        )}
      </section>
      <section className="card p-6">
        <h2 className="font-bold text-ink-950">Two-factor authentication</h2>
        {!twoFactorEnabled?(
          <>
            <form action={setupAction} className="mt-4 space-y-3">
              <label className="block text-sm font-semibold text-ink-800">Current password<input name="currentPassword" type="password" autoComplete="current-password" required className={field}/></label>
              {setupState.error&&<p className="text-sm text-red-600">{setupState.error}</p>}<Button label="Start setup" pendingLabel="Preparing..."/>
            </form>
            {setupState.secret&&<div className="mt-4 rounded-xl bg-sand-50 p-4 text-sm"><p className="font-bold text-ink-950">Authenticator setup key</p><p className="mt-2 break-all font-mono text-xs">{setupState.secret}</p><p className="mt-2 text-xs leading-5 text-ink-800/50">Add this key to your authenticator app, then enter the current six-digit code below.</p></div>}
            <form action={confirmAction} className="mt-4 space-y-3">
              <label className="block text-sm font-semibold text-ink-800">Authentication code<input name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required className={field}/></label>
              <Button label="Confirm two-factor authentication"/>
              {confirmState.error&&<p className="text-sm text-red-600">{confirmState.error}</p>}{confirmState.success&&<p className="text-sm text-brand-700">{confirmState.success}</p>}
            </form>
          </>
        ):(
          <form action={disableAction} className="mt-4 space-y-3">
            <p className="text-sm leading-6 text-ink-800/55">To disable two-factor authentication, confirm your password and current authenticator code.</p>
            <label className="block text-sm font-semibold text-ink-800">Current password<input name="currentPassword" type="password" autoComplete="current-password" required className={field}/></label>
            <label className="block text-sm font-semibold text-ink-800">Authentication code<input name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required className={field}/></label>
            {disableState.error&&<p className="text-sm text-red-600">{disableState.error}</p>}{disableState.success&&<p className="text-sm text-brand-700">{disableState.success}</p>}<Button label="Disable two-factor authentication"/>
          </form>
        )}
      </section>
    </div>
  );
}
