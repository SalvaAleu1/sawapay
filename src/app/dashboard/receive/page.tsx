import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";

export default async function ReceivePage() {
  const user = await requireCurrentUserOrRedirect();
  const personalAccount = await prisma.personalAccount.findUnique({ where: { userId: user.id } });

  return (
    <div className="max-w-md">
      <h1 className="text-xl font-bold text-ink-900 mb-1">Receive Money</h1>
      <p className="text-sm text-ink-800/60 mb-6">Share your account number so anyone on SawaPay can send you money.</p>

      <div className="card p-6 text-center">
        {personalAccount ? (
          <>
            <div className="text-sm text-ink-800/60">Your SawaPay account number</div>
            <div className="mt-2 text-3xl font-mono font-bold text-ink-900 tracking-wide">
              {personalAccount.accountNumber}
            </div>
            <p className="mt-4 text-xs text-ink-800/50">
              Tell the sender: "Send it to my SawaPay account number, {personalAccount.accountNumber}."
            </p>
          </>
        ) : (
          <p className="text-sm text-ink-800/70">
            Your account number is generated automatically once your KYC is approved.
          </p>
        )}
      </div>
    </div>
  );
}
