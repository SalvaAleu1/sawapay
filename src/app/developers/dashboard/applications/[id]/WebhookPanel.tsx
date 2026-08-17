"use client";

import { useFormState, useFormStatus } from "react-dom";
import { createWebhookAction, type FormState } from "@/app/actions/developer";

const initialState: FormState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-secondary disabled:opacity-60">
      {pending ? "Adding..." : "Add webhook"}
    </button>
  );
}

export default function WebhookPanel({
  applicationId,
  endpoints
}: {
  applicationId: string;
  endpoints: { id: string; url: string; isActive: boolean; createdAt: string }[];
}) {
  const [state, formAction] = useFormState(createWebhookAction, initialState);

  return (
    <section>
      <h2 className="text-lg font-semibold text-ink-900 mb-2">Webhooks</h2>
      <form action={formAction} className="card p-5 flex flex-wrap items-end gap-3">
        <input type="hidden" name="applicationId" value={applicationId} />
        <div className="flex-1 min-w-[220px]">
          <label className="text-sm font-medium text-ink-800">Endpoint URL</label>
          <input name="url" type="url" required placeholder="https://yourapp.com/webhooks/sawapay" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>
        <SubmitButton />
      </form>

      {state.error && <p className="mt-2 text-sm text-red-600">{state.error}</p>}
      {state.success && <p className="mt-2 text-sm text-brand-700 break-all">{state.success}</p>}

      <div className="mt-4 space-y-2">
        {endpoints.map((e) => (
          <div key={e.id} className="card p-4 flex items-center justify-between">
            <span className="text-sm font-mono">{e.url}</span>
            <span className={`badge ${e.isActive ? "badge-available" : "badge-unsupported"}`}>
              {e.isActive ? "Active" : "Disabled"}
            </span>
          </div>
        ))}
        {endpoints.length === 0 && <p className="text-sm text-ink-800/40">No webhook endpoints yet.</p>}
      </div>
    </section>
  );
}
