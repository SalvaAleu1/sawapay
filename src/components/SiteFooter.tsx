import Link from "next/link";

const columns = [
  {
    title: "Product",
    links: [
      { href: "/personal", label: "Personal" },
      { href: "/business", label: "Business" },
      { href: "/developers", label: "Developers" },
      { href: "/pricing", label: "Pricing" }
    ]
  },
  {
    title: "Platform",
    links: [
      { href: "/docs", label: "API Documentation" },
      { href: "/security", label: "Security" },
      { href: "/help", label: "Help Center" }
    ]
  },
  {
    title: "Company",
    links: [
      { href: "/help", label: "Contact" },
      { href: "#", label: "Terms" },
      { href: "#", label: "Privacy" },
      { href: "#", label: "Compliance" }
    ]
  }
];

export default function SiteFooter() {
  return (
    <footer className="border-t border-sand-100 bg-white">
      <div className="container-page py-12 grid grid-cols-2 md:grid-cols-5 gap-8">
        <div className="col-span-2">
          <div className="flex items-center gap-2 font-bold text-ink-900">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-600 text-white text-xs">
              SP
            </span>
            SawaPay
          </div>
          <p className="mt-3 text-sm text-ink-800/70 max-w-xs">
            One wallet. Simple payments. Connected Africa. Beginning in South Sudan, built for East Africa.
          </p>
        </div>
        {columns.map((col) => (
          <div key={col.title}>
            <div className="text-sm font-semibold text-ink-900">{col.title}</div>
            <ul className="mt-3 space-y-2 text-sm text-ink-800/70">
              {col.links.map((link) => (
                <li key={link.label}>
                  <Link href={link.href} className="hover:text-brand-700">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-sand-100 py-6">
        <div className="container-page text-xs text-ink-800/50">
          © {new Date().getFullYear()} SawaPay. Not currently a licensed bank; wallet balances are held per
          applicable regional regulatory arrangements as SawaPay operates in each market.
        </div>
      </div>
    </footer>
  );
}
