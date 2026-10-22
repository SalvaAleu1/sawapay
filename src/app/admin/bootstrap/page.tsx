import { bootstrapAdminAction } from "./actions";

export default async function AdminBootstrapPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const enabled = Boolean(process.env.ADMIN_BOOTSTRAP_SECRET && process.env.ADMIN_BOOTSTRAP_SECRET.length >= 32);

  return (
    <main className="min-h-screen bg-ink-950 flex items-center justify-center px-4 py-10">
      <section className="w-full max-w-lg rounded-xl2 bg-white p-8 text-ink-900">
        <p className="text-sm font-semibold text-ink-600">SawaPay · Temporary recovery</p>
        <h1 className="mt-2 text-2xl font-bold">Admin account recovery</h1>
        <p className="mt-3 text-sm text-ink-700">
          This protected page creates or resets one administrator account. It does not run database seeds or change other SawaPay records.
        </p>

        {!enabled ? (
          <div className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            Recovery is disabled. Set a temporary Vercel environment variable named ADMIN_BOOTSTRAP_SECRET with a random secret of at least 32 characters, then redeploy. Remove that variable after recovery.
          </div>
        ) : (
          <form action={bootstrapAdminAction} className="mt-6 space-y-4">
            <div>
              <label htmlFor="bootstrapSecret" className="block text-sm font-medium">Temporary recovery secret</label>
              <input id="bootstrapSecret" name="bootstrapSecret" type="password" autoComplete="off" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="email" className="block text-sm font-medium">Admin email</label>
              <input id="email" name="email" type="email" autoComplete="username" required maxLength={254} className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="fullName" className="block text-sm font-medium">Full name</label>
              <input id="fullName" name="fullName" type="text" required minLength={2} maxLength={120} className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="password" className="block text-sm font-medium">New password (minimum 14 characters)</label>
              <input id="password" name="password" type="password" autoComplete="new-password" required minLength={14} maxLength={128} className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="confirmPassword" className="block text-sm font-medium">Confirm new password</label>
              <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required minLength={14} maxLength={128} className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
            </div>
            {error === "disabled" && <p className="text-sm text-red-600">Recovery is disabled. Configure the temporary secret in Vercel.</p>}
            {error === "secret" && <p className="text-sm text-red-600">The recovery secret is incorrect.</p>}
            {error === "details" && <p className="text-sm text-red-600">Enter a valid email and full name.</p>}
            {error === "password" && <p className="text-sm text-red-600">Passwords must match and be at least 14 characters.</p>}
            <button type="submit" className="btn-primary w-full">Create / reset super admin</button>
          </form>
        )}

        <p className="mt-6 text-xs text-ink-600">
          Security: only use this page while the temporary secret is configured. Remove ADMIN_BOOTSTRAP_SECRET from Vercel and redeploy immediately after recovery.
        </p>
      </section>
    </main>
  );
}
