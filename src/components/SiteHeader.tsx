import Link from "next/link";
import Brand from "@/components/Brand";

const navLinks = [
  { href: "/personal", label: "Personal" },
  { href: "/business", label: "Business" },
  { href: "/developers", label: "Developers" },
  { href: "/security", label: "Security" },
  { href: "/help", label: "Help" }
];

export default function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-black/5 bg-white/90 backdrop-blur-xl">
      <div className="container-page flex h-[68px] items-center justify-between gap-5">
        <Brand />
        <nav className="hidden items-center gap-7 text-sm font-semibold text-ink-800/70 lg:flex">
          {navLinks.map((link) => (
            <Link key={link.href} href={link.href} className="transition hover:text-ink-950">
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2.5">
          <Link href="/login" className="hidden rounded-xl px-4 py-2.5 text-sm font-semibold text-ink-800 transition hover:bg-sand-50 sm:inline-flex">
            Sign in
          </Link>
          <Link href="/register" className="btn-primary text-sm">
            Create account
          </Link>
        </div>
      </div>
      <div className="border-t border-black/[0.04] lg:hidden">
        <div className="container-page flex gap-1 overflow-x-auto py-2">
          {navLinks.slice(0,4).map((link) => (
            <Link key={link.href} href={link.href} className="whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold text-ink-800/70 hover:bg-sand-50">
              {link.label}
            </Link>
          ))}
        </div>
      </div>
    </header>
  );
}
