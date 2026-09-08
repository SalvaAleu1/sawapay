import { notFound } from "next/navigation";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import ApiKeyPanel from "./ApiKeyPanel";
import WebhookPanel from "./WebhookPanel";

export default async function ApplicationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, requireCurrentUserOrRedirect()]);
  const app = await prisma.application.findUnique({
    where: { id },
    include: {
      developer: true,
      apiKeys: { orderBy: { createdAt: "desc" } },
      webhookEndpoints: { orderBy: { createdAt: "desc" } }
    }
  });

  if (!app || app.developer.userId !== user.id) notFound();

  return (
    <div className="space-y-10 max-w-2xl">
      <div>
        <h1 className="text-xl font-bold text-ink-900">{app.name}</h1>
        <p className="text-sm text-ink-800/60">Application ID: <span className="font-mono">{app.id}</span></p>
      </div>

      <ApiKeyPanel
        applicationId={app.id}
        keys={app.apiKeys.map((k) => ({
          id: k.id,
          environment: k.environment,
          keyPrefix: k.keyPrefix,
          revoked: Boolean(k.revokedAt),
          createdAt: k.createdAt.toLocaleString()
        }))}
      />

      <WebhookPanel
        applicationId={app.id}
        endpoints={app.webhookEndpoints.map((w) => ({
          id: w.id,
          url: w.url,
          isActive: w.isActive,
          createdAt: w.createdAt.toLocaleString()
        }))}
      />
    </div>
  );
}
