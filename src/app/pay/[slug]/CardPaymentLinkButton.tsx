"use client";

import { useState } from "react";

export default function CardPaymentLinkButton({ slug }: { slug: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function payByCard() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/pay/${encodeURIComponent(slug)}/card`, {
        method: "POST"
      });
      const payload = await response.json() as {
        success?: boolean;
        data?: { redirect_url?: string };
        error?: { message?: string };
      };
      if (!response.ok || !payload.success || !payload.data?.redirect_url) {
        throw new Error(payload.error?.message || "Card payment could not be started.");
      }
      window.location.assign(payload.data.redirect_url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Card payment could not be started.");
      setPending(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={payByCard}
        disabled={pending}
        className="btn-secondary w-full disabled:opacity-60"
      >
        {pending ? "Opening secure card checkout..." : "Pay by card"}
      </button>
      <p className="mt-2 text-center text-[11px] leading-5 text-ink-800/45">
        Card details are entered on the acquiring provider&apos;s secure hosted page and are not stored by SawaPay.
      </p>
      {error ? <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
