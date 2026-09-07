import Link from "next/link";
import Brand from "@/components/Brand";

const columns = [
  {
    title: "Products",
    links: [
      { href: "/personal", label: "Personal" },
      { href: "/business", label: "Business" },
      { href: "/developers", label: "Developers" }
    ]
  },
  {
    title: "Resources",
    links: [
      { href: "/docs", label: "API documentation" },
      { href: "/security", label: "Security" },
      { href: "/help", label: "Help center" }
    ]
  },
  {
    title: "Account",
    links: [
      { href: "/login", label: "Sign in" },
      { href: "/register", label: "Create account" }
    ]
  }
];

export default function SiteFooter() {
  return (
    <footer className="border-t border-black/5 bg-white">
      <div className="container-page grid gap-10 py-14 md:grid-cols-[1.5fr_repeat(3,1fr)]">
        <div>
          <Brand />
          <p className="mt-4 max-w-sm text-sm leading-6 text-ink-800/60">
            Modern payments for people and businesses, designed for African markets and built from South Sudan outward.
          </p>
        </div>
        {columns.map((column) => (
          <div key={column.title}>
            <h3 className="text-sm font-bold text-ink-950">{column.title}</h3>
            <ul className="mt-4 space-y-3 text-sm text-ink-800/60">
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="transition hover:text-brand-700">{link.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-black/5">
        <div className="container-page flex flex-col gap-2 py-6 text-xs text-ink-800/50 sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} SawaPay.</span>
          <span>Availability and services may vary by market and partner coverage.</span>
        </div>
      </div>
    </footer>
  );
}
