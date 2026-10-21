import Link from "next/link";

export default function Brand({ href = "/", label = "SawaPay", compact = false }: { href?: string; label?: string; compact?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5 text-ink-950" aria-label={label}>
      <img
        src="/sawapay-logo.svg"
        alt="SawaPay logo"
        width={42}
        height={42}
        className="h-9 w-9 shrink-0 object-contain"
      />
      {!compact && <span className="text-[1.05rem] font-extrabold tracking-tight">{label}</span>}
    </Link>
  );
}
