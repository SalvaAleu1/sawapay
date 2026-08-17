import Link from "next/link";

const navLinks = [
  { href: "/personal", label: "Personal" },
  { href: "/business", label: "Business" },
  { href: "/developers", label: "Developers" },
  { href: "/pricing", label: "Pricing" },
  { href: "/security", label: "Security" },
  { href: "/help", label: "Help" }
];

export default function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-sand-100 bg-sand-50/90 backdrop-blur">
      <div className="container-page flex h-16 items-center justify-between">
        <Link href="/" className="flex items-center gap-2 font-bold text-lg text-ink-900">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white text-sm">
            SP
          </span>
          SawaPay
        </Link>
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-ink-800/80">
          {navLinks.map((link) => (
            <Link key={link.href} href={link.href} className="hover:text-brand-700">
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <Link href="/login" className="hidden sm:inline text-sm font-semibold text-ink-800 hover:text-brand-700">
            Sign In
          </Link>
          <Link href="/register" className="btn-primary text-sm">
            Get Started
          </Link>
        </div>
      </div>
    </header>
  );
}
