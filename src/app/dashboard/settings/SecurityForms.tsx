"use client";

import { useFormState, useFormStatus } from "react-dom";
import { setPinAction, type FormState } from "@/app/actions/wallet";
import {
  beginMfaSetupAction,
  confirmMfaSetupAction,
  disableMfaAction,
  type SecurityFormState
} from "@/app/actions/security";

const formInitial: FormState = {};
const securityInitial: SecurityFormState = {};

function Button({ label, pendingLabel = "Saving..." }: { label: string; pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn-primary disabled:opacity-60">{pending ? pendingLabel : label}</button>;
}

export default function SecurityForms({
  twoFactorEnabled,
  pinConfigured,
  emailVerified
}: {
  twoFactorEnabled: boolean;
  pinConfigured: boolean;
  emailVerified: boolean;
}) {
  const [pinState, pinAction] = useFormState(setPinAction, formInitial);
  const [setupState, setupAction] = useFormState(beginMfaSetupAction, securityInitial);
  const [confirmState, confirmAction] = useFormState(confirmMfaSetupAction, securityInitial);
  const [disableState, disableAction] = useFormState(disableMfaAction, securityInitial);

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink-900">Security settings</h1>
        <p className="mt-1 text-sm text-ink-800/60">Email: {emailVerified ? "verified" : "verification pending"} · MFA: {twoFactorEnabled ? "enabled" : "not enabled"}</p>
      </div>

      <section className="card p-6">
        <h2 className="font-semibold text-ink-900">Transaction PIN</h2>
        <p className="mt-1 text-sm text-ink-800/60">
          {pinConfigured
            ? "Your PIN is configured. PIN resets require SawaPay support identity verification."
            : "Set the 4-digit PIN used to authorize money movement. It is separate from your login password."}
        </p>
        {!pinConfigured && (
          <form action={pinAction} className="mt-4 space-y-3">
            <input name="currentPassword" type="password" autoComplete="current-password" required placeholder="Current password" className="w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
            <input name="pin" type="password" inputMode="numeric" maxLength={4} required placeholder="4-digit PIN" className="w-full rounded-lg border border-sand-100 px-3 py-2 text-sm tracking-widest" />
            {pinState.error && <p className="text-sm text-red-600">{pinState.error}</p>}
            {pinState.success && <p className="text-sm text-brand-700">{pinState.success}</p>}
            <Button label="Set PIN" />
          </form>
        )}
      </section>

      <section className="card p-6">
        <h2 className="font-semibold text-ink-900">Authenticator two-factor authentication</h2>
        {!twoFactorEnabled ? (
          <>
            <form action={setupAction} className="mt-4 space-y-3">
              <input name="currentPassword" type="password" autoComplete="current-password" required placeholder="Current password" className="w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
              {setupState.error && <p className="text-sm text-red-600">{setupState.error}</p>}
              <Button label="Start MFA setup" pendingLabel="Preparing..." />
            </form>

            {setupState.secret && (
              <div className="mt-4 rounded-xl bg-sand-50 p-4 text-sm">
                <p className="font-semibold text-ink-900">Authenticator secret</p>
                <p className="mt-2 break-all font-mono text-xs">{setupState.secret}</p>
                <p className="mt-2 text-xs text-ink-800/60">Add this secret to Google Authenticator, Microsoft Authenticator, 1Password, or another TOTP app.</p>
              </div>
            )}

            <form action={confirmAction} className="mt-4 flex flex-wrap gap-3">
              <input name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required placeholder="6-digit code" className="min-w-0 flex-1 rounded-lg border border-sand-100 px-3 py-2 text-sm" />
              <Button label="Confirm MFA" />
              {confirmState.error && <p className="w-full text-sm text-red-600">{confirmState.error}</p>}
              {confirmState.success && <p className="w-full text-sm text-brand-700">{confirmState.success}</p>}
            </form>
          </>
        ) : (
          <form action={disableAction} className="mt-4 space-y-3">
            <p className="text-sm text-ink-800/60">Disabling MFA requires both your password and a current authenticator code.</p>
            <input name="currentPassword" type="password" autoComplete="current-password" required placeholder="Current password" className="w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
            <input name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required placeholder="6-digit code" className="w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
            {disableState.error && <p className="text-sm text-red-600">{disableState.error}</p>}
            {disableState.success && <p className="text-sm text-brand-700">{disableState.success}</p>}
            <Button label="Disable MFA" />
          </form>
        )}
      </section>
    </div>
  );
}
