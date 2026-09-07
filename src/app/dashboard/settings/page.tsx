import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import SecurityForms from "./SecurityForms";

export default async function SettingsPage() {
  const user = await requireCurrentUserOrRedirect();
  return (
    <SecurityForms
      twoFactorEnabled={user.twoFactorEnabled}
      pinConfigured={Boolean(user.transactionPinHash)}
      emailVerified={Boolean(user.emailVerifiedAt)}
    />
  );
}
