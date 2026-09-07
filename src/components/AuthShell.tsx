import Brand from "@/components/Brand";

export default function AuthShell({
  eyebrow,
  title,
  description,
  children
}: {
  eyebrow: string;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-screen bg-[#f6f8f7]">
      <div className="grid min-h-screen lg:grid-cols-[1fr_.82fr]">
        <section className="flex items-center justify-center px-5 py-10 sm:px-8">
          <div className="w-full max-w-md">
            <Brand />
            <p className="mt-10 text-xs font-extrabold uppercase tracking-[0.16em] text-brand-700">{eyebrow}</p>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink-950">{title}</h1>
            {description ? <p className="mt-3 text-sm leading-6 text-ink-800/55">{description}</p> : null}
            <div className="mt-7 rounded-[1.35rem] border border-black/5 bg-white p-6 shadow-[0_18px_50px_rgba(15,21,38,.06)] sm:p-7">
              {children}
            </div>
          </div>
        </section>
        <aside className="relative hidden overflow-hidden bg-ink-950 text-white lg:flex lg:items-center lg:justify-center lg:p-12">
          <div className="absolute -right-28 top-12 h-72 w-72 rounded-full bg-brand-500/20 blur-3xl" />
          <div className="relative w-full max-w-md">
            <p className="text-sm font-bold text-brand-100">One SawaPay account</p>
            <h2 className="mt-3 text-4xl font-extrabold tracking-tight">Payments that stay simple when the technology gets serious.</h2>
            <p className="mt-5 leading-7 text-white/58">Manage balances, transactions, security and payment tools through one consistent account experience.</p>
            <div className="mt-8 rounded-[1.7rem] border border-white/10 bg-white/[0.06] p-5">
              <p className="text-xs text-white/40">Account overview</p>
              <p className="mt-2 text-3xl font-extrabold">••••••</p>
              <div className="mt-6 grid grid-cols-3 gap-2">
                {["Send","Receive","Pay"].map((item) => <div key={item} className="rounded-xl bg-white/[0.06] px-3 py-3 text-center text-xs font-bold">{item}</div>)}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
