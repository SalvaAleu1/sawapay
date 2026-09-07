import Link from "next/link";

export default function Brand({ href = "/", label = "SawaPay", compact = false }: { href?: string; label?: string; compact?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5 text-ink-950">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none">
          <path d="M7.5 10.4c2.5-4.1 9-5.4 13.2-2.9 2 1.2 3.1 3.1 3.2 5.2-2.7-1.9-6.8-2.3-10.3-.7-3.1 1.4-5.1 3.8-6.1 6.4-1.4-2.6-1.4-5.6 0-8Z" fill="currentColor"/>
          <path d="M24.5 21.6c-2.5 4.1-9 5.4-13.2 2.9-2-1.2-3.1-3.1-3.2-5.2 2.7 1.9 6.8 2.3 10.3.7 3.1-1.4 5.1-3.8 6.1-6.4 1.4 2.6 1.4 5.6 0 8Z" fill="currentColor" opacity=".72"/>
        </svg>
      </span>
      {!compact && <span className="text-[1.05rem] font-extrabold tracking-tight">{label}</span>}
    </Link>
  );
}
