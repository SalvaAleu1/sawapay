"use client";

import { useFormState, useFormStatus } from "react-dom";
import { generateApiKeyAction, type FormState } from "@/app/actions/developer";

const initialState: FormState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-secondary disabled:opacity-60">
      {pending ? "Generating..." : "Generate API key"}
    </button>
  );
}

export default function ApiKeyPanel({
  applicationId,
  keys
}: {
  applicationId: string;
  keys: { id: string; environment: string; keyPrefix: string; revoked: boolean; createdAt: string }[];
}) {
  const [state, formAction] = useFormState(generateApiKeyAction, initialState);

  return (
    <section>
      <h2 className="text-lg font-semibold text-ink-900 mb-2">API Keys</h2>
      <form action={formAction} className="card p-5 flex flex-wrap items-end gap-3">
        <input type="hidden" name="applicationId" value={applicationId} />
        <div>
          <label className="text-sm font-medium text-ink-800">Environment</label>
          <select name="environment" className="mt-1 rounded-lg border border-sand-100 px-3 py-2 text-sm">
            <option value="SANDBOX">Sandbox</option>
            <option value="PRODUCTION">Production</option>
          </select>
        </div>
        <SubmitButton />
      </form>

      {state.error && <p className="mt-2 text-sm text-red-600">{state.error}</p>}
      {state.generatedSecret && (
        <div className="mt-3 rounded-lg bg-ink-950 text-white p-4 text-sm font-mono break-all">
          {state.generatedSecret}
        </div>
      )}
      {state.success && <p className="mt-2 text-sm text-brand-700">{state.success}</p>}

      <div className="mt-4 card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-sand-100 text-left text-ink-800/50">
              <th className="p-3 font-medium">Key</th>
              <th className="p-3 font-medium">Environment</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 font-medium">Created</th>
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k.id} className="border-b border-sand-100 last:border-0">
                <td className="p-3 font-mono text-xs">{k.keyPrefix}…</td>
                <td className="p-3">{k.environment}</td>
                <td className="p-3">{k.revoked ? "Revoked" : "Active"}</td>
                <td className="p-3 text-ink-800/50">{k.createdAt}</td>
              </tr>
            ))}
            {keys.length === 0 && (
              <tr><td colSpan={4} className="p-4 text-center text-ink-800/40">No keys yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
